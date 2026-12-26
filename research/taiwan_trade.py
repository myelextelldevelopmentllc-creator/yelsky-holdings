"""Taiwan Ministry of Finance monthly product grids and aggregate briefs.

Each edition includes the OGDL-Taiwan-1.0 attribution, license and source.
March product values are USD thousands. Briefs use USD millions and
integer tenths of a percent for published shares. Preserve the original
full-width dash for a printed zero or unavailable observation.
"""

from datetime import date
from hashlib import sha256
import json
from pathlib import Path


_BOOK = Path(__file__).with_name("taiwan_trade.json")
_DIGEST = "ce39b36d745893b233c71d579e10bff77ff3ec31414b5677c94b14178acd7589"


def published_taiwan_trade(as_of: str) -> list[dict]:
    """Package complete verified reports dated before the report calendar day."""
    if not isinstance(as_of, str) or date.fromisoformat(as_of).isoformat() != as_of:
        raise ValueError("Expected YYYY-MM-DD")
    data = _BOOK.read_bytes()
    if sha256(data).hexdigest() != _DIGEST:
        raise ValueError("Taiwan trade source, attribution or reported values changed")
    return [r for r in json.loads(data) if r["published"][:10] < as_of]
