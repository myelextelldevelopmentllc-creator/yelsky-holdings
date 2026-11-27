import pytest

from research.openfigi import (
    OpenFigiResponseError, parse_discovery, parse_mapping, valid_figi,
)

FIGI = "BBG000BLNNH6"


def row(**changes):
    return {"figi": FIGI, "compositeFIGI": FIGI, "shareClassFIGI": None,
            "ticker": "IBM", **changes}


def test_checksum_and_format():
    assert valid_figi(FIGI)
    for bad in ("BBG000BLNNH7", FIGI.lower(), "", None, "AAG000BLNNH6"):
        assert not valid_figi(bad)


def test_order_and_ambiguity():
    results = parse_mapping([{"data": [row()]}, {"warning": "No identifier found."},
                             {"error": "example"}, {"data": [row(), row(ticker="ALT")]}], 4)
    assert [x.position for x in results] == [0, 1, 2, 3]
    assert [x.status for x in results] == [
        "single_candidate", "no_match", "provider_error", "review_required"]
    assert results[0].candidates[0].composite_figi == FIGI
    assert results[0].candidates[0].share_class_figi is None
    assert len(results[3].candidates) == 2


def test_warning_not_automatically_no_match():
    assert parse_mapping([{"warning": "unexpected warning"}], 1)[0].status == "provider_warning"


@pytest.mark.parametrize("response,count", [
    ([], 1), ([{"data": []}], 1), ([{"data": [row(figi="invalid")]}], 1),
    ([{"data": [row(shareClassFIGI="invalid")]}], 1),
    ([{"data": [row(ticker=42)]}], 1), ([{"data": [row()], "error": "bad"}], 1),
    ([{"warning": ""}], 1), ([], 0), ([], 21),
])
def test_malformed_mapping(response, count):
    with pytest.raises(OpenFigiResponseError):
        parse_mapping(response, count)


def test_discovery_pages():
    page = parse_discovery({"data": [row()], "next": "opaque", "total": 2})
    assert page.next_cursor == "opaque"
    assert page.total == 2
    assert parse_discovery({"data": [], "total": 0}).candidates == ()


@pytest.mark.parametrize("response", [
    {"data": [row()], "next": "same"}, {"data": [row()], "total": 0},
    {"data": [row()] * 101}, {"error": "bad"}, {"data": [], "total": True},
])
def test_invalid_discovery(response):
    with pytest.raises(OpenFigiResponseError):
        parse_discovery(response, previous_cursor="same")
