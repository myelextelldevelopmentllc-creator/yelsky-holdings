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
                     identity_review_reference="identity",document_sha256=out["document_sha256"],
                     source_url=self.url,rights_reference="synthetic",table_index=1,locator=row["locator"])
        rows=bind_rows(out,{row["locator"]:binding})
        self.assertEqual(rows[0]["node_id"],"b")
        prepared=prepare(issuer_node="a",issuer_cik="0000000001",url=self.url,
            public_at="2025-02-01T00:00:00Z",as_of_date="2024-12-31",rights_reference="synthetic",
            permission=dict(url=self.url,rights_reference="synthetic",local_analysis_permitted=True,
                derived_metadata_permitted=True,exhibit_scope_reviewed=True,
                document_sha256=out["document_sha256"],table_index=1),rows=rows,document_bytes=self.html)
        self.assertEqual(prepared["candidates"][0]["scope"],"subsidiary_listing")
        self.assertIsNone(prepared["candidates"][0]["percent"])
        self.assertEqual(prepared["candidates"][0]["document_sha256"],out["document_sha256"])
        self.assertEqual(prepared["candidates"][0]["row_bindings"][0]["binding"]["legal_name"],row["legal_name"])
        with self.assertRaisesRegex(ValueError,"identity_binding_mismatch"):
            bind_rows(out,{row["locator"]:dict(binding,legal_name="Different")})
        for changes in (dict(source_url=self.url.replace("ex21.htm","other.htm")),dict(table_index=2),dict(locator="table 1, row 9")):
            with self.assertRaisesRegex(ValueError,"identity_binding_mismatch"):
                bind_rows(out,{row["locator"]:dict(binding,**changes)})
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

    def test_ancestor_and_structure_negative_controls(self):
        for html in (b"<div hidden>"+self.html+b"</div>",
                     b"<div style='display:none'>"+self.html+b"</div>",
                     b"<template>"+self.html+b"</template>",
                     b"<details>"+self.html+b"</details>",
                     self.html.replace(b"<tr><td>Alpha",b"<tr><tbody><td>Alpha").replace(b"Delaware</td></tr>",b"Delaware</td></tbody></tr>"),
                     self.html.replace(b"<td>Alpha",b"<td style='display:none' style='color:red'>Alpha"),
                     self.html.replace(b"<td>Alpha",b"<td><b>Alpha").replace(b"LLC</td>",b"LLC</i></td>")):
            with self.subTest(html=html):
                with self.assertRaises(ValueError):
                    self.parse(html)
        self.assertEqual(len(self.parse(b"<html><body><div>"+self.html+b"</div></body></html>")["rows"]),1)

    def test_exact_permission_and_candidate_lineage(self):
        from copy import deepcopy
        def bound(html):
            out=self.parse(html)
            row=out["rows"][0]
            binding=dict(legal_name=row["legal_name"],jurisdiction=row["jurisdiction"],node_id="b",
                         identity_review_reference="identity",document_sha256=out["document_sha256"],
                         source_url=self.url,rights_reference="synthetic",table_index=1,locator=row["locator"])
            permission=dict(url=self.url,rights_reference="synthetic",local_analysis_permitted=True,
                            derived_metadata_permitted=True,exhibit_scope_reviewed=True,
                            document_sha256=out["document_sha256"],table_index=1)
            return bind_rows(out,{row["locator"]:binding}),permission
        rows,permission=bound(self.html)
        newer,new_permission=bound(self.html+b"<!-- changed source bytes -->")
        def run(rows,permission,url=None,html=None):
            return prepare(issuer_node="a",issuer_cik="0000000001",url=url or self.url,
                public_at="2025-02-01T00:00:00Z",as_of_date="2024-12-31",
                rights_reference="synthetic",permission=permission,rows=rows,
                document_bytes=self.html if html is None else html)
        first=run(rows,permission)["candidates"][0]
        second=run(newer,new_permission,html=self.html+b"<!-- changed source bytes -->")["candidates"][0]
        self.assertNotEqual(first["candidate_id"],second["candidate_id"])
        first_binding=first["row_bindings"][0]["binding"]
        self.assertIsNot(first_binding,rows[0]["exact_binding"])
        with self.assertRaisesRegex(ValueError,"exact_row_provenance_mismatch"):
            run(rows,new_permission,html=self.html+b"<!-- changed source bytes -->")
        other_url=self.url.replace("ex21.htm","other.htm")
        with self.assertRaisesRegex(ValueError,"exact_row_provenance_mismatch"):
            run(rows,dict(permission,url=other_url),other_url)
        with self.assertRaisesRegex(ValueError,"exact_row_provenance_mismatch"):
            run(rows+newer,permission)
        changed=deepcopy(rows)
        changed[0]["node_id"]="c"
        with self.assertRaisesRegex(ValueError,"exact_row_provenance_mismatch"):
            run(changed,permission)
        weaker={k:v for k,v in permission.items() if k not in ("document_sha256","table_index")}
        with self.assertRaisesRegex(ValueError,"manual_mode_cannot_claim_document_bytes"):
            run(rows,weaker)


    def test_exact_bytes_reparsed_and_complete_rows_required(self):
        from copy import deepcopy
        from research.exhibit21_html import row_fingerprint
        html=self.html.replace(b"</table>",b"<tr><td>Other LLC</td><td>Texas</td></tr></table>")
        out=self.parse(html)
        rows=bind_rows(out,{})
        permission=dict(url=self.url,rights_reference="synthetic",local_analysis_permitted=True,
                        derived_metadata_permitted=True,exhibit_scope_reviewed=True,
                        document_sha256=out["document_sha256"],table_index=1)
        def run(rows,document_bytes=html,permission=permission):
            return prepare(issuer_node="a",issuer_cik="0000000001",url=self.url,
                public_at="2025-02-01T00:00:00Z",as_of_date="2024-12-31",
                rights_reference="synthetic",permission=permission,rows=rows,
                document_bytes=document_bytes)
        self.assertEqual(len(run(rows)["pending"]),2)
        self.assertEqual(run(rows),run(list(reversed(rows))))
        with self.assertRaisesRegex(ValueError,"incomplete_approved_table_rows"):
            run(rows[:1])
        with self.assertRaisesRegex(ValueError,"invalid_html_size"):
            run(rows,None)
        with self.assertRaisesRegex(ValueError,"exact_document_permission_required"):
            run(rows,html+b"<!-- different bytes -->")
        for field,value in (("legal_name","Invented LLC"),("jurisdiction","Invented"),
                            ("locator","table 1, row 99")):
            changed=deepcopy(rows)
            binding=changed[0]["exact_binding"]
            binding[field]=value
            if field in changed[0]:
                changed[0][field]=value
            changed[0]["binding_sha256"]=row_fingerprint(binding)
            with self.subTest(field=field):
                with self.assertRaisesRegex(ValueError,"row_not_in_approved_document"):
                    run(changed)
        with self.assertRaisesRegex(ValueError,"duplicate_or_invalid_locator"):
            run([rows[0],rows[0]])


    def test_raw_url_not_normalized_before_source_review(self):
        for url in (self.url.replace("sec.gov","sec.\ngov"),
                    self.url.replace("sec.gov","sec.\tgov"),
                    "\x00"+self.url," "+self.url,self.url+"\x7f",
                    self.url.replace("www.sec.gov","example.invalid")):
            approval=dict(url=url,rights_reference="synthetic",document_sha256=sha256(self.html).hexdigest(),
                          table_index=1,local_analysis_permitted=True,
                          derived_metadata_permitted=True,exhibit_scope_reviewed=True)
            with self.subTest(url=url),self.assertRaisesRegex(ValueError,"invalid_sec_archive_url"):
                parse(self.html,url=url,rights_reference="synthetic",table_index=1,permission=approval)
        self.assertEqual(len(self.parse()["rows"]),1)

    def test_presentation_dependent_markup_abstains(self):
        for html in (
                b"<div style='font-size:0'>"+self.html+b"</div>",
                self.html.replace(b"<td>Alpha",b"<td style='font-size:0px'>Alpha"),
                self.html.replace(b"<td>Alpha",b"<td style='clip-path:inset(100%)'>Alpha"),
                self.html.replace(b"<td>Alpha",b"<td class='hidden-text'>Alpha"),
                self.html.replace(b"<td>Alpha",b"<td width='0'>Alpha"),
                self.html.replace(b"Alpha &amp; Beta LLC",b"<font size='0'>Alpha &amp; Beta LLC</font>"),
                self.html.replace(b"<td>Alpha",b"<td style='color:black'>Alpha")):
            with self.subTest(html=html),self.assertRaisesRegex(ValueError,"ambiguous_table_ancestor|unsupported_table_markup"):
                self.parse(html)
        # Semantic inline markup remains supported; no visual equivalence claim.
        plain=self.html.replace(b"Alpha &amp; Beta LLC",b"<b>Alpha &amp; Beta LLC</b>")
        self.assertEqual(self.parse(plain)["rows"][0]["legal_name"],"Alpha & Beta LLC")

    def test_document_wide_presentation_requires_manual_review(self):
        for html in (b"<style>td {font-size:0}</style>"+self.html,
                     self.html+b"<style>td {font-size:0}</style>",
                     b"<link rel='alternate StyleSheet' href='fixture.css'>"+self.html,
                     b"<link rel='stylesheet' rel='alternate'>"+self.html,
                     self.html+b"<script>/* synthetic */</script>",
                     self.html+b"<div onclick='fixture()'></div>",
                     b"<?xml-stylesheet href='fixture.css'?>"+self.html):
            with self.subTest(html=html),self.assertRaisesRegex(ValueError,"document_visibility_requires_manual_review"):
                self.parse(html)
        # Inline styles on an unrelated sibling do not define a stylesheet.
        self.assertEqual(len(self.parse(b"<div style='color:red'>note</div>"+self.html)["rows"]),1)

    def test_exact_preparation_cannot_bypass_visibility_abstention(self):
        html=b"<div style='font-size:0'>"+self.html+b"</div>"
        permission=dict(url=self.url,rights_reference="synthetic",local_analysis_permitted=True,
                        derived_metadata_permitted=True,exhibit_scope_reviewed=True,
                        document_sha256=sha256(html).hexdigest(),table_index=1)
        with self.assertRaisesRegex(ValueError,"ambiguous_table_ancestor"):
            prepare(issuer_node="a",issuer_cik="0000000001",url=self.url,
                    public_at="2025-02-01T00:00:00Z",as_of_date="2024-12-31",
                    rights_reference="synthetic",permission=permission,rows=[],document_bytes=html)
        # Previously permitted, manually structured route remains explicitly pending.
        manual={k:v for k,v in permission.items() if k not in ("document_sha256","table_index")}
        result=prepare(issuer_node="a",issuer_cik="0000000001",url=self.url,
            public_at="2025-02-01T00:00:00Z",as_of_date="2024-12-31",rights_reference="synthetic",
            permission=manual,rows=[dict(locator="manual review",node_id="b",identity_review_reference="fixture",jurisdiction="Delaware")])
        self.assertEqual(result["provenance_mode"],"manual_structured_unverified_bytes")
        self.assertEqual(result["candidates"][0]["review_status"],"pending")
        self.assertIsNone(result["complete_group"])
