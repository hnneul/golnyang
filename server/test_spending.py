"""get_spending_pattern 확인: python -m server.test_spending"""
from mcp.server.mcpserver.exceptions import ToolError

from server.mcp_server import get_spending_pattern

for store in ("s01", "s04"):  # 음식점업, 소매업 (이름은 바뀔 수 있어 id로)
    p = get_spending_pattern(store, "2026-12-12")
    assert len(p["hourly"]) == 24 and abs(sum(x["share"] for x in p["hourly"]) - 100) < 0.5
    assert p["weekday"]["weekday"] == "토" and p["peak_hours"][0] == max(p["hourly"], key=lambda x: x["share"])["hour"]
    print(p["store"], p["card_category"], p["months"], "피크", p["peak_hours"],
          "17~20시", [x["share"] for x in p["hourly"][17:21]], "토요일 배율", p["weekday"]["factor"])

for bad in (("없는가게", ""), ("s01", "12/12")):
    try:
        get_spending_pattern(*bad)
        raise AssertionError(bad)
    except ToolError as e:
        print("오류 확인:", e)
print("통과")
