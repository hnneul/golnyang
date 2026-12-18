"""골냥이 MCP 서버 (#9): Claude가 부를 도구를 모아 두는 곳.

agent.py가 이 파일을 자식 프로세스로 띄워 stdio로 연결한다. 혼자 실행할 일은 없다.
뒤에 register_deal 등이 여기에 추가된다.
"""
import csv
import json
import os
from collections import defaultdict
import urllib.parse
import urllib.request
from datetime import date, timedelta
from pathlib import Path

from dotenv import load_dotenv
from mcp.server.mcpserver import MCPServer  # mcp 2.x에서 FastMCP가 MCPServer로 이름이 바뀜
from mcp.server.mcpserver.exceptions import ToolError  # 이걸로 내야 오류 문구가 Claude에게 전달됨

load_dotenv(Path(__file__).parent.parent / ".env")  # 자식 프로세스에는 부모의 환경 변수가 일부만 넘어와서 직접 읽음
DATA = Path(__file__).parent.parent / "data"
STORES = json.loads((DATA / "stores.json").read_text(encoding="utf-8"))
WEEKDAY = json.loads((DATA / "ara_weekday.json").read_text(encoding="utf-8"))  # data/make_weekday.py로 만듦

mcp = MCPServer("golnyang")

ARADONG = (33.4745, 126.5457)  # 아라동 중앙로 사거리 (지도 중심, PR #57)
# 시연용: .env에 DEMO_WEATHER=clear 또는 rain을 넣으면 실제 예보 대신 그 날씨로 고정
DEMO_WEATHER = {"clear": (0, 0.0, 0), "rain": (61, 3.0, 90)}  # (weather_code, mm, %)
SKY = [(0, "맑음"), (3, "구름"), (48, "안개"), (67, "비"), (77, "눈"), (82, "소나기"), (99, "뇌우")]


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
        code, mm, prob = DEMO_WEATHER[demo]
        hours = [{"hour": h, "temp_c": 10.0, "precip_mm": mm, "precip_prob": prob, "sky": sky(code)} for h in range(24)]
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


if __name__ == "__main__":
    mcp.run()  # stdio
