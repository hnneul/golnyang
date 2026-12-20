"""추천 공개 시각의 영업시간·브레이크 경계 확인."""
import unittest
from datetime import date, datetime

from server.recommend_times import publication_slots, recommendation_window


class PublicationSlotsTest(unittest.TestCase):
    def test_overlapping_recommendations(self):
        hours = {"close": "22:00", "break": None}
        self.assertEqual(recommendation_window("17:00", ["18:00"], hours), ("17:00", "20:00"))
        self.assertEqual(recommendation_window("18:00", ["17:00", "19:00"], hours), ("18:00", "21:00"))
        self.assertEqual(recommendation_window("17:00", ["15:30"], hours), ("17:00", "19:00"))
        self.assertEqual(recommendation_window("17:00", ["20:00"], hours), ("17:00", "19:00"))

    def test_window_respects_break_and_closing(self):
        hours = {"close": "20:30", "break": {"start": "18:30", "end": "19:00"}}
        self.assertEqual(recommendation_window("17:00", ["19:00"], hours), ("17:00", "18:30"))
        self.assertEqual(recommendation_window("19:00", [], hours), ("19:00", "20:30"))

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
