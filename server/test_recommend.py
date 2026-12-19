"""GET /api/recommend 확인 (Claude 호출, 인터넷 필요): python -m server.test_recommend"""
import asyncio
import json
from datetime import date, timedelta

from server.app import recommend
from server.mcp_server import find_store


def day_of(store, closed):
    """오늘부터 7일 안에서 쉬는 날(closed=True) 또는 여는 날 하나"""
    off = find_store(store)["hours"]["closed_days"]
    days = (date.today() + timedelta(days=i) for i in range(7))
    return str(next(d for d in days if ("월화수목금토일"[d.weekday()] in off) == closed))


off = asyncio.run(recommend("s01", at=day_of("s01", True) + "T00:00"))
assert off["best_time"] is None and off["reason"] is None and "쉬는 날" in off["message"] and off["tools"] == []

for store, weather in (("s01", "clear"), ("s01", "rain"), ("s05", "clear"), ("s10", "rain")):
    r = asyncio.run(recommend(store, weather=weather, at=day_of(store, False) + "T00:00"))
    print(store, weather, r["best_time"], json.dumps(r["reason"], ensure_ascii=False, indent=1))
    h = find_store(store)["hours"]
    assert h["open"] <= r["best_time"] < h["close"] and r["best_time"][3:] in ("00", "30"), r["best_time"]
    assert set(r["reason"]) == {"spending", "weather", "nearby"}
    assert all(any(c.isdigit() for c in v) for k, v in r["reason"].items() if k != "nearby"), r["reason"]
    assert "조회" not in " ".join(r["reason"].values()), "가짜 조회 기록이 근거에 들어감"
    assert {"get_spending_pattern", "get_weather", "find_nearby_deals"} <= {t["tool"] for t in r["tools"]}
    assert len(r["hourly"]) == 24
# 이미 지난 시각은 추천하지 않고, 닫기 직전이면 안내만 한다
openday = day_of("s01", False)
late = asyncio.run(recommend("s01", weather="clear", at=f"{openday}T18:10"))
print("18:10에 물으면", late["best_time"], late["baseline"])
assert late["best_time"] >= "18:30" and late["baseline"] >= "18:30"
assert asyncio.run(recommend("s01", at=f"{openday}T20:50"))["best_time"] is None
print("통과")
