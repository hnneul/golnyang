"""register_deal, POST /api/deals 확인: python -m server.test_deal (data/deals.json은 건드리지 않음)"""
import os
import shutil
import tempfile
from datetime import date, datetime, timedelta
from pathlib import Path

from mcp.server.mcpserver.exceptions import ToolError

os.environ["DEMO_PASSWORD"] = "시험-pw"
os.environ["DATABASE_URL"] = ""  # .env에 배포 DB가 있어도 건드리지 않게
import server.mcp_server as m

tmp = Path(tempfile.mkdtemp()) / "deals.json"
shutil.copy(m.DEALS_FILE, tmp)
m.DEALS_FILE = tmp  # 진짜 파일 대신 복사본에 쓴다
today = date.today().isoformat()

# 시연 흐름: 15시에 17:30으로 예약 → 17:29엔 안 보이고 17:30엔 보임 → 21시 마감 뒤엔 안 보임
d = m.register_deal("s01", "버터 소금빵 4개 세트", 12000, 6000, "18:00", "21:00", publish_at="17:30", copy="반값이에요")
assert d["id"] == "d11" and d["publish_at"] == f"{today}T17:30", d
seen = lambda at: "버터 소금빵 4개 세트" in [x["item"] for x in m.find_nearby_deals(at=f"{today}T{at}")["deals"]]
assert not seen("17:29") and seen("17:30") and seen("20:59") and not seen("21:01")
print("예약 확인:", d)

# 예약 없이 올리면 바로 보임 (할인 시작 전이어도)
soon = (datetime.now() + timedelta(minutes=1)).isoformat(timespec="minutes")
if soon < f"{today}T23:59":
    d2 = m.register_deal("골냥 마트 아라점", "김밥", 3500, 2500, "23:00", "23:59")
    assert d2["id"] == "d12" and "김밥" in [x["item"] for x in m.find_nearby_deals(at=soon)["deals"]]

for bad in (("s01", "빵", 3000, 3000, "18:00", "21:00"),  # 할인 안 됨
            ("s01", "빵", 3000, 1500, "21:00", "18:00"),  # 마감이 시작보다 앞
            ("s01", "빵", 3000, 1500, "18:00", "21:00", "22:00"),  # 마감 뒤 예약
            ("s01", "빵", 3000, 1500, "6시", "21:00"),
            ("없는가게", "빵", 3000, 1500, "18:00", "21:00")):
    try:
        m.register_deal(*bad)
        raise AssertionError(bad)
    except ToolError as e:
        print("오류 확인:", e)

# API: 혜린 #70 요청 형식 그대로
from fastapi.testclient import TestClient
from server import owner
from server.app import app

c = TestClient(app)
body = {"store_id": "s05", "item": "몰래 올린 빵", "price": 5500, "sale_price": 4000, "hours": {"start": "18:00", "end": "21:00"}}
assert c.post("/api/deals", json=body).status_code == 401  # 로그인 없이는 못 올림
c.cookies.set(owner.COOKIE, owner.sign("s05"))
assert c.post("/api/deals", json=body | {"store_id": "s01"}).status_code == 403  # 남의 가게
assert not any(d["item"] == "몰래 올린 빵" for d in m.load_deals())
r = c.post("/api/deals", json={"store_id": "s05", "item": "귤 라떼", "price": 5500, "sale_price": 4000,
                               "hours": {"start": "18:00", "end": "21:00"}, "publish_at": "17:30", "copy": "..."})
assert r.status_code == 200 and r.json()["copy"] == "...", r.text
r = c.post("/api/deals", json={"store_id": "s05", "item": "귤 라떼", "price": 5500, "sale_price": 6000,
                               "hours": {"start": "18:00", "end": "21:00"}})
assert r.status_code == 400, r.text
print("API 확인:", r.json()["detail"])
print("통과")
