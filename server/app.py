"""골냥이 서버 (#8): 웹 화면을 띄우고, 버튼을 누르면 Claude에게 물어 답을 돌려준다.
사진을 보내면 상품명·가격을 읽어 JSON으로 돌려준다 (#11).

실행 (golnyang 폴더에서): uvicorn server.app:app --reload
열기: http://127.0.0.1:8000
"""
import base64
import binascii
import json
import os
from datetime import date
from pathlib import Path

import anthropic
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from mcp.server.mcpserver.exceptions import ToolError
from pydantic import BaseModel, Field

from server import agent
from server.mcp_server import find_store, get_spending_pattern, register_deal

ROOT = Path(__file__).parent.parent
load_dotenv(ROOT / ".env")  # ANTHROPIC_API_KEY
# 키가 비어 있으면 첫 요청에서 알 수 없는 TypeError가 나므로 시작할 때 막는다
if not os.getenv("ANTHROPIC_API_KEY"):
    raise SystemExit(".env에 ANTHROPIC_API_KEY를 넣어 주세요 (.env.example 참고)")

MODEL = "claude-opus-5-5"
client = anthropic.Anthropic()
app = FastAPI(title="골냥이")


class ChatRequest(BaseModel):
    message: str = "안녕"


def ask(content, **extra):
    """Claude에게 한 번 묻고 응답을 돌려준다. 오류는 화면에 보여 줄 문구로 바꾼다."""
    try:
        res = client.beta.messages.create(
            model=MODEL,
            max_tokens=1024,
            # 안전 필터에 걸려 거절되면 서버에서 다른 모델로 다시 시도
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            messages=[{"role": "user", "content": content}],
            **extra,
        )
    except anthropic.AuthenticationError:
        raise HTTPException(500, ".env의 ANTHROPIC_API_KEY를 확인하세요")
    except anthropic.APIError as e:
        raise HTTPException(502, f"Claude 호출 실패: {e}")

    if res.stop_reason == "refusal":
        raise HTTPException(502, "Claude가 답하지 않았어요")
    return res


def text_of(res):
    return "".join(b.text for b in res.content if b.type == "text")


@app.post("/api/chat")
def chat(req: ChatRequest):
    res = ask(req.message, output_config={"effort": "low"})
    return {"reply": text_of(res), "model": res.model}


IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_IMAGE_BYTES = 5 * 1024 * 1024

# 가격이 사진에 안 보이면 null: 사장님이 등록 폼(#14)에서 채운다
PRICE = {"type": ["integer", "null"], "description": "원 단위 정수, 사진에 안 보이면 null"}
PHOTO_SCHEMA = {
    "type": "object",
    "properties": {
        "items": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "name": {"type": "string"},
                    "name_guessed": {"type": "boolean", "description": "라벨을 못 읽어 모습으로 추정한 이름이면 true"},
                    "original_price": PRICE,
                    "sale_price": PRICE,
                    "count": {"type": ["integer", "null"], "description": "확실히 셀 수 있을 때만, 아니면 null"},
                },
                "required": ["name", "name_guessed", "original_price", "sale_price", "count"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["items"],
    "additionalProperties": False,
}
PHOTO_PROMPT = """가게 사장님이 마감 할인으로 팔 상품 사진을 올렸어요.
사진에 보이는 판매 상품을 모두 찾아 상품명, 원래 가격, 할인 가격, 개수를 적어 주세요.
- 같은 상품이 여러 개 있으면 한 줄로 합치세요.
- count는 하나하나 확실히 셀 수 있을 때만 적으세요. 쌓여 있거나 가려져서 정확히 모르면 대충 세지 말고 null로 두세요.
- 상품명은 라벨이나 가격표에서 읽은 그대로 한국어로 적으세요. 글씨가 안 읽히면 모습을 보고 추정한 이름(예: "김치")을 적고 name_guessed를 true로 하세요.
- 가격은 사진에 실제로 보이는 숫자만 원 단위로 적고, 안 보이면 null로 두세요. 추측하지 마세요.
- sale_price는 취소선, "할인", "마감", "세일" 같은 할인 표시가 있을 때만 적으세요. 세트 가격이나 그냥 적힌 가격은 original_price예요.
- 판매 상품이 없는 사진이면 items를 빈 목록으로 두세요."""


class PhotoRequest(BaseModel):
    image: str  # data URL: "data:image/jpeg;base64,...."


@app.post("/api/photo")
def photo(req: PhotoRequest):
    head, _, data = req.image.partition(",")
    media_type = head.removeprefix("data:").removesuffix(";base64")
    if media_type not in IMAGE_TYPES or not head.endswith(";base64"):
        raise HTTPException(400, "jpg, png, webp 사진만 올릴 수 있어요")
    try:
        size = len(base64.b64decode(data, validate=True))
    except binascii.Error:
        raise HTTPException(400, "사진 파일을 읽을 수 없어요")
    if size > MAX_IMAGE_BYTES:
        raise HTTPException(400, "사진은 5MB까지만 올릴 수 있어요")

    res = ask(
        [
            {"type": "image", "source": {"type": "base64", "media_type": media_type, "data": data}},
            {"type": "text", "text": PHOTO_PROMPT},
        ],
        output_config={"effort": "low", "format": {"type": "json_schema", "schema": PHOTO_SCHEMA}},
    )
    return json.loads(text_of(res))


class DealHours(BaseModel):
    start: str  # "18:00"
    end: str


class DealRequest(BaseModel):
    store_id: str
    item: str
    price: int
    sale_price: int
    hours: DealHours
    publish_at: str = ""  # "17:30"이면 그때 손님 화면에 올라감(예약), 비우면 바로
    copy_text: str = Field("", alias="copy")  # 혜린 #70 형식은 "copy". BaseModel.copy와 이름이 겹쳐서 바꿔 받음


@app.post("/api/deals")
def post_deal(req: DealRequest):
    """사장님 화면의 '할인 올리기' (#12). 저장한 할인을 돌려준다."""
    try:
        return register_deal(req.store_id, req.item, req.price, req.sale_price, req.hours.start, req.hours.end,
                             publish_at=req.publish_at, copy=req.copy_text)
    except ToolError as e:
        raise HTTPException(400, str(e))


RECOMMEND_SCHEMA = {
    "type": "object",
    "properties": {
        "best_time": {"type": "string", "description": "HH:MM, 30분 단위"},
        "reason": {"type": "array", "items": {"type": "string"}, "description": "세 줄"},
    },
    "required": ["best_time", "reason"],
    "additionalProperties": False,
}
RECOMMEND_TOOLS = {"get_spending_pattern", "get_weather", "find_nearby_deals", "get_view_stats"}
RECOMMEND_PROMPT = """오늘은 {today}({today_wd})입니다. 사장님 가게는 {name}({category})이고,
영업 {open}~{close}{brk}, 휴무 {closed}입니다.
{day}({wd})에 할인 글을 손님 화면에 올릴 가장 좋은 시각 하나를 골라 주세요.

- get_spending_pattern(store="{id}", day="{day}")과 get_weather(day="{day}")를 꼭 부르세요.
- find_nearby_deals(at="{day}T15:00"), (at="{day}T18:00")처럼 시각을 바꿔 불러 주변 가게 할인 시간을 보세요.
- 골목 조율: 밥집(레스토랑, 중국집, 분식집)과 빵집은 서로 돕는 사이라 할인 시간을 맞추고
  (밥 먹으러 나온 손님이 빵도 사 가게), 빵집과 카페는 손님을 나눠 갖는 사이라 시간을 엇갈리게 하세요.
- 손님은 결제하기 1시간쯤 전에 할인을 찾아봅니다. 비 예보가 있으면 그 시간대 걸어 다니는 손님이 줄어요.
- get_view_stats는 시연용 가짜 조회 기록이니 참고로만 쓰세요.
- 영업시간 안에서 HH:00 또는 HH:30으로 고르세요.
- reason은 딱 세 줄, 줄마다 도구에서 받은 숫자를 하나 이상 넣고 도구에 없는 숫자는 쓰지 마세요."""


@app.get("/api/recommend")
async def recommend(store: str, day: str = "", weather: str = ""):
    """사장님 화면의 '언제 올릴까요?' (#21). weather는 시연용 clear/rain, 비우면 실제 예보."""
    try:
        s = find_store(store)
        d = date.fromisoformat(day) if day else date.today()
        pattern = get_spending_pattern(s["id"], str(d))
    except (ToolError, ValueError) as e:
        raise HTTPException(400, str(e))
    if weather not in ("", "clear", "rain"):
        raise HTTPException(400, "weather는 clear나 rain만 됩니다")

    # 그래프와 기준선은 AI 없이 서버가 계산 (문 닫은 시간은 0)
    share = {x["hour"]: x["share"] for x in pattern["hourly"]}
    hourly = [{"hour": h, "score": share.get(h, 0)} for h in range(24)]
    peak = pattern["peak_hours"][0]
    baseline = f"{peak - 1 if peak - 1 in share else peak:02d}:00"  # 결제가 가장 많은 시간 1시간 전

    wd = "월화수목금토일"[d.weekday()]
    h = s["hours"]
    if wd in h["closed_days"]:
        return {"best_time": None, "reason": [f"{d} {wd}요일은 쉬는 날이에요"], "hourly": hourly,
                "baseline": None, "tools": []}

    brk = f", 브레이크 {h['break']['start']}~{h['break']['end']}" if h.get("break") else ""
    system = RECOMMEND_PROMPT.format(
        today=date.today(), today_wd="월화수목금토일"[date.today().weekday()], name=s["name"], category=s["category"],
        open=h["open"], close=h["close"], brk=brk, closed=", ".join(h["closed_days"]) or "없음",
        day=d, wd=wd, id=s["id"])
    try:
        res = await agent.ask(f"{d} {s['name']} 할인, 몇 시에 올릴까요?", system=system,
                              schema=RECOMMEND_SCHEMA, demo_weather=weather, only=RECOMMEND_TOOLS)
    except anthropic.APIError as e:
        raise HTTPException(502, f"Claude 호출 실패: {e}")
    if res["stop_reason"] != "end_turn":
        raise HTTPException(502, f"추천을 끝내지 못했어요 ({res['stop_reason']})")
    return {**json.loads(res["reply"]), "hourly": hourly, "baseline": baseline, "tools": res["tool_calls"]}


# 맨 마지막에 둬야 /api 경로를 가리지 않음
app.mount("/", StaticFiles(directory=ROOT / "web", html=True), name="web")
