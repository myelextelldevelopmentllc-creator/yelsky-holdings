"""Synthetic timing checks, not an exchange calendar or realized backtest."""
from copy import deepcopy
import unittest

from research.quant_signal_schedule import validate_schedule, replay_schedule


def fixture():
    calendar = {"calendar_id": "synthetic-utc", "evidence": "synthetic schedule",
                "complete_reviewed": True, "start": "2020-06-05", "end": "2020-06-09",
                "public_at": "2020-06-01T00:00:00Z", "known_at": "2020-06-01T01:00:00Z",
                "reviewed_at": "2020-06-01T02:00:00Z", "days": []}
    for day in range(5, 10):
        date = f"2020-06-{day:02d}"
        closed = day in (6, 7)
        calendar["days"].append({"date": date, "status": "closed" if closed else "open",
                                 "open": None if closed else date + "T13:30:00Z",
                                 "close": None if closed else date + "T20:00:00Z",
                                 "evidence": "synthetic:" + date})
    strategy = {"config_id": "a" * 64, "evidence": "synthetic fixed strategy",
                "known_at": "2020-06-01T00:00:00Z", "reviewed_at": "2020-06-01T01:00:00Z"}
    signals = [{"decision_id": "b" * 64, "strategy_config_id": strategy["config_id"],
                "as_of": "2020-06-05", "decision_at": "2020-06-05T20:00:00Z",
                "as_of_public": "2020-06-05T19:59:00Z", "as_of_known": "2020-06-05T20:00:00Z",
                "execution_at": "2020-06-08T13:30:00Z"}]
    return calendar, strategy, signals


class SignalScheduleTests(unittest.TestCase):
    def test_weekend_next_open_and_replay(self):
        args = fixture()
        run = validate_schedule(*args)
        self.assertEqual(run["schedule"][0]["session_date"], "2020-06-08")
        self.assertEqual(replay_schedule(run), run)
        args[0]["days"].reverse()
        self.assertEqual(validate_schedule(*args), run)

    def test_missing_calendar_day_and_duplicate_rejected(self):
        for mode in ("missing", "duplicate"):
            calendar, strategy, signals = fixture()
            if mode == "missing":
                calendar["days"].pop(1)
            else:
                calendar["days"].append(calendar["days"][1])
            with self.subTest(mode=mode), self.assertRaises(ValueError):
                validate_schedule(calendar, strategy, signals)

    def test_future_knowledge_and_late_strategy_review_rejected(self):
        for mode in ("public", "known", "strategy", "calendar"):
            calendar, strategy, signals = fixture()
            if mode in ("public", "known"):
                signals[0]["as_of_" + mode] = "2020-06-05T20:01:00Z"
            elif mode == "strategy":
                strategy["reviewed_at"] = "2020-06-06T00:00:00Z"
            else:
                calendar["reviewed_at"] = "2020-06-06T00:00:00Z"
            with self.subTest(mode=mode), self.assertRaises(ValueError):
                validate_schedule(calendar, strategy, signals)

    def test_same_close_and_skipped_open_not_execution(self):
        for stamp in ("2020-06-05T20:00:00Z", "2020-06-08T20:00:00Z",
                      "2020-06-09T13:30:00Z"):
            calendar, strategy, signals = fixture()
            signals[0]["execution_at"] = stamp
            with self.subTest(stamp=stamp), self.assertRaises(ValueError):
                validate_schedule(calendar, strategy, signals)

    def test_intraday_and_wrong_config_rejected(self):
        calendar, strategy, signals = fixture()
        signals[0]["decision_at"] = "2020-06-05T19:59:59Z"
        signals[0]["as_of_known"] = signals[0]["decision_at"]
        with self.assertRaises(ValueError):
            validate_schedule(calendar, strategy, signals)
        calendar, strategy, signals = fixture()
        signals[0]["strategy_config_id"] = "c" * 64
        with self.assertRaises(ValueError):
            validate_schedule(calendar, strategy, signals)

    def test_second_signal_after_execution_and_overlap(self):
        calendar, strategy, signals = fixture()
        second = deepcopy(signals[0])
        second.update(decision_id="c" * 64, as_of="2020-06-08",
                      decision_at="2020-06-08T20:00:00Z",
                      as_of_public="2020-06-08T20:00:00Z",
                      as_of_known="2020-06-08T20:00:00Z",
                      execution_at="2020-06-09T13:30:00Z")
        signals.append(second)
        self.assertEqual(len(validate_schedule(calendar, strategy, signals)["schedule"]), 2)
        second.update(as_of="2020-06-07", decision_at="2020-06-07T20:00:00Z",
                      as_of_public="2020-06-07T20:00:00Z",
                      as_of_known="2020-06-07T20:00:00Z",
                      execution_at="2020-06-08T13:30:00Z")
        with self.assertRaises(ValueError):
            validate_schedule(calendar, strategy, signals)

    def test_no_next_session_and_invalid_session_fail_closed(self):
        calendar, strategy, signals = fixture()
        calendar["end"] = "2020-06-07"
        calendar["days"] = calendar["days"][:3]
        with self.assertRaises(ValueError):
            validate_schedule(calendar, strategy, signals)
        calendar, strategy, signals = fixture()
        calendar["days"][0]["close"] = "2020-06-06T01:00:00Z"
        with self.assertRaises(ValueError):
            validate_schedule(calendar, strategy, signals)

    def test_tampered_schedule_rejected(self):
        run = validate_schedule(*fixture())
        run["schedule"][0]["execution_at"] = "2020-06-09T13:30:00Z"
        with self.assertRaises(ValueError):
            replay_schedule(run)


if __name__ == "__main__":
    unittest.main()
