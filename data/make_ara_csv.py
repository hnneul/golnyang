"""제주관광빅데이터플랫폼 '시간대별 카드 소비 패턴' 원본에서 아라동만 뽑는다.

사용법: python data/make_ara_csv.py "<원본 CSV 경로>"
결과:   data/ara_card.csv  (원본은 용량이 커서 저장소에 올리지 않음)
"""
import csv
import sys
from collections import defaultdict
from pathlib import Path

DONG = "아라동"
OUT = Path(__file__).with_name("ara_card.csv")
FIELDS = ["기준연월", "관광객구분", "업종명", "시간대", "카드 매출액(원)", "이용건수"]

src = sys.argv[1]
hours = defaultdict(set)
with open(src, encoding="utf-8-sig", newline="") as f, open(OUT, "w", encoding="utf-8", newline="") as out:
    w = csv.DictWriter(out, FIELDS, extrasaction="ignore")
    w.writeheader()
    for r in csv.DictReader(f):
        if r["읍면동명"] == DONG:
            w.writerow(r)
            if r["관광객구분"] == "도민" and r["업종명"] == "음식점업":
                hours[r["기준연월"]].add(r["시간대"])

# 추천에 쓰는 핵심 조합(도민·음식점업)은 매달 24시간이 다 있어야 한다
assert hours, "아라동 도민·음식점업 행이 없음"
bad = {m: 24 - len(h) for m, h in hours.items() if len(h) != 24}
assert not bad, f"시간대가 빠진 달: {bad}"
print(f"{OUT.name} 저장, 도민·음식점업 {len(hours)}개월 모두 24시간")
