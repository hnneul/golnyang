"""골냥이 MCP 서버 (#9): Claude가 부를 도구를 모아 두는 곳.

agent.py가 이 파일을 자식 프로세스로 띄워 stdio로 연결한다. 혼자 실행할 일은 없다.
뒤에 register_deal 등이 여기에 추가된다.
도구: get_store, get_spending_pattern, get_weather, find_nearby_deals(#23), get_view_stats(#20), register_deal(#12)
"""
import csv
import hashlib
import json
import math
import os
import random
import time
from collections import defaultdict
from contextlib import contextmanager
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta
from pathlib import Path

from dotenv import load_dotenv
from mcp.server.mcpserver import MCPServer  # mcp 2.x에서 FastMCP가 MCPServer로 이름이 바뀜
from mcp.server.mcpserver.exceptions import ToolError  # 이걸로 내야 오류 문구가 Claude에게 전달됨

load_dotenv(Path(__file__).parent.parent / ".env")  # 자식 프로세스에는 부모의 환경 변수가 일부만 넘어와서 직접 읽음
# 배포 서버 시계는 UTC라서 한국 시간으로 맞춘다 (Windows에는 tzset이 없어 컴퓨터 시간을 그대로 씀)
if hasattr(time, "tzset"):
    os.environ["TZ"] = "Asia/Seoul"
    time.tzset()
DATA = Path(__file__).parent.parent / "data"
STORES = json.loads((DATA / "stores.json").read_text(encoding="utf-8"))
WEEKDAY = json.loads((DATA / "ara_weekday.json").read_text(encoding="utf-8"))  # data/make_weekday.py로 만듦
DEALS_FILE = DATA / "deals.json"  # 할인 목록. DATABASE_URL이 있으면 DB를 쓰고, 이 파일은 DB의 처음 상태가 된다
VIEWS_FILE = DEALS_FILE.with_name("views.csv")  # 손님이 가게를 눌러 본 기록 (#25). 이것도 DATABASE_URL이 있으면 DB에 쌓임
UPLOAD_DIR = DATA.parent / "web" / "uploads"  # 할인 사진. DATABASE_URL이 있으면 DB에 저장

mcp = MCPServer("golnyang")

ARADONG = (33.4745, 126.5457)  # 아라동 중앙로 사거리 (지도 중심, PR #57)
# 손님 기준 위치 (data/check_stores.py의 PLACES와 같음)
PLACES = {
    "아라동 중앙로 사거리": (33.47445, 126.5456578),
}
# 시연용: .env에 DEMO_WEATHER=clear 또는 rain을 넣으면 실제 예보 대신 그 날씨로 고정
DEMO_WEATHER = {"clear": (0, 0.0, 0), "rain": (61, 3.0, 90)}  # (weather_code, mm, %)
DEMO_RAIN_FROM = 18  # 시연용 비는 저녁부터: 하루 종일 오면 날씨가 추천 시각을 바꿀 수 없음
SKY = [(0, "맑음"), (3, "구름"), (48, "안개"), (67, "비"), (77, "눈"), (82, "소나기"), (99, "뇌우")]


def read_deals_file() -> list[dict]:
    return json.loads(DEALS_FILE.read_text(encoding="utf-8")) if DEALS_FILE.exists() else []


@contextmanager
def deals_db():
    """할인 목록, 사진, 조회 기록을 담은 DB 연결. 표가 없으면 만들고 할인은 deals.json 내용으로 채운다.
    ponytail: 목록 전체를 한 줄(JSON)에 담음. 할인이 수천 개가 되면 할인마다 한 줄로 나누기"""
    import psycopg  # DB를 쓸 때만 필요

    # prepare_threshold=None: Supabase 풀러(6543 포트)는 prepared statement를 지원하지 않음
    with psycopg.connect(os.environ["DATABASE_URL"], prepare_threshold=None, connect_timeout=10) as conn:
        if conn.execute("SELECT to_regclass('public.golnyang_views')").fetchone()[0] is None:
            conn.execute("SELECT pg_advisory_xact_lock(4545)")  # 동시에 처음 열려도 한 번만 만들기
            conn.execute("CREATE TABLE IF NOT EXISTS public.golnyang_deals (id int PRIMARY KEY, body text NOT NULL)")
            conn.execute("CREATE TABLE IF NOT EXISTS public.golnyang_photos (name text PRIMARY KEY, body bytea NOT NULL)")
            conn.execute("CREATE TABLE IF NOT EXISTS public.golnyang_views "
                         "(store_id text, hour timestamp, n int NOT NULL, PRIMARY KEY (store_id, hour))")
            # Supabase는 public 표를 API로도 열어 두므로 막는다. 이 서버는 표 주인이라 그대로 쓸 수 있음
            for table in ("deals", "photos", "views"):
                conn.execute(f"ALTER TABLE public.golnyang_{table} ENABLE ROW LEVEL SECURITY")
            conn.execute("INSERT INTO public.golnyang_deals VALUES (1, %s) ON CONFLICT DO NOTHING",
                         (json.dumps(read_deals_file(), ensure_ascii=False),))
        yield conn


def load_deals() -> list[dict]:
    if not os.environ.get("DATABASE_URL"):
        return read_deals_file()
    with deals_db() as conn:
        return json.loads(conn.execute("SELECT body FROM public.golnyang_deals WHERE id = 1").fetchone()[0])


@contextmanager
def edit_deals():
    """할인 목록을 고칠 때: with 안에서 목록을 바꾸면 끝날 때 저장하고, 오류가 나면 저장하지 않는다."""
    if os.environ.get("DATABASE_URL"):
        with deals_db() as conn:  # FOR UPDATE: 둘이 동시에 고쳐도 하나씩 차례로
            body = conn.execute("SELECT body FROM public.golnyang_deals WHERE id = 1 FOR UPDATE").fetchone()[0]
            deals = json.loads(body)
            yield deals
            conn.execute("UPDATE public.golnyang_deals SET body = %s WHERE id = 1",
                         (json.dumps(deals, ensure_ascii=False),))
        return
    # ponytail: 파일은 읽기-쓰기 사이 잠금 없음. 로컬 시연은 사장님 한 명이라 괜찮음
    deals = read_deals_file()
    yield deals
    # 한 줄에 할인 하나씩 (data/deals.json 모양 유지, git diff 보기 쉽게)
    lines = ",\n".join("  " + json.dumps(x, ensure_ascii=False) for x in deals)
    DEALS_FILE.write_text(f"[\n{lines}\n]\n" if deals else "[]\n", encoding="utf-8")


MESSAGES_FILE = DATA / "messages.json"  # 사장님 한마디 {가게 id: 글}. DATABASE_URL이 있으면 DB에 저장


def load_messages() -> dict[str, str]:
    if not os.environ.get("DATABASE_URL"):
        return json.loads(MESSAGES_FILE.read_text(encoding="utf-8")) if MESSAGES_FILE.exists() else {}
    with deals_db() as conn:
        row = conn.execute("SELECT body FROM public.golnyang_deals WHERE id = 2").fetchone()
    return json.loads(row[0]) if row else {}


def save_message(store_id: str, text: str):
    """사장님 한마디 저장. 비우면 손님 화면은 가게 소개로 만든 기본 문구를 보여 준다.
    ponytail: 표를 새로 만들지 않고 할인 표의 id=2 줄에 JSON으로 담음"""
    if os.environ.get("DATABASE_URL"):
        with deals_db() as conn:
            conn.execute("INSERT INTO public.golnyang_deals VALUES (2, '{}') ON CONFLICT DO NOTHING")
            messages = json.loads(conn.execute(
                "SELECT body FROM public.golnyang_deals WHERE id = 2 FOR UPDATE").fetchone()[0])
            messages[store_id] = text
            conn.execute("UPDATE public.golnyang_deals SET body = %s WHERE id = 2",
                         (json.dumps(messages, ensure_ascii=False),))
        return
    messages = load_messages()
    messages[store_id] = text
    MESSAGES_FILE.write_text(json.dumps(messages, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def save_photo(name: str, raw: bytes):
    # ponytail: 할인을 내려도 사진은 남음. 사진이 많이 쌓이면 안 쓰는 것을 지우기
    if os.environ.get("DATABASE_URL"):
        with deals_db() as conn:
            conn.execute("INSERT INTO public.golnyang_photos VALUES (%s, %s) ON CONFLICT DO NOTHING", (name, raw))
        return
    UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    (UPLOAD_DIR / name).write_bytes(raw)


def load_photo(name: str) -> bytes | None:
    if os.environ.get("DATABASE_URL"):
        with deals_db() as conn:
            row = conn.execute("SELECT body FROM public.golnyang_photos WHERE name = %s", (name,)).fetchone()
        return row and bytes(row[0])
    path = UPLOAD_DIR / name
    return path.read_bytes() if path.is_file() else None


def log_view(store_id: str):
    """손님이 가게를 눌러 볼 때마다 한 번씩 센다 (#25)"""
    now = datetime.now()
    if os.environ.get("DATABASE_URL"):
        with deals_db() as conn:
            conn.execute("INSERT INTO public.golnyang_views VALUES (%s, %s, 1) "
                         "ON CONFLICT (store_id, hour) DO UPDATE SET n = golnyang_views.n + 1",
                         (store_id, now.replace(minute=0, second=0, microsecond=0)))
        return
    with VIEWS_FILE.open("a", encoding="utf-8") as f:
        f.write(f"{store_id},{now:%Y-%m-%dT%H:%M}\n")


def real_views(store_id: str, d: date) -> list[int]:
    """그날 0~23시에 손님이 실제로 눌러 본 횟수"""
    views = [0] * 24
    if os.environ.get("DATABASE_URL"):
        with deals_db() as conn:
            for at, n in conn.execute("SELECT hour, n FROM public.golnyang_views "
                                      "WHERE store_id = %s AND hour::date = %s", (store_id, d)).fetchall():
                views[at.hour] = n
    elif VIEWS_FILE.exists():
        for line in VIEWS_FILE.read_text(encoding="utf-8").splitlines():
            sid, at = line.split(",")
            if sid == store_id and at[:10] == str(d):
                views[int(at[11:13])] += 1
    return views


def find_store(name: str) -> dict:
    for s in STORES:
        if name == s["id"] or name in s["name"]:
            return s
    names = ", ".join(s["name"] for s in STORES)
    raise ToolError(f"'{name}' 가게가 없습니다. 있는 가게: {names}")


@mcp.tool()
def get_store(name: str) -> dict:
    """가게 이름(일부만 써도 됨)이나 id(s01 등)로 가상 가게 정보를 찾는다.
    업종, 카드 데이터 업종, 위치, 영업시간, 홍보글 말투가 들어 있다."""
    return find_store(name)


def load_card(months: int = 12) -> tuple[dict, str]:
    """ara_card.csv → {업종: [0~23시 이용건수]}. 최근 months개월, 도민 + 내국인 관광객만
    (외국인 관광객은 국적별로 행이 나뉘어 있고 동네 가게 손님과 거리가 멀어서 뺌)"""
    with open(DATA / "ara_card.csv", encoding="utf-8") as f:
        rows = [r for r in csv.DictReader(f) if r["관광객구분"] in ("도민", "내국인 관광객")]
    recent = sorted({r["기준연월"] for r in rows})[-months:]
    counts = defaultdict(lambda: [0] * 24)
    for r in rows:
        if r["기준연월"] in recent:
            counts[r["업종명"]][int(r["시간대"])] += int(r["이용건수"])
    return dict(counts), f"{recent[0][:4]}-{recent[0][4:]}~{recent[-1][:4]}-{recent[-1][4:]}"


CARD, CARD_RANGE = load_card()


def minutes(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def open_hours(hours: dict) -> list[int]:
    """영업시간(브레이크 타임 제외)과 조금이라도 겹치는 시간대. 07:30 오픈이면 7시 포함, 21:00 마감이면 21시 제외"""
    spans = [(minutes(hours["open"]), minutes(hours["close"]))]
    if b := hours.get("break"):
        spans = [(spans[0][0], minutes(b["start"])), (minutes(b["end"]), spans[0][1])]
    return [h for h in range(24) if any(a < (h + 1) * 60 and h * 60 < z for a, z in spans)]


@mcp.tool()
def get_spending_pattern(store: str, day: str = "") -> dict:
    """가게(이름 일부나 id) 업종의 아라동 시간대별 카드 결제 비율(%)과, 그날 요일의 유동인구 배율을 돌려준다.
    결제 비율은 최근 12개월 도민 + 내국인 관광객 이용건수 기준이고, 가게가 문을 연 시간대만 넣어 다시 계산한다.
    day는 YYYY-MM-DD, 비우면 오늘.
    요일 배율은 1보다 크면 평소보다 동네에 사람이 많은 요일이다."""
    s = find_store(store)
    try:
        d = date.fromisoformat(day) if day else date.today()
    except ValueError:
        raise ToolError(f"'{day}'는 날짜 형식이 아닙니다. YYYY-MM-DD로 주세요.")
    if s["card_category"] not in CARD:
        raise ToolError(f"'{s['card_category']}' 업종은 카드 데이터에 없습니다. 있는 업종: {', '.join(CARD)}")
    hours = open_hours(s["hours"])
    counts = {h: CARD[s["card_category"]][h] for h in hours}
    total = sum(counts.values())
    hourly = [{"hour": h, "share": round(c / total * 100, 1)} for h, c in counts.items()]
    wd = "월화수목금토일"[d.weekday()]
    return {
        "store": s["name"], "card_category": s["card_category"], "months": CARD_RANGE,
        "hourly": hourly,
        "peak_hours": sorted(counts, key=lambda h: -counts[h])[:3],
        "weekday": {"date": str(d), "weekday": wd, "factor": WEEKDAY["factor"][wd],
                    "basis": f"아라동 유동인구 {WEEKDAY['from']}~{WEEKDAY['to']}"},
    }


def sky(code: int | None) -> str | None:
    """WMO 날씨 코드 → 한국어 (코드 이하인 첫 구간)"""
    return None if code is None else next(name for top, name in SKY if code <= top)


@mcp.tool()
def get_weather(day: str = "") -> dict:
    """아라동의 시간별 날씨 예보(기온, 강수량, 강수확률, 하늘)를 돌려준다.
    day는 YYYY-MM-DD, 비우면 오늘. 오늘부터 7일 안만 된다."""
    today = date.today()
    try:
        d = date.fromisoformat(day) if day else today
    except ValueError:
        raise ToolError(f"'{day}'는 날짜 형식이 아닙니다. YYYY-MM-DD로 주세요.")
    if not today <= d <= today + timedelta(days=6):
        raise ToolError(f"{today}부터 {today + timedelta(days=6)}까지만 예보가 있습니다.")

    demo = os.environ.get("DEMO_WEATHER", "")
    if demo in DEMO_WEATHER:
        # ponytail: 시연 고정 모드는 인터넷 없이도 되게 기온을 10도로 둠. 실제 기온이 필요하면 예보를 받아 하늘만 덮어쓰기
        hours = []
        for h in range(24):
            code, mm, prob = (3, 0.0, 20) if demo == "rain" and h < DEMO_RAIN_FROM else DEMO_WEATHER[demo]
            hours.append({"hour": h, "temp_c": 10.0, "precip_mm": mm, "precip_prob": prob, "sky": sky(code)})
        return {"date": str(d), "place": "아라동", "hourly": hours}  # 시연 표시는 빼야 Claude가 진짜 비처럼 다룸

    q = urllib.parse.urlencode({
        "latitude": ARADONG[0], "longitude": ARADONG[1], "timezone": "Asia/Seoul",
        "hourly": "temperature_2m,precipitation,precipitation_probability,weather_code",
        "start_date": d, "end_date": d,
    })
    try:
        with urllib.request.urlopen(f"https://api.open-meteo.com/v1/forecast?{q}", timeout=10) as r:
            h = json.load(r)["hourly"]
    except OSError as e:
        raise ToolError(f"날씨 예보를 받지 못했습니다: {e}")
    hours = [
        {"hour": i, "temp_c": t, "precip_mm": mm, "precip_prob": prob, "sky": sky(code)}
        for i, (t, mm, prob, code) in enumerate(zip(
            h["temperature_2m"], h["precipitation"], h["precipitation_probability"], h["weather_code"]))
    ]
    return {"date": str(d), "place": "아라동", "hourly": hours}


def distance_m(a: tuple[float, float], b: tuple[float, float]) -> float:
    """두 위도·경도 사이 거리(m), 하버사인 공식"""
    lat1, lng1, lat2, lng2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(h))


def parse_time(at: str) -> datetime:
    try:
        return datetime.fromisoformat(at) if at else datetime.now()
    except ValueError:
        raise ToolError(f"'{at}'는 시각 형식이 아닙니다. YYYY-MM-DDTHH:MM으로 주세요.")


@mcp.tool()
def find_nearby_deals(place: str = "아라동 중앙로 사거리", radius_m: int = 1000, at: str = "",
                      origin_store: str = "", include_scheduled: bool = False) -> dict:
    """손님 위치에서 반경 안에 있는 가게의, 지금 진행 중인 할인을 가까운 순으로 돌려준다.
    할인은 start~end 기간 안이고 가게 영업시간 안이어야 하며, hours("15:00-18:00")가 있으면 매일 그 시간에만 보인다.
    place는 손님 위치 이름(아라동 중앙로 사거리). at은 YYYY-MM-DDTHH:MM, 비우면 지금.
    far_count는 반경 밖이라 뺀 할인 수다. origin_store를 주면 그 가게를 기준으로 검색하고
    자기 가게는 뺀다. include_scheduled는 해당 날짜의 예약 할인도 포함한다."""
    return nearby_in(load_deals(), place, radius_m, at, origin_store, include_scheduled)


def nearby_in(deals: list[dict], place: str = "아라동 중앙로 사거리", radius_m: int = 1000, at: str = "",
              origin_store: str = "", include_scheduled: bool = False) -> dict:
    """find_nearby_deals의 계산 부분. 여러 시각을 볼 때 목록을 한 번만 읽으려고 나눔"""
    if not origin_store and place not in PLACES:
        raise ToolError(f"'{place}'는 모르는 위치입니다. 고를 수 있는 곳: {', '.join(PLACES)}")
    origin = find_store(origin_store) if origin_store else None
    here = (origin["lat"], origin["lng"]) if origin else PLACES[place]
    now = parse_time(at)
    stores = {s["id"]: s for s in STORES}
    near, far = [], 0
    for d in deals:
        # 예약(publish_at)이 있으면 그 시각부터 보인다. 없으면 할인 시작 시각부터
        if origin and d["store_id"] == origin["id"]:
            continue
        published = datetime.fromisoformat(d.get("publish_at") or d["start"])
        start = datetime.fromisoformat(d["start"])
        end = datetime.fromisoformat(d["end"])
        if include_scheduled:
            # 추천에서는 해당 날짜에 공개·진행될 예약도 함께 확인한다.
            if published.date() > now.date() or start.date() > now.date() or end < now:
                continue
        elif not published <= now <= end:
            continue
        if "hours" in d and not include_scheduled:  # 매일 정해진 시간에만 하는 할인 ("15:00-18:00")
            open_, close = d["hours"].split("-")
            if not open_ <= now.strftime("%H:%M") <= close:
                continue
        s = stores.get(d["store_id"])
        if s is None:
            continue
        hours = s.get("hours")
        if isinstance(hours, dict):
            hm = now.strftime("%H:%M")
            if "월화수목금토일"[now.weekday()] in hours.get("closed_days", []):
                continue  # 그날 쉬는 가게 (휴무일)
            if not include_scheduled and not hours["open"] <= hm <= hours["close"]:
                continue  # 가게 문 닫은 시간
            br = hours.get("break")
            if not include_scheduled and br and br["start"] <= hm < br["end"]:
                continue  # 브레이크 타임
        dist = round(distance_m(here, (s["lat"], s["lng"])))
        if dist > radius_m:
            far += 1
            continue
        near.append({
            **d, "discount": round((1 - d["sale_price"] / d["price"]) * 100),
            "store": s["name"], "category": s["category"], "distance_m": dist,
            "address": s["address"], "thumb": s.get("thumb"), "map": s.get("map"),
            "store_close": s["hours"]["close"] if isinstance(s.get("hours"), dict) else None,
        })
    near.sort(key=lambda x: x["distance_m"])
    return {"place": place, "radius_m": radius_m, "at": now.isoformat(timespec="minutes"),
            "count": len(near), "far_count": far, "deals": near}


# 앱 화면을 여는 사람이 많은 시간 (점심 쉬는 시간, 퇴근길, 자기 전). 하루 합 100
APP_USAGE = [1, 0.5, 0.3, 0.2, 0.2, 0.4, 1, 2.5, 4, 3.5, 3.5, 5, 7.5, 6, 4, 4, 4.5, 6, 8, 7.5, 7, 7, 5, 2.4]


@mcp.tool()
def get_view_stats(store: str, day: str = "") -> dict:
    """가게 할인 글이 시간대별로 몇 번 조회됐는지 돌려준다.
    손님이 실제로 눌러 본 기록(#25, 합계는 real)에 시연용 가짜 기록을 더한 값이다.
    가짜 기록 규칙: 앱 사용이 많은 시간 × 그 업종 손님이 결제하기 1시간 전 시간대가 많이 보이고,
    중심에서 먼 가게일수록, 사람이 적은 요일일수록 조회가 줄어든다. day는 YYYY-MM-DD, 비우면 오늘."""
    s = find_store(store)
    try:
        d = date.fromisoformat(day) if day else date.today()
    except ValueError:
        raise ToolError(f"'{day}'는 날짜 형식이 아닙니다. YYYY-MM-DD로 주세요.")
    card = CARD[s["card_category"]]
    card_total = sum(card)
    # 결제 1시간 전에 할인을 찾아본다고 보고 카드 비율을 한 칸 앞으로 당김
    weight = [0.5 * APP_USAGE[h] / 100 + 0.5 * card[(h + 1) % 24] / card_total for h in range(24)]
    dist = distance_m(PLACES["아라동 중앙로 사거리"], (s["lat"], s["lng"]))
    day_total = 300 * max(0.2, 1 - dist / 1500) * WEEKDAY["factor"]["월화수목금토일"[d.weekday()]]
    rng = random.Random(hashlib.md5(f"{s['id']}{d}".encode()).hexdigest())  # 같은 가게·날짜면 늘 같은 값
    real = real_views(s["id"], d)
    views = [round(day_total * w * rng.uniform(0.85, 1.15)) + n for w, n in zip(weight, real)]
    return {
        "store": s["name"], "date": str(d), "fake": True, "real": sum(real),
        "hourly": [{"hour": h, "views": v} for h, v in enumerate(views)],
        "total": sum(views), "peak_hours": sorted(range(24), key=lambda h: -views[h])[:3],
    }


def at_time(d: date, hhmm: str, what: str) -> datetime:
    try:
        return datetime.combine(d, datetime.strptime(hhmm, "%H:%M").time())
    except ValueError:
        raise ToolError(f"{what} '{hhmm}'는 시각 형식이 아닙니다. HH:MM으로 주세요.")


@mcp.tool()
def register_deal(store: str, item: str, price: int, sale_price: int, start: str, end: str,
                  publish_at: str = "", day: str = "", note: str = "", copy: str = "", photo: str = "") -> dict:
    """사장님 할인을 저장한다. 저장하면 find_nearby_deals로 손님 목록에 보인다.
    start·end는 그날 할인 시간(HH:MM), day는 YYYY-MM-DD(비우면 오늘).
    publish_at(HH:MM)은 손님 화면에 올라가는 시각(예약)이고, 비우면 바로 올라간다.
    copy는 홍보 문구, note는 짧은 설명."""
    s = find_store(store)
    try:
        d = date.fromisoformat(day) if day else date.today()
    except ValueError:
        raise ToolError(f"'{day}'는 날짜 형식이 아닙니다. YYYY-MM-DD로 주세요.")
    t0, t1 = at_time(d, start, "시작"), at_time(d, end, "마감")
    if t0 >= t1:
        raise ToolError(f"마감({end})이 시작({start})보다 늦어야 합니다.")
    if not 0 < sale_price < price:
        raise ToolError(f"할인가({sale_price}원)는 0원보다 크고 원래 가격({price}원)보다 낮아야 합니다.")
    pub = at_time(d, publish_at, "올릴 시각") if publish_at else datetime.now()
    if pub >= t1:
        raise ToolError(f"올릴 시각({pub:%H:%M})이 마감({end})보다 앞이어야 합니다.")

    with edit_deals() as deals:
        deal = {"id": f"d{max((int(x['id'][1:]) for x in deals), default=0) + 1:02d}", "store_id": s["id"],
                "item": item, "price": price, "sale_price": sale_price,
                "start": t0.isoformat(timespec="minutes"), "end": t1.isoformat(timespec="minutes"),
                "publish_at": pub.isoformat(timespec="minutes"), "note": note, "copy": copy}
        if photo:
            deal["photo"] = photo
        deals.append(deal)
    return deal


def update_deal(deal_id: str, store: str, start: str, end: str, publish_at: str, copy: str | None = None,
                price: int | None = None, sale_price: int | None = None) -> dict:
    """기존 할인의 공개·마감 시각, 홍보글, 가격을 저장한다. 홍보글과 가격은 None이면 그대로 둔다."""
    s = find_store(store)
    try:
        a, b, p = (datetime.strptime(x, "%Y-%m-%dT%H:%M") for x in (start, end, publish_at))
    except ValueError:
        raise ToolError("날짜와 시각을 확인해 주세요.")
    if not a < b or not p < b:
        raise ToolError("공개 시각과 시작 시각은 마감보다 빨라야 해요.")
    with edit_deals() as deals:
        deal = next((d for d in deals if d["id"] == deal_id and d["store_id"] == s["id"]), None)
        if deal is None:
            raise ToolError("수정할 할인을 찾지 못했어요.")
        price = deal["price"] if price is None else price
        sale_price = deal["sale_price"] if sale_price is None else sale_price
        if not 0 < sale_price < price:
            raise ToolError("할인 가격은 0원보다 크고 원래 가격보다 낮아야 해요.")
        deal.update(start=a.isoformat(timespec="minutes"), end=b.isoformat(timespec="minutes"),
                    publish_at=p.isoformat(timespec="minutes"), price=price, sale_price=sale_price)
        if "hours" in deal:
            deal["hours"] = f"{a:%H:%M}-{b:%H:%M}"
        if copy is not None:
            deal["copy"] = copy
    return deal


if __name__ == "__main__":
    mcp.run()  # stdio
