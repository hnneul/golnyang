"""get_spending_pattern 확인: python -m server.test_spending"""
from mcp.server.mcpserver.exceptions import ToolError

from server.mcp_server import get_spending_pattern

for store in ("s01", "s04"):  # 음식점업, 소매업 (이름은 바뀔 수 있어 id로)
    p = get_spending_pattern(store, "2026-12-12")
    assert abs(sum(x["share"] for x in p["hourly"]) - 100) < 0.5
    assert p["weekday"]["weekday"] == "토" and p["peak_hours"][0] == max(p["hourly"], key=lambda x: x["share"])["hour"]
    print(p["store"], p["card_category"], p["months"], "피크", p["peak_hours"],
          "토요일 배율", p["weekday"]["factor"])

# 영업시간만: 07:30~21:00 → 7~20시, 브레이크 15:00~17:00 → 15·16시 빠짐, 15:00~16:30 → 16시는 남음
from server.mcp_server import open_hours
assert open_hours({"open": "07:30", "close": "21:00"}) == list(range(7, 21))
assert 15 not in open_hours({"open": "11:30", "close": "22:00", "break": {"start": "15:00", "end": "17:00"}})
assert 16 not in open_hours({"open": "11:30", "close": "22:00", "break": {"start": "15:00", "end": "17:00"}})
assert 16 in open_hours({"open": "11:00", "close": "21:00", "break": {"start": "15:00", "end": "16:30"}})
assert [x["hour"] for x in get_spending_pattern("s07", "2026-12-12")["hourly"]][0] == 13  # 타로 13시 오픈

import server.mcp_server as m
m.STORES.append({**m.STORES[0], "id": "x99", "name": "테스트 가게", "card_category": "없는업종"})  # 카드 데이터에 없는 업종
for bad in (("없는가게", ""), ("s01", "12/12"), ("x99", "")):
    try:
        get_spending_pattern(*bad)
        raise AssertionError(bad)
    except ToolError as e:
        print("오류 확인:", e)
print("통과")
