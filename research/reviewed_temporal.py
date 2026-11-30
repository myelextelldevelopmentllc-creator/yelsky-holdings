"""Exact, nullable UTC keys for reviewed historical evidence queries."""
from datetime import datetime, timezone


def utc_key(value):
    """Normalize aware instants to fixed-width UTC; invalid values fail closed."""
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if parsed.utcoffset() is None:
            return None
        return parsed.astimezone(timezone.utc).isoformat(timespec="microseconds")
    except (AttributeError, TypeError, ValueError, OverflowError):
        return None


def register_utc_key(db):
    """Register a namespaced, deterministic SQL function on the current connection."""
    db.create_function("yelsky_review_utc", 1, utc_key, deterministic=True)
