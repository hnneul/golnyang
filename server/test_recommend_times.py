"""추천 공개 시각의 영업시간·브레이크 경계 확인."""
import unittest
from datetime import date, datetime

from server.recommend_times import publication_slots


class PublicationSlotsTest(unittest.TestCase):
    def test_break_and_boundaries(self):
        hours = {"open": "11:00", "close": "18:00",
                 "break": {"start": "15:00", "end": "16:30"}}
        slots = publication_slots(hours, date(2026, 12, 23), datetime(2026, 12, 23, 12, 10))
        self.assertEqual(slots[0], "12:30")
        self.assertIn("14:30", slots)
        self.assertNotIn("15:00", slots)
        self.assertNotIn("16:00", slots)
        self.assertIn("16:30", slots)
        self.assertNotIn("18:00", slots)

    def test_no_break_and_future_day(self):
        hours = {"open": "09:30", "close": "11:00", "break": None}
        self.assertEqual(publication_slots(hours, date(2026, 12, 24), datetime(2026, 12, 23, 20)),
                         ["09:30", "10:00", "10:30"])


if __name__ == "__main__":
    unittest.main()