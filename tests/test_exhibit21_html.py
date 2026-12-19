import unittest
from hashlib import sha256
from research.exhibit21_html import parse,bind_rows
from research.exhibit21_preparation import prepare


class ExhibitHTMLTests(unittest.TestCase):
    def setUp(self):
        self.url="https://www.sec.gov/Archives/edgar/data/1/000000000125000001/ex21.htm"
        self.html=b"<table><tr><th>Name of subsidiary</th><th>Jurisdiction</th></tr><tr><td>Alpha &amp; Beta LLC</td><td>Delaware</td></tr></table>"
    def parse(self,html=None,**changes):
        html=self.html if html is None else html
        approval=dict(url=self.url,rights_reference="synthetic",document_sha256=sha256(html).hexdigest(),
                      table_index=1,local_analysis_permitted=True,derived_metadata_permitted=True,exhibit_scope_reviewed=True)
        approval.update(changes)
        return parse(html,url=self.url,rights_reference="synthetic",table_index=1,permission=approval)
    def test_parse_and_binding(self):
        out=self.parse()
        row=out["rows"][0]
        self.assertEqual(row["legal_name"],"Alpha & Beta LLC")
        self.assertIsNone(row["node_id"])
        self.assertIsNone(out["complete_group"])
        binding=dict(legal_name=row["legal_name"],jurisdiction=row["jurisdiction"],node_id="b",
                     identity_review_reference="identity",document_sha256=out["document_sha256"])
        rows=bind_rows(out,{row["locator"]:binding})
        self.assertEqual(rows[0]["node_id"],"b")
        prepared=prepare(issuer_node="a",issuer_cik="0000000001",url=self.url,
            public_at="2025-02-01T00:00:00Z",as_of_date="2024-12-31",rights_reference="synthetic",
            permission=dict(url=self.url,rights_reference="synthetic",local_analysis_permitted=True,
                derived_metadata_permitted=True,exhibit_scope_reviewed=True),rows=rows)
        self.assertEqual(prepared["candidates"][0]["scope"],"subsidiary_listing")
        self.assertIsNone(prepared["candidates"][0]["percent"])
        with self.assertRaisesRegex(ValueError,"identity_binding_mismatch"):
            bind_rows(out,{row["locator"]:dict(binding,legal_name="Different")})
    def test_reject_modified_permission_and_complex_markup(self):
        with self.assertRaisesRegex(ValueError,"exact_document_permission_required"):
            self.parse(document_sha256="wrong")
        for html in (self.html.replace(b"<td>Alpha",b"<td rowspan='2'>Alpha"),
                     self.html.replace(b"<td>Alpha",b"<td hidden>Alpha"),
                     self.html.replace(b"<td>Alpha",b"<td><script>x</script>Alpha"),
                     self.html.replace(b"</table>",b""),
                     self.html.replace(b"Jurisdiction",b"Unsupported heading")):
            with self.subTest(html=html):
                with self.assertRaises(ValueError):
                    self.parse(html)
