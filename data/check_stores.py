"""stores.json 확인: 필수 칸, 카드 데이터 업종 이름, 기준 위치에서의 거리.

실행: python data/check_stores.py
"""
import csv
import json
import math
from pathlib import Path

HERE = Path(__file__).parent
REQUIRED = ["id", "name", "category", "card_category", "icon", "lat", "lng", "address", "hours", "tone"]

# 손님 위치 고르기 버튼에 쓸 기준점 (오픈스트리트맵 값, 첫 번째가 기본 위치)
PLACES = {
    "제주대 정문": (33.4592796, 126.5611458),
    "제주대 후문": (33.4509690, 126.5582456),
    "중앙도서관": (33.452696, 126.560939),
    "제주대학교입구 정류장": (33.4562670, 126.5517500),
}
# 제주대 아라캠퍼스 안에는 가게를 두지 않는다 (경계는 tools/make_map.py가 OSM에서 뽑아 둔 것)
CAMPUS = json.loads((HERE / "map" / "campus.json").read_text(encoding="utf-8"))


def in_polygon(lat, lng, poly):
    """점이 다각형 안에 있는지 (반직선 교차 횟수로 판단)"""
    inside = False
    for i in range(len(poly)):
        y1, x1 = poly[i]
        y2, x2 = poly[i - 1]
        if (y1 > lat) != (y2 > lat) and lng < (x2 - x1) * (lat - y1) / (y2 - y1) + x1:
            inside = not inside
    return inside


def distance_km(lat1, lng1, lat2, lng2):
    """두 좌표 사이 거리(km) - 하버사인 공식"""
    r = 6371
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lng2 - lng1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(a))


stores = json.loads((HERE / "stores.json").read_text(encoding="utf-8"))
with open(HERE / "ara_card.csv", encoding="utf-8") as f:
    card_categories = {row["업종명"] for row in csv.DictReader(f)}

ids = set()
for s in stores:
    missing = [k for k in REQUIRED if k not in s]
    assert not missing, f"{s.get('id')}: 빠진 칸 {missing}"
    assert s["id"] not in ids, f"id 중복: {s['id']}"
    ids.add(s["id"])
    assert s["card_category"] in card_categories, f"{s['id']}: 카드 데이터에 없는 업종 '{s['card_category']}'"
    assert not in_polygon(s["lat"], s["lng"], CAMPUS), f"{s['id']} {s['name']}: 제주대 캠퍼스 안에 있어요"

name, (lat, lng) = next(iter(PLACES.items()))
print(f"가게 {len(stores)}곳 확인 완료. {name}에서 거리:")
for s in sorted(stores, key=lambda s: distance_km(lat, lng, s["lat"], s["lng"])):
    d = distance_km(lat, lng, s["lat"], s["lng"])
    print(f"  {s['id']} {s['name']:<10} {s['category']:<6} {d * 1000:>5.0f}m {'(1km 안)' if d <= 1 else '(1km 밖)'}")
