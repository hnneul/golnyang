"""가게 화면 API (#50): 내 가게 홈(정보, 올린 할인, 시간 바꾸기, 내리기)과 손님용 가게 상세.

web/board.js, web/owner-flow.js 등이 부른다. app.py에서 app.include_router(owner.router)로 붙인다.
할인을 바꾸는 요청은 로그인 쿠키를 확인해 자기 가게 것만 받는다 (check_owner).
"""
import hmac
import os
from datetime import datetime, timedelta

from fastapi import APIRouter, HTTPException, Request
from mcp.server.mcpserver.exceptions import ToolError
from pydantic import BaseModel, Field

from server import mcp_server as m

router = APIRouter()
TIME = r"^([01]\d|2[0-3]):[0-5]\d$"

COOKIE = "golnyang_owner"


def sign(store_id: str) -> str:
    """로그인 쿠키 값: 가게 id + 서버만 만들 수 있는 서명.
    ponytail: 서명 키로 DEMO_PASSWORD를 쓰고 만료 시간은 없음(브라우저를 닫으면 끝). 비밀번호를 바꾸면 모두 로그아웃됨"""
    return f"{store_id}.{hmac.new(os.environ['DEMO_PASSWORD'].encode(), store_id.encode(), 'sha256').hexdigest()}"


def check_owner(request: Request, store_id: str):
    """로그인한 사장님이 자기 가게를 바꾸는 요청인지 확인"""
    cookie = request.cookies.get(COOKIE, "")
    mine = cookie.partition(".")[0]
    # DEMO_PASSWORD가 비어 있으면 누구나 서명을 만들 수 있으니 막는다
    if not os.getenv("DEMO_PASSWORD") or not hmac.compare_digest(cookie.encode(), sign(mine).encode()):
        raise HTTPException(401, "사장님 로그인이 필요해요")
    if mine != store_id:
        raise HTTPException(403, "내 가게 할인만 바꿀 수 있어요")


def session_store(request: Request) -> str:
    """기존 로그인 쿠키로 현재 로그인한 가게를 확인한다."""
    store_id = request.cookies.get(COOKIE, "").partition(".")[0]
    check_owner(request, store_id)
    get_store(store_id)
    return store_id


def is_daily(deal: dict) -> bool:
    """매일 정해진 시간에 하는 할인인지 (여러 날에 걸친 할인)"""
    return "hours" in deal or deal["start"][:10] != deal["end"][:10]


def day_hours(deal: dict) -> tuple[str, str]:
    """그날 손님에게 보이는 시작·마감 시각(HH:MM)"""
    if "hours" in deal:  # "15:00-18:00"
        start, end = deal["hours"].split("-")
        return start, end
    return deal.get("publish_at", deal["start"])[11:16], deal["end"][11:16]


def status_of(deal: dict, now: datetime) -> str:
    """예약됨(reserved) / 진행 중(live) / 마감(ended)"""
    if now > datetime.fromisoformat(deal["end"]):
        return "ended"
    if now < datetime.fromisoformat(deal.get("publish_at", deal["start"])):
        return "reserved"
    if is_daily(deal):
        start, end = day_hours(deal)
        if f"{now:%H:%M}" < start:
            return "reserved"
        if f"{now:%H:%M}" > end:
            return "ended"
    return "live"


def view(deal: dict, now: datetime) -> dict:
    """홈의 '올린 할인' 한 줄에 필요한 값만"""
    start, end = day_hours(deal)
    return {"id": deal["id"], "item": deal["item"], "price": deal["price"], "sale_price": deal["sale_price"],
            "status": status_of(deal, now), "start": start, "end": end}


def get_store(store_id: str) -> dict:
    store = next((s for s in m.STORES if s["id"] == store_id), None)
    if not store:
        raise HTTPException(404, f"'{store_id}' 가게가 없어요")
    return store


def get_now(at: str) -> datetime:
    try:
        return m.parse_time(at)
    except ToolError as e:
        raise HTTPException(400, str(e))


def find_mine(deals: list[dict], store_id: str, deal_id: str) -> dict:
    """내 가게 할인만 바꿀 수 있게 가게와 할인 번호를 함께 확인"""
    deal = next((d for d in deals if d["id"] == deal_id and d["store_id"] == store_id), None)
    if not deal:
        raise HTTPException(404, "이미 내렸거나 없는 할인이에요")
    return deal


@router.get("/api/board")
def board(at: str = ""):
    """지도·상세·관리 화면이 함께 쓰는 가게와 할인 전체. live는 지금 손님에게 보이는지 (/api/nearby와 같은 기준).
    ponytail: 예약된 할인도 함께 나감. 실제 서비스라면 손님용과 사장님용을 나눠야 함"""
    now, deals = get_now(at).isoformat(timespec="minutes"), m.load_deals()
    live = {d["id"] for d in m.nearby_in(deals, radius_m=100_000, at=now)["deals"]}
    messages = m.load_messages()
    stores = [{**s, "owner_message": messages.get(s["id"], "")} for s in m.STORES]
    return {"stores": stores, "deals": [{**d, "live": d["id"] in live} for d in deals]}


class OwnerMessage(BaseModel):
    text: str = Field(max_length=120)


@router.put("/api/owner/{store_id}/message")
def put_message(store_id: str, req: OwnerMessage, request: Request):
    """마이페이지의 '사장님 한마디' 저장. 손님용 가게 화면에 그대로 나온다"""
    check_owner(request, store_id)
    text = req.text.strip()
    m.save_message(store_id, text)
    return {"text": text}


@router.get("/api/owner/{store_id}")
def owner_home(store_id: str, request: Request, at: str = ""):
    """홈 화면에 필요한 것을 한 번에. at은 시연용 현재 시각(2026-12-23T15:00), 비우면 지금"""
    check_owner(request, store_id)
    store, now = get_store(store_id), get_now(at)
    order = {"reserved": 0, "live": 1, "ended": 2}
    deals = [view(d, now) for d in m.load_deals() if d["store_id"] == store_id]
    deals.sort(key=lambda d: (order[d["status"]], d["start"]))
    return {
        "store": {k: store[k] for k in ("id", "name", "category", "hours", "map")},
        "now": now.isoformat(timespec="minutes"),
        "deals": deals,
        "views": m.get_view_stats(store_id, str(now.date() - timedelta(days=1)))["hourly"],  # 어제 조회 (실제 기록 + 시연용 가짜 기록)
    }


class TimeChange(BaseModel):
    start: str = Field(pattern=TIME)  # 손님 화면에 올라갈 시각
    end: str = Field(pattern=TIME)


@router.patch("/api/owner/{store_id}/deals/{deal_id}")
def change_time(store_id: str, deal_id: str, req: TimeChange, request: Request, at: str = ""):
    """'수정': 올라갈 시각과 마감 시각만 바꾼다"""
    check_owner(request, store_id)
    if req.start >= req.end:
        raise HTTPException(400, "마감 시각이 올라갈 시각보다 늦어야 해요")
    now = get_now(at)
    with m.edit_deals() as deals:
        deal = find_mine(deals, store_id, deal_id)
        if is_daily(deal):  # 여러 날 하는 할인은 기간은 두고 매일 시간만 바꾼다
            deal["hours"] = f"{req.start}-{req.end}"
        else:
            day = deal["end"][:10]
            deal["start"] = deal["publish_at"] = f"{day}T{req.start}"
            deal["end"] = f"{day}T{req.end}"
    return view(deal, now)


@router.delete("/api/owner/{store_id}/deals/{deal_id}")
def take_down(store_id: str, deal_id: str, request: Request):
    """'내리기': 손님 화면과 목록에서 바로 사라진다"""
    check_owner(request, store_id)
    with m.edit_deals() as deals:
        deals.remove(find_mine(deals, store_id, deal_id))
    return {"id": deal_id}


@router.post("/api/store/{store_id}/view", status_code=204)
def add_view(store_id: str):
    """손님이 지도나 목록에서 가게를 눌러 볼 때마다 한 번 (#25)"""
    m.log_view(get_store(store_id)["id"])


@router.get("/api/store/{store_id}")
def store_detail(store_id: str, place: str = "아라동 중앙로 사거리", at: str = ""):
    """손님용 가게 상세: 가게 정보와 지금 손님에게 보이는 할인 (목록 화면과 같은 기준)"""
    store, now = get_store(store_id), get_now(at)
    if place not in m.PLACES:
        raise HTTPException(400, f"'{place}'는 모르는 위치예요")
    shown = m.find_nearby_deals(place, 100_000, now.isoformat(timespec="minutes"))["deals"]
    return {
        "store": {k: store[k] for k in ("id", "name", "category", "intro", "address", "hours", "photo")},
        "distance_m": round(m.distance_m(m.PLACES[place], (store["lat"], store["lng"]))),
        "deals": [{**{k: d.get(k, "") for k in ("id", "item", "price", "sale_price", "discount", "note", "copy")},
                   "start": day_hours(d)[0], "end": min(day_hours(d)[1], store["hours"]["close"])}
                  for d in shown if d["store_id"] == store_id],
    }
