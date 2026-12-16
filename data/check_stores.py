"""stores.json 확인: 필수 칸, 카드 데이터 업종 이름, 기준 위치에서의 거리.

실행: python data/check_stores.py
"""
import csv
import json
import math
from pathlib import Path

HERE = Path(__file__).parent
REQUIRED = ["id", "name", "category", "card_category", "icon", "intro", "sells", "menu", "lat", "lng",
            "address", "phone", "hours", "tone", "notices", "photo", "thumb", "map"]
WEB = HERE.parent / "web"

# 손님 위치 고르기 버튼에 쓸 기준점 (오픈스트리트맵 값, 첫 번째가 지도 중심이자 기본 위치)
PLACES = {
    "아라동 중앙로 사거리": (33.47445, 126.5456578),  # 아라동주민센터 아래 큰 사거리 (중앙로 × 아란7길·인다10길)
    "아라동주민센터": (33.4762712, 126.5449451),
}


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
    for key in ("photo", "thumb"):
        assert (WEB / s[key]).exists(), f"{s['id']}: 사진 파일 없음 web/{s[key]}"

name, (lat, lng) = next(iter(PLACES.items()))
print(f"가게 {len(stores)}곳 확인 완료. {name}에서 거리:")
for s in sorted(stores, key=lambda s: distance_km(lat, lng, s["lat"], s["lng"])):
    d = distance_km(lat, lng, s["lat"], s["lng"])
    print(f"  {s['id']} {s['name']:<10} {s['category']:<5} 공지 {len(s['notices'])}개 {d * 1000:>5.0f}m {'(1km 안)' if d <= 1 else '(1km 밖)'}")
