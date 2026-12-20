"""할인 수정과 날짜 지정 예약을 임시 파일로 확인한다."""
import json
import base64
import os
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

os.environ["DEMO_PASSWORD"] = "시험-pw"
os.environ["DATABASE_URL"] = ""  # .env에 배포 DB가 있어도 건드리지 않게

from fastapi.testclient import TestClient
from server import mcp_server, owner
with patch.dict(os.environ, {"ANTHROPIC_API_KEY": "test-only"}):
    from server.app import app


class DealUpdateTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = Path(self.temp.name) / "deals.json"
        self.path.write_text(json.dumps([{
            "id": "d01", "store_id": "s01", "item": "소금빵",
            "price": 3000, "sale_price": 1500, "copy": "안녕하세요",
            "start": "2026-12-15T17:00", "end": "2026-12-31T20:00",
            "publish_at": "2026-12-23T17:00",
        }], ensure_ascii=False), encoding="utf-8")
        self.patch = patch.object(mcp_server, "DEALS_FILE", self.path)
        self.patch.start()
        self.client = TestClient(app)
        self.client.cookies.set(owner.COOKIE, owner.sign("s01"))

    def tearDown(self):
        self.client.close()
        self.patch.stop()
        self.temp.cleanup()

    def test_update_is_persisted_and_listed(self):
        response = self.client.patch("/api/deals/d01", json={
            "store_id": "s01", "start": "2026-12-15T18:00",
            "end": "2026-12-31T21:00", "publish_at": "2026-12-23T18:00",
        })
        self.assertEqual(response.status_code, 200, response.text)
        saved = self.client.get("/api/deals").json()["deals"][0]
        self.assertEqual(saved["publish_at"], "2026-12-23T18:00")
        self.assertEqual(saved["end"], "2026-12-31T21:00")
        self.assertEqual(saved["copy"], "안녕하세요")
        self.assertEqual(json.loads(self.path.read_text(encoding="utf-8"))[0], saved)

    def test_copy_is_updated_only_when_sent(self):
        times = {"store_id": "s01", "start": "2026-12-23T18:00",
                 "end": "2026-12-23T21:00", "publish_at": "2026-12-23T18:00"}
        self.client.patch("/api/deals/d01", json={**times, "copy": "새 홍보글"})
        response = self.client.patch("/api/deals/d01", json=times)
        self.assertEqual(response.json()["copy"], "새 홍보글")

    def test_price_is_updated_only_when_sent_and_valid(self):
        times = {"store_id": "s01", "start": "2026-12-23T18:00",
                 "end": "2026-12-23T21:00", "publish_at": "2026-12-23T18:00"}
        self.client.patch("/api/deals/d01", json={**times, "price": 4000, "sale_price": 2000})
        for bad in ({"sale_price": 4000}, {"sale_price": 0}, {"price": 1000}):
            self.assertEqual(self.client.patch("/api/deals/d01", json={**times, **bad}).status_code, 400)
        deal = self.client.patch("/api/deals/d01", json=times).json()
        self.assertEqual((deal["price"], deal["sale_price"]), (4000, 2000))

    def test_invalid_update_does_not_change_data(self):
        before = self.path.read_text(encoding="utf-8")
        response = self.client.patch("/api/deals/d01", json={
            "store_id": "s01", "start": "2026-12-23T21:00",
            "end": "2026-12-23T18:00", "publish_at": "2026-12-23T21:00",
        })
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.path.read_text(encoding="utf-8"), before)

    def test_update_needs_own_login(self):
        before = self.path.read_text(encoding="utf-8")
        body = {"store_id": "s01", "start": "2026-12-15T18:00", "end": "2026-12-31T21:00",
                "publish_at": "2026-12-23T18:00"}
        for cookie, code in (("", 401), (owner.sign("s02"), 403)):
            response = self.client.patch("/api/deals/d01", json=body, headers={"Cookie": f"{owner.COOKIE}={cookie}"})
            self.assertEqual(response.status_code, code)
        self.assertEqual(self.path.read_text(encoding="utf-8"), before)

    def test_new_deal_uses_selected_day(self):
        response = self.client.post("/api/deals", json={
            "store_id": "s01", "item": "식빵", "price": 4000, "sale_price": 3000,
            "day": "2099-12-23", "hours": {"start": "17:00", "end": "20:00"},
            "publish_at": "17:00",
        })
        self.assertEqual(response.status_code, 200, response.text)
        self.assertEqual(response.json()["start"], "2099-12-23T17:00")

    def test_photo_is_saved_and_returned_to_customer_board(self):
        raw = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/aXYAAAAASUVORK5CYII=")
        image = "data:image/png;base64," + base64.b64encode(raw).decode()
        upload_dir = Path(self.temp.name) / "uploads"
        with patch.object(mcp_server, "UPLOAD_DIR", upload_dir):
            response = self.client.post("/api/deals", json={
                "store_id": "s01", "item": "식빵", "price": 4000, "sale_price": 3000,
                "day": "2099-12-23", "hours": {"start": "17:00", "end": "20:00"},
                "publish_at": "17:00", "photo": image,
            })
            self.assertEqual(response.status_code, 200, response.text)
            deal = response.json()
            board = self.client.get("/api/board?at=2099-12-23T18:00").json()
            shown = next(d for d in board["deals"] if d["id"] == deal["id"])
            self.assertEqual(shown["photo"], deal["photo"])
            self.assertEqual(self.client.get(shown["photo"]).content, raw)
            self.assertEqual(self.client.get("/uploads/" + "0" * 64 + ".png").status_code, 404)
            self.assertEqual(self.client.get("/uploads/deals.json").status_code, 422)

    def test_invalid_photo_is_not_saved(self):
        before = self.path.read_text(encoding="utf-8")
        response = self.client.post("/api/deals", json={
            "store_id": "s01", "item": "식빵", "price": 4000, "sale_price": 3000,
            "day": "2099-12-23", "hours": {"start": "17:00", "end": "20:00"},
            "publish_at": "17:00", "photo": "not-an-image",
        })
        self.assertEqual(response.status_code, 400)
        self.assertEqual(self.path.read_text(encoding="utf-8"), before)


if __name__ == "__main__":
    unittest.main()
