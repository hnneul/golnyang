"""제주데이터허브 '읍면동 내국인 유동인구' API에 아라동 최신 자료가 있는지 확인한다.

사용법: python data/check_footfall.py
키:     .env 의 JEJU_HUB_KEY (저장소 폴더나 그 상위 폴더에서 찾음)
"""
import json
import os
import urllib.parse
import urllib.request
from datetime import date, timedelta
from pathlib import Path

URL = "https://open.jejudatahub.net/api/proxy/Daaa1t3at3tt8a8DD3t55538t35Dab1t/"


def load_key():
    if os.environ.get("JEJU_HUB_KEY"):
        return os.environ["JEJU_HUB_KEY"]
    for d in Path(__file__).resolve().parents:
        env = d / ".env"
        if env.exists():
            for line in env.read_text().splitlines():
                k, _, v = line.partition("=")
                if k.strip() == "JEJU_HUB_KEY":
                    return v.strip().strip('"')
    raise SystemExit("JEJU_HUB_KEY를 .env에서 못 찾음")


def fetch(key, day, emd="아라동", limit=100):
    q = urllib.parse.urlencode({"startDate": day, "endDate": day, "emd": emd, "limit": limit})
    with urllib.request.urlopen(URL + key + "?" + q, timeout=15) as r:
        return json.load(r)


if __name__ == "__main__":
    key = load_key()
    print("문서 예시(20191020 아라동):", fetch(key, "20191020")["totCnt"], "행")

    # 연도별 1월 15일 → 자료 있는 마지막 해를 찾고, 그 다음 해부터 한 달씩 확인
    years = [y for y in range(2017, date.today().year + 1) if fetch(key, f"{y}0115")["totCnt"]]
    print("1월 15일 자료가 있는 해:", years)
    last = None
    d = date(years[-1] if years else 2019, 1, 15)
    while d <= date.today():
        if fetch(key, d.strftime("%Y%m%d"))["totCnt"]:
            last = d
        d = (d.replace(day=1) + timedelta(days=32)).replace(day=15)
    print("자료가 있는 마지막 달(15일 기준):", last)
    if last:
        rows = fetch(key, last.strftime("%Y%m%d"))["data"]
        print(json.dumps(rows[:2], ensure_ascii=False, indent=1))
