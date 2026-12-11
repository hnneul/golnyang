"""stores_table.csv(가게 표)를 stores.json으로 바꾼다.

가게 정보를 고칠 때는 표(stores_table.csv)만 고치고 이 파일을 실행한다.
지도 x·y는 위도·경도에서 계산하므로 표에 따로 적지 않는다.

실행: python data/make_stores.py
"""
import csv
import json
import math
import re
from pathlib import Path

HERE = Path(__file__).parent
CENTER = (33.47445, 126.5456578)  # 아라동 중앙로 사거리 (지도 중심, check_stores.py와 같음)
YEAR = 2026  # 공지 날짜(12/11)에 붙일 연도

# 업종 → 아이콘 이름 (화면에서 쓸 아이콘 파일 이름)
ICONS = {
    "빵집": "bread", "과일가게": "fruit", "정육점": "meat", "마트": "cart",
    "카페": "coffee", "옷가게": "shirt", "타로가게": "tarot", "소품가게": "gift",
    "레스토랑": "fork", "중국집": "noodle", "분식집": "tteokbokki",
}
DAYS = "월화수목금토일"


def to_map_xy(lat, lng):
    """위도·경도 → 지도 중심 기준 미터 (x 동쪽+, y 남쪽+, SVG 방향)"""
    x = (lng - CENTER[1]) * math.cos(math.radians(CENTER[0])) * 111320
    y = -(lat - CENTER[0]) * 110574
    return {"x": round(x, 1), "y": round(y, 1)}


def parse_menu(text):
    """'소금빵 3,000원 / 우유식빵 4,800원' → [{name, price, photo}]"""
    menu = []
    for part in text.split("/"):
        m = re.match(r"\s*(.+?)\s+([\d,]+)원\s*$", part)
        assert m, f"메뉴 형식이 '이름 가격원'이 아님: {part!r}"
        menu.append({"name": m[1], "price": int(m[2].replace(",", "")), "photo": None})
    return menu


def parse_break(text):
    """'15:00~17:00' → {start, end}, 빈칸 → None"""
    if not text.strip():
        return None
    start, end = [t.strip() for t in text.split("~")]
    return {"start": start, "end": end}


def parse_closed(text):
    """'매주 월요일' → ['월'], '연중무휴' → []"""
    return [d for d in DAYS if f"{d}요일" in text]


def parse_notices(text):
    """한 줄에 공지 하나, '12/11 내용' → [{date, text}] (최신이 먼저)"""
    notices = []
    for line in text.splitlines():
        line = line.strip().lstrip("-").strip().replace("\\", "")
        if not line:
            continue
        m = re.match(r"(\d{1,2})/(\d{1,2})\s+(.+)", line)
        assert m, f"공지 형식이 '월/일 내용'이 아님: {line!r}"
        notices.append({"date": f"{YEAR}-{int(m[1]):02d}-{int(m[2]):02d}", "text": m[3]})
    return sorted(notices, key=lambda n: n["date"], reverse=True)


stores = []
with open(HERE / "stores_table.csv", encoding="utf-8-sig") as f:
    for row in csv.DictReader(f):
        lat, lng = float(row["위도"]), float(row["경도"])
        photo = row["사진 파일"].strip()
        stores.append({
            "id": row["id"],
            "name": row["가게 이름"],
            "category": row["업종"],
            "card_category": row["카드 업종"],
            "icon": ICONS.get(row["업종"], "store"),
            "intro": row["한 줄 소개"],
            "sells": [s.strip() for s in row["파는 것"].split(",") if s.strip()],
            "menu": parse_menu(row["대표 메뉴 · 가격"]),
            "lat": lat,
            "lng": lng,
            "address": row["도로명 주소"],
            "phone": row["전화번호"],
            "hours": {
                "open": row["오픈"],
                "close": row["마감"],
                "break": parse_break(row["브레이크 타임"]),
                "closed_days": parse_closed(row["휴무일"]),
            },
            "tone": row["말투"],
            "notices": parse_notices(row["공지사항"]),
            "photo": photo,
            "thumb": photo.replace("img/stores/", "img/stores/thumb/"),
            "map": to_map_xy(lat, lng),
        })

(HERE / "stores.json").write_text(json.dumps(stores, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print(f"stores.json 저장: 가게 {len(stores)}곳")
