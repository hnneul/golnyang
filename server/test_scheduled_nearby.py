"""추천용 주변 할인에서 예약과 자기 가게 제외를 확인한다."""
import json
import os
import unittest
from unittest.mock import Mock, patch

os.environ["DATABASE_URL"] = ""  # .env에 배포 DB가 있어도 파일을 쓰게
from server import mcp_server


class ScheduledNearbyTest(unittest.TestCase):
    def test_scheduled_and_origin(self):
        deals = [
            {"id": "d90", "store_id": "s01", "item": "빵", "price": 3000,
             "sale_price": 1500, "start": "2026-12-23T18:00",
             "end": "2026-12-23T21:00", "publish_at": "2026-12-23T17:00"},
            {"id": "d91", "store_id": "s09", "item": "저녁", "price": 10000,
             "sale_price": 8000, "start": "2026-12-23T18:00",
             "end": "2026-12-23T21:00", "publish_at": "2026-12-23T17:00"},
            {"id": "d92", "store_id": "s02", "item": "과일", "price": 5000,
             "sale_price": 4000, "start": "2026-12-22T10:00",
             "end": "2026-12-22T20:00"},
        ]
        file = Mock()
        file.exists.return_value = True
        file.read_text.return_value = json.dumps(deals)
        with patch.object(mcp_server, "DEALS_FILE", file):
            preview = mcp_server.find_nearby_deals(
                origin_store="s01", at="2026-12-23T15:00",
                radius_m=5000, include_scheduled=True)
            self.assertEqual([d["id"] for d in preview["deals"]], ["d91"])
            visible = mcp_server.find_nearby_deals(
                origin_store="s01", at="2026-12-23T15:00", radius_m=5000)
            self.assertEqual(visible["deals"], [])


if __name__ == "__main__":
    unittest.main()
