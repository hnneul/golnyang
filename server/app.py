"""골냥이 서버 (#8): 웹 화면을 띄우고, 버튼을 누르면 Claude에게 물어 답을 돌려준다.
사진을 보내면 상품명·가격을 읽어 JSON으로 돌려준다 (#11).

실행 (golnyang 폴더에서): uvicorn server.app:app --reload
열기: http://127.0.0.1:8000
"""
import base64
import binascii
import json
import os
from pathlib import Path

import anthropic
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException
from fastapi.staticfiles import StaticFiles
from mcp.server.mcpserver.exceptions import ToolError
from pydantic import BaseModel

from server.mcp_server import PLACES, find_nearby_deals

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


@app.get("/api/stores")
def stores_list():
    """사장님 화면(#14)에서 쓸 가게 목록. 로그인 대신 데모용으로 가게를 고를 때 쓴다."""
    from server.mcp_server import STORES
    return [{k: s[k] for k in ("id", "name", "category", "card_category", "intro", "address", "tone")} for s in STORES]


@app.get("/api/places")
def places():
    """손님이 고를 수 있는 위치 (화면의 위치 선택 버튼)"""
    return [{"name": n, "lat": lat, "lng": lng} for n, (lat, lng) in PLACES.items()]


@app.get("/api/nearby")
def nearby(place: str = "아라동 중앙로 사거리", radius_m: int = 1000, at: str = ""):
    """손님 목록 화면(#24): 반경 안 진행 중인 할인. Claude 없이 MCP 도구 함수를 바로 부른다."""
    try:
        return find_nearby_deals(place, radius_m, at)
    except ToolError as e:
        raise HTTPException(400, str(e))


# 맨 마지막에 둬야 /api 경로를 가리지 않음
app.mount("/", StaticFiles(directory=ROOT / "web", html=True), name="web")
