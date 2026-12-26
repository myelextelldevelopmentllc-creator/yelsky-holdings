"""Reviewed Census and BEA FT900 Exhibit 17a, US crude oil imports.

The three arrays follow the printed periods on each page. Barrels and
dollars are in thousands. A literal (-) is not a numeric observation.
"""

from datetime import date
from hashlib import sha256
import json
from pathlib import Path


_BOOK = Path(__file__).with_name("crude_trade.json")
_DIGEST = "d84fceee90055bcceb7e6a23705aa5c574026119e1f1c31e0ee9b54b2491b177"


def published_crude_trade(as_of: str) -> list[dict]:
    """Return full editions public before the start of the given calendar day."""
    if not isinstance(as_of, str) or date.fromisoformat(as_of).isoformat() != as_of:
        raise ValueError("Expected YYYY-MM-DD")
    raw = _BOOK.read_bytes()
    if sha256(raw).hexdigest() != _DIGEST:
        raise ValueError("Crude trade observations or sources differ from reviewed Exhibit 17a")
    # Earlier observation months in a new issue remain unavailable until
    # its release. Filter the document as a whole, including its URL.
    return [issue for issue in json.loads(raw) if issue["published"][:10] < as_of]
