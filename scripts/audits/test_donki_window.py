"""Offline NASA DONKI response and publication controls, no live requests."""
from datetime import date
from unittest import TestCase, mock

from scripts import source_refresh as feed


LEFT = {"activityID": "2024-02-24T00:00:00-CME-001", "startTime": "2024-02-24T00:00Z"}
RIGHT = {"activityID": "2024-03-01T23:59:59-CME-002", "startTime": "2024-03-01T23:59:59Z"}


class DonkiWindow(TestCase):
    def read(self, events):
        with mock.patch.object(feed, "TODAY", date(2024, 3, 2)), \
                mock.patch.object(feed, "fetch", return_value=events) as fetch:
            series = feed.public("DONKI", "test")
            fetch.assert_called_once_with("https://api.nasa.gov/DONKI/CME", {
                "api_key": "test", "startDate": "2024-02-24", "endDate": "2024-03-01"})
            return series

    def test_distinct_ids_inclusive_edges_and_real_empty(self):
        other = dict(LEFT, activityID="2024-02-24T00:00:00-CME-002", note="private")
        self.assertEqual(self.read([RIGHT, other, LEFT]), {"cme": [("2024-03-01", 3)]})
        self.assertEqual(self.read([]), {"cme": [("2024-03-01", 0)]})

    def test_reject_ambiguous_event_set(self):
        for bad in (LEFT, dict(LEFT, note="revision"), None, 1, {}, {"activityID": RIGHT["activityID"]},
                    dict(RIGHT, activityID=3), dict(RIGHT, activityID=RIGHT["activityID"].replace("CME", "FLR")),
                    dict(RIGHT, activityID="2024-03-01T23:59:59-CME-002junk"),
                    dict(RIGHT, activityID="2024-03-01T23:59:58-CME-002"),
                    dict(RIGHT, startTime="2024-03-01T23:59:59"), dict(RIGHT, startTime=True),
                    dict(RIGHT, startTime="2024-03-01T23:59:59+01:00"),
                    dict(RIGHT, startTime="2024-03-01T23:59:59.123Z")):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                self.read([LEFT, bad])
        for bad in (None, {}, "[]", {"error": "No access"}):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                self.read(bad)

    def test_invalid_or_out_of_window_instants(self):
        for stamp in ("2024-02-23T23:59:59", "2024-03-02T00:00:00", "2024-02-30T10:00:00",
                      "2024-02-29T24:00:00", "2024-02-29T20:60:00"):
            with self.subTest(stamp=stamp), self.assertRaises(ValueError):
                self.read([RIGHT, {"activityID": stamp+"-CME-001", "startTime": stamp+"Z"}])

    def test_duplicate_wire_fields_are_not_silently_replaced(self):
        with mock.patch.object(feed, "build_opener") as opener:
            response = opener.return_value.open.return_value.__enter__.return_value
            response.status = 200
            response.read.return_value = b'[{"activityID":"a","activityID":"b"}]'
            with self.assertRaises(ValueError):
                feed.fetch("https://api.nasa.gov/DONKI/CME")
