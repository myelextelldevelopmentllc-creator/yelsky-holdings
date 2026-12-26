"""Build the reviewed US services tables into eligible issuer reports only."""

from datetime import date
from hashlib import sha256
import json
from pathlib import Path


# These are the original transcribed cells and their release metadata.
# Browser receipts separately check each edition after JSON reserialization.
_BOOK = Path(__file__).with_name("service_releases.json")
_DIGEST = "338d5b98e308e4346eb837c73d9718d2721f1beded968d6df63b4bbffacf20e3"


def published_service_releases(as_of: str) -> list[dict]:
    """Exclude the entire publication day when the build only supplies a day."""
    if not isinstance(as_of, str) or date.fromisoformat(as_of).isoformat() != as_of:
        raise ValueError("Expected YYYY-MM-DD")
    raw = _BOOK.read_bytes()
    if sha256(raw).hexdigest() != _DIGEST:
        raise ValueError("US service trade observations or sources differ from the reviewed editions")
    # No filtering of observation periods alone. Later editions can revise
    # earlier years, and even their source links would reveal a later release.
    return [issue for issue in json.loads(raw) if issue["published"][:10] < as_of]
