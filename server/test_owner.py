"""내 가게 홈·가게 상세 API 확인: python -m server.test_owner (data/deals.json은 건드리지 않음, Claude도 부르지 않음)"""
import os
import shutil
import tempfile
from datetime import date
from pathlib import Path

os.environ["DEMO_PASSWORD"] = "시험-pw"
os.environ["DATABASE_URL"] = ""  # .env에 배포 DB가 있어도 건드리지 않게
import server.mcp_server as m

tmp = Path(tempfile.mkdtemp()) / "deals.json"
shutil.copy(m.DEALS_FILE, tmp)
m.DEALS_FILE = tmp  # 진짜 파일 대신 복사본에 쓴다
m.VIEWS_FILE = tmp.with_name("views.csv")

from fastapi import FastAPI
from fastapi.testclient import TestClient
from server import owner

app = FastAPI()
app.include_router(owner.router)
c = TestClient(app)
c.cookies.set(owner.COOKIE, owner.sign("s01"))
today = date.today().isoformat()
status = lambda at, id: {d["id"]: d["status"] for d in c.get(f"/api/owner/s01?at={today}T{at}").json()["deals"]}.get(id)

# 17:00으로 예약 → 15시엔 예약됨, 17시엔 올라감, 20:01엔 마감
new = m.register_deal("s01", "시험 소금빵", 3000, 1500, "17:00", "20:00", publish_at="17:00")["id"]
assert [status(t, new) for t in ("15:00", "17:00", "20:01")] == ["reserved", "live", "ended"]

# 매일 15~18시 할인(d01)도 시각에 따라 바뀜
assert [status(t, "d01") for t in ("14:00", "15:30", "18:30")] == ["reserved", "live", "ended"]

# 로그인: 쿠키가 없거나 지어낸 쿠키면 401, 다른 가게로 로그인했으면 403
for cookie, code in (("", 401), ("s01", 401), ("s01.abc", 401), (owner.sign("s02"), 403),
                     ("s01." + owner.sign("s02").partition(".")[2], 401)):
    h = {"Cookie": f"{owner.COOKIE}={cookie}"}
    assert c.patch(f"/api/owner/s01/deals/{new}", json={"start": "15:00", "end": "19:00"}, headers=h).status_code == code
    assert c.delete(f"/api/owner/s01/deals/{new}", headers=h).status_code == code
os.environ["DEMO_PASSWORD"] = ""  # 설정이 비면 빈 키로 만든 서명도 막는다
assert c.delete(f"/api/owner/s01/deals/{new}", headers={"Cookie": f"{owner.COOKIE}={owner.sign('s01')}"}).status_code == 401
os.environ["DEMO_PASSWORD"] = "시험-pw"
c.cookies.set(owner.COOKIE, owner.sign("s01"))

# 수정: 손님에게 보이는 시각도 같이 바뀜
r = c.patch(f"/api/owner/s01/deals/{new}?at={today}T15:00", json={"start": "15:00", "end": "19:00"})
assert r.status_code == 200 and (r.json()["status"], r.json()["end"]) == ("live", "19:00"), r.text
saved = next(d for d in m.load_deals() if d["id"] == new)
assert saved["publish_at"] == f"{today}T15:00" and saved["end"] == f"{today}T19:00"
assert c.patch("/api/owner/s01/deals/d01", json={"start": "16:00", "end": "18:00"}).json()["start"] == "16:00"

# 막아야 하는 것: 거꾸로 된 시간, 잘못된 시각, 남의 가게 할인, 없는 가게
assert c.patch(f"/api/owner/s01/deals/{new}", json={"start": "19:00", "end": "17:00"}).status_code == 400
assert c.patch(f"/api/owner/s01/deals/{new}", json={"start": "5시", "end": "17:00"}).status_code == 422
assert c.delete("/api/owner/s01/deals/d02").status_code == 404
assert c.get("/api/owner/s99").status_code == 403

# 내리기: 목록에서 사라지고 다른 할인은 그대로
before = len(m.load_deals())
assert c.delete(f"/api/owner/s01/deals/{new}").status_code == 200
assert status("15:00", new) is None and len(m.load_deals()) == before - 1
assert c.delete(f"/api/owner/s01/deals/{new}").status_code == 404

# 손님용 가게 상세: 지금 보이는 할인만, 거리와 함께
r = c.get("/api/store/s09?at=2026-12-23T18:30").json()
assert r["store"]["name"] == "비스트로 골목 아라" and [d["item"] for d in r["deals"]] == ["저녁 2인 세트"], r
assert 200 < r["distance_m"] < 350 and r["deals"][0]["end"] == "21:00"
assert c.get("/api/store/s09?at=2026-12-23T17:30").json()["deals"] == []
assert c.get("/api/store/s99").status_code == 404 and c.get("/api/store/s01?place=없는곳").status_code == 400

# 조회 기록 (#25): 누른 만큼 그 가게만 늘어남
assert m.get_view_stats("s01")["real"] == 0
for _ in range(2):
    assert c.post("/api/store/s01/view").status_code == 204
assert [m.get_view_stats(x)["real"] for x in ("s01", "s02")] == [2, 0]
assert m.get_view_stats("s01", "2026-01-01")["real"] == 0
assert c.post("/api/store/s99/view").status_code == 404

# 지도 화면: 손님에게 보이는 할인만 live (영업시간·휴무일도 서버 기준)
live = lambda at: {d["id"] for d in c.get(f"/api/board?at={at}").json()["deals"] if d["live"]}
assert live("2026-12-23T18:30") == {d["id"] for d in m.find_nearby_deals(radius_m=100_000, at="2026-12-23T18:30")["deals"]} != set()
assert not any(d["store_id"] == "s01" and d["live"] for d in c.get("/api/board?at=2026-12-21T16:00").json()["deals"])  # 월요일 휴무

# 추천 화면의 골목 할인 시간에는 시간을 정한 할인만
from server.app import alley_deals
alley = {x["store"]: (x["start"], x["end"]) for x in alley_deals("s01", date(2026, 12, 23))}
assert alley == {"골목 분식": ("15:00", "17:00"), "비스트로 골목 아라": ("18:00", "21:00")}, alley
print("통과")
