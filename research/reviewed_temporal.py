"""Exact, nullable UTC keys for reviewed historical evidence queries."""
from datetime import datetime, timezone
import re

# fromisoformat alone truncates fractions after six digits and can carry
# invalid offset minutes into hours. Neither is safe at a knowledge boundary.
_INSTANT = re.compile(
    r"[0-9]{4}-[0-9]{2}-[0-9]{2}[T ][0-9]{2}:[0-9]{2}"
    r"(?::[0-9]{2}(?:[.,][0-9]{1,6})?)?"
    r"(?:Z|[+-](?:[01][0-9]|2[0-3])(?::?[0-5][0-9])?)"
)


def reviewed_instant(value, *, invalid, naive):
    """Require an explicit zone and reject dates beyond the supported precision."""
    try:
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        if parsed.utcoffset() is not None:
            if not _INSTANT.fullmatch(value):
                raise ValueError(invalid)
            return parsed.astimezone(timezone.utc)
    except (AttributeError, TypeError, ValueError, OverflowError) as exc:
        raise ValueError(invalid) from exc
    raise ValueError(naive)


def utc_key(value):
    """Normalize aware instants to fixed-width UTC; invalid values fail closed."""
    try:
        return reviewed_instant(value, invalid="invalid_timestamp", naive="timezone_required").isoformat(
            timespec="microseconds")
    except ValueError:
        return None


def register_utc_key(db):
    """Register a namespaced, deterministic SQL function on the current connection."""
    db.create_function("yelsky_review_utc", 1, utc_key, deterministic=True)
