import unittest

from research.openfigi import (
    OpenFigiResponseError, parse_discovery, parse_mapping, valid_figi,
)

FIGI = "BBG000BLNNH6"


def row(**changes):
    return {"figi": FIGI, "compositeFIGI": FIGI, "shareClassFIGI": None,
            "ticker": "IBM", **changes}


class OpenFigiValidationTests(unittest.TestCase):
    def test_checksum_and_format(self):
        self.assertTrue(valid_figi(FIGI))
        for bad in ("BBG000BLNNH7", FIGI.lower(), "", None, "AAG000BLNNH6"):
            with self.subTest(bad=bad):
                self.assertFalse(valid_figi(bad))

    def test_order_and_ambiguity(self):
        results = parse_mapping([{"data": [row()]}, {"warning": "No identifier found."},
                                 {"error": "example"}, {"data": [row(), row(ticker="ALT")]}], 4)
        self.assertEqual([x.position for x in results], [0, 1, 2, 3])
        self.assertEqual([x.status for x in results], [
            "single_candidate", "no_match", "provider_error", "review_required"])
        self.assertEqual(results[0].candidates[0].composite_figi, FIGI)
        self.assertIsNone(results[0].candidates[0].share_class_figi)
        self.assertEqual(len(results[3].candidates), 2)

    def test_warning_not_automatically_no_match(self):
        self.assertEqual(parse_mapping([{"warning": "unexpected warning"}], 1)[0].status, "provider_warning")

    def test_malformed_mapping(self):
        for response, count in [
            ([], 1), ([{"data": []}], 1), ([{"data": [row(figi="invalid")]}], 1),
            ([{"data": [row(shareClassFIGI="invalid")]}], 1),
            ([{"data": [row(ticker=42)]}], 1), ([{"data": [row()], "error": "bad"}], 1),
            ([{"warning": ""}], 1), ([], 0), ([], 21),
        ]:
            with self.subTest(response=response, count=count):
                with self.assertRaises(OpenFigiResponseError):
                    parse_mapping(response, count)

    def test_discovery_pages(self):
        page = parse_discovery({"data": [row()], "next": "opaque", "total": 2})
        self.assertEqual(page.next_cursor, "opaque")
        self.assertEqual(page.total, 2)
        self.assertEqual(parse_discovery({"data": [], "total": 0}).candidates, ())

    def test_invalid_discovery(self):
        for response in [
            {"data": [row()], "next": "same"}, {"data": [row()], "total": 0},
            {"data": [row()] * 101}, {"error": "bad"}, {"data": [], "total": True},
        ]:
            with self.subTest(response=response):
                with self.assertRaises(OpenFigiResponseError):
                    parse_discovery(response, previous_cursor="same")


if __name__ == "__main__":
    unittest.main()
