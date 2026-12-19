"""get_weather 확인 (인터넷 필요): python -m server.test_weather"""
import os
from datetime import date, timedelta

from mcp.server.mcpserver.exceptions import ToolError

from server.mcp_server import get_weather, sky

assert [sky(c) for c in (0, 2, 45, 61, 73, 81, 95, None)] == ["맑음", "구름", "안개", "비", "눈", "소나기", "뇌우", None]

os.environ["DEMO_WEATHER"] = "rain"
w = get_weather()
assert all(x["temp_c"] == 10.0 for x in w["hourly"]) and len(w["hourly"]) == 24 and w["hourly"][18]["sky"] == "비"
assert w["hourly"][17]["precip_prob"] < 60  # 시연용 비는 저녁부터

os.environ["DEMO_WEATHER"] = ""
w = get_weather(str(date.today() + timedelta(days=1)))
assert len(w["hourly"]) == 24 and w["hourly"][0]["temp_c"] is not None
print(w["date"], [(x["hour"], x["temp_c"], x["sky"], x["precip_prob"]) for x in w["hourly"][17:21]])

for bad in ("12/25", str(date.today() - timedelta(days=1)), str(date.today() + timedelta(days=7))):
    try:
        get_weather(bad)
        raise AssertionError(bad)
    except ToolError as e:
        print("오류 확인:", e)
print("통과")
