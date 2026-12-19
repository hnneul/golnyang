"""find_nearby_deals, get_view_stats 확인: python -m server.test_nearby"""
from mcp.server.mcpserver.exceptions import ToolError

from server.mcp_server import PLACES, distance_m, find_nearby_deals, get_view_stats

# 하버사인: 중앙로 사거리 ↔ 주민센터는 약 210m
d = distance_m(PLACES["아라동 중앙로 사거리"], PLACES["아라동주민센터"])
assert 190 < d < 230, d

for place in PLACES:  # 두 위치 모두 1km 안 할인만, 가까운 순
    r = find_nearby_deals(place, at="2026-12-23T15:30")
    assert all(x["distance_m"] <= 1000 for x in r["deals"])
    assert [x["distance_m"] for x in r["deals"]] == sorted(x["distance_m"] for x in r["deals"])
    stores = [x["store"] for x in r["deals"]]
    if place == "아라동 중앙로 사거리":  # 고양이반점은 사거리에서 1,035m (주민센터에서는 1km 안)
        assert "고양이반점" not in stores, "1km 밖 가게가 보임"
    assert "비스트로 골목 아라" not in stores, "끝난 할인이 보임"
    print(place, f"{r['count']}개, 반경 밖 {r['far_count']}개:",
          ", ".join(f"{x['store']} {x['item']} {x['distance_m']}m" for x in r["deals"]))

# 17:00: 고양이반점 브레이크(15:00~16:30)가 끝나 영업 중
wide = find_nearby_deals(radius_m=1100, at="2026-12-23T17:00")
assert "고양이반점" in [x["store"] for x in wide["deals"]], "반경을 넓히면 보여야 함"
morning = find_nearby_deals(at="2026-12-23T08:00")
assert all(x["store"] != "골냥스 베이크샵" for x in morning["deals"]), "15시 시작 할인이 아침에 보임"

assert find_nearby_deals(at="2026-12-23T03:00")["count"] == 0, "새벽 3시엔 문 연 가게가 없음"

for store in ("골냥스 베이크샵", "s07"):
    v = get_view_stats(store, "2026-12-23")
    assert len(v["hourly"]) == 24 and v["total"] > 0 and v == get_view_stats(store, "2026-12-23")
    print(v["store"], "조회", v["total"], "피크", v["peak_hours"])
assert get_view_stats("s01", "2026-12-23")["total"] > get_view_stats("s07", "2026-12-23")["total"], "먼 가게가 더 많음"

for bad in (lambda: find_nearby_deals("제주대"), lambda: find_nearby_deals(at="내일"),
            lambda: get_view_stats("없는가게"), lambda: get_view_stats("s01", "12/23")):
    try:
        bad()
        raise AssertionError("오류가 나야 함")
    except ToolError as e:
        print("오류 확인:", e)
print("통과")
