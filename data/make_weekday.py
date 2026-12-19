"""요일 보정값 만들기: 아라동 유동인구(제주데이터허브)의 최근 4주로 요일별 '평소 대비' 배율을 계산해
data/ara_weekday.json에 저장한다. get_spending_pattern 도구가 이 파일을 읽는다.

자료가 한 달쯤 늦게 올라오고 API가 한 번에 100행까지라, 매번 받지 않고 가끔 이 스크립트로 새로 만든다.
실행: python data/make_weekday.py  (키: .env의 JEJU_HUB_KEY)
"""
import json
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path

from check_footfall import fetch, load_key

DAYS = "월화수목금토일"

key = load_key()
d = date.today()
while not fetch(key, d.strftime("%Y%m%d"))["totCnt"]:  # 자료가 있는 마지막 날 찾기
    d -= timedelta(days=1)
last = d

totals = {}  # 날짜 → 그날 아라동 유동인구 합 (성별·나이대 16행, 거주+직장+방문)
for i in range(28):
    day = last - timedelta(days=i)
    rows = fetch(key, day.strftime("%Y%m%d"))["data"]
    totals[day] = sum(r["resdPop"] + r["workPop"] + r["visitPop"] for r in rows)

avg = sum(totals.values()) / len(totals)
by_wd = defaultdict(list)
for day, t in totals.items():
    by_wd[day.weekday()].append(t)
factor = {DAYS[w]: round(sum(v) / len(v) / avg, 3) for w, v in sorted(by_wd.items())}

out = {"from": str(last - timedelta(days=27)), "to": str(last), "factor": factor,
       "note": "같은 요일 4번의 평균 유동인구 ÷ 4주 전체 하루 평균. 1보다 크면 평소보다 사람이 많은 요일"}
(Path(__file__).parent / "ara_weekday.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
print(json.dumps(out, ensure_ascii=False, indent=1))
