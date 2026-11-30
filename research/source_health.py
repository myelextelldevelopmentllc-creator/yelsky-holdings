"""Provider-independent source health contract; no ingestion or network."""
from datetime import datetime, timedelta


def classify_source_health(*, now: datetime, last_success: datetime | None,
                           last_attempt: datetime | None, last_attempt_failed: bool | None,
                           expected_cadence: timedelta) -> dict:
    for value in (now, last_success, last_attempt):
        if value is not None and (not isinstance(value, datetime) or value.utcoffset() is None):
            raise ValueError("Timezone-aware timestamps required")
    if not isinstance(now, datetime) or not isinstance(expected_cadence, timedelta) or expected_cadence <= timedelta(0):
        raise ValueError("Now and positive expected cadence required")
    if last_attempt_failed is not None and type(last_attempt_failed) is not bool:
        raise ValueError("Invalid outcome")
    if last_attempt is None and (last_success is not None or last_attempt_failed is not None):
        raise ValueError("Attempt timestamp required")
    if any(value is not None and value > now for value in (last_success, last_attempt)):
        raise ValueError("Future timestamp")
    if last_success is not None and last_success > last_attempt:
        raise ValueError("Success after latest attempt")
    if last_attempt_failed is False and last_success != last_attempt:
        raise ValueError("Successful attempt must equal last success")
    if last_attempt_failed is True and last_success == last_attempt:
        raise ValueError("Failed attempt cannot be a success")
    age = None if last_success is None else (now - last_success).total_seconds()
    return {"last_success": last_success.isoformat() if last_success else None,
            "last_attempt": last_attempt.isoformat() if last_attempt else None,
            "expected_cadence_seconds": expected_cadence.total_seconds(),
            "age_seconds": age,
            "freshness": "unknown" if age is None else (
                "stale" if age > expected_cadence.total_seconds() else "fresh"),
            "request_state": {True: "failed", False: "succeeded", None: "unknown"}[last_attempt_failed]}
