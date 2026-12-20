"""POST /api/promo 확인 (Claude 호출, 가게 11곳이라 1~2분): python -m server.test_promo"""
import json
import re

from fastapi import HTTPException
from pydantic import ValidationError

from server.app import PromoRequest, promo
from server.mcp_server import STORES

PERIOD = {"start": "18:00", "end": "21:00"}


def req(store_id="s01", **item):
    return PromoRequest(store_id=store_id, items=[item], period=PERIOD)


# 잘못된 요청은 Claude를 부르기 전에 막는다
for bad in ({"name": "", "sale_price": 1000}, {"name": "빵", "sale_price": 0}, {"name": "빵"}):
    try:
        req(**bad)
        raise AssertionError(bad)
    except ValidationError:
        pass
try:
    promo(req("s99", name="빵", sale_price=1000))
    raise AssertionError("없는 가게")
except HTTPException as e:
    assert e.status_code == 400

for s in STORES:
    m = s["menu"][0]
    sale = m["price"] // 2
    out = promo(req(s["id"], name=m["name"], original_price=m["price"], sale_price=sale))
    print(s["name"], json.dumps(out, ensure_ascii=False, indent=1))
    d, i = out["daangn"], out["instagram"]
    assert out["copy"] == i["body"]
    # 받은 가격만 썼는지 (원래 가격, 할인 가격, 깎인 금액)
    won = {int(x.replace(",", "")) for x in re.findall(r"([\d,]*\d)원", " ".join([d["title"], d["body"], i["headline"], i["body"]]))}
    assert sale in won and won <= {m["price"], sale, m["price"] - sale}, won
    assert "21" in d["body"] or "9시" in d["body"], "마감 시각이 없음"
    # SKILL.md 길이 규칙
    for name, text, limit in (("title", d["title"], 25), ("headline", i["headline"], 14), ("body", i["body"], 80)):
        if len(text) > limit:
            print(f"  ! {name} {len(text)}자 (규칙 {limit}자)")
    assert len(i["tags"]) == 3 and i["tags"][0] == "#아라동", i["tags"]
print("통과")
