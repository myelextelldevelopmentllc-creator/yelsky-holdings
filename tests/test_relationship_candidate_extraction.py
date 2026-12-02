import unittest
from copy import deepcopy

from research.relationship_candidate_extraction import extract,prediction


class CandidateTests(unittest.TestCase):
    def setUp(self):
        self.meta=dict(passage_id="synthetic-1",issuer="a",
            url="https://www.sec.gov/Archives/edgar/data/1/000000000125000001/synthetic.htm",
            locator="Synthetic Item 1 paragraph 1",public_at="2025-01-02T00:00:00Z")
        self.permission=dict(url=self.meta["url"],locator=self.meta["locator"],rights_reference="synthetic-only",
            local_analysis_permitted=True,derived_metadata_permitted=True,complete_context_reviewed=True)
        self.aliases=[dict(alias="Synthetic Alpha Inc.",node_id="a",review_reference="synthetic"),
                      dict(alias="Synthetic Beta Corp.",node_id="b",review_reference="synthetic"),
                      dict(alias="Synthetic Gamma LLC",node_id="c",review_reference="synthetic")]

    def run_sentence(self,sentence,**overrides):
        args=dict(metadata=self.meta,permission=self.permission,aliases=self.aliases)
        args.update(overrides)
        return extract(sentence,**args)

    def test_supplier_customer_direction(self):
        for sentence,expected in (
            ("Synthetic Alpha Inc. is a supplier to Synthetic Beta Corp.",["a","b","supplies"]),
            ("Synthetic Alpha Inc. is a customer of Synthetic Beta Corp.",["b","a","supplies"]),
            ("Synthetic Beta Corp. supplies Synthetic Alpha Inc.",["b","a","supplies"]),
            ("Synthetic Alpha Inc. manufactures products for Synthetic Beta Corp.",["a","b","manufactures_for"]),
        ):
            with self.subTest(sentence=sentence):
                result=self.run_sentence(sentence)
                self.assertEqual(prediction(result),[expected])
                candidate=result["candidates"][0]
                self.assertIsNone(candidate["weight"])
                self.assertIsNone(candidate["effective_from"])
                self.assertIsNone(candidate["effective_until"])
                self.assertEqual(candidate["review_status"],"pending")
                self.assertNotIn(sentence,str(result))
                self.assertEqual(result,self.run_sentence(sentence))

    def test_ownership_competition_and_subsidiary_distinction(self):
        self.assertEqual(prediction(self.run_sentence("Synthetic Beta Corp. owns Synthetic Alpha Inc.")),[["b","a","owns"]])
        self.assertEqual(prediction(self.run_sentence("Synthetic Beta Corp. competes with Synthetic Alpha Inc.")),[["a","b","competes_with"]])
        self.assertIsNone(prediction(self.run_sentence("Synthetic Alpha Inc. is a subsidiary of Synthetic Beta Corp.")))

    def test_negative_future_and_ambiguity_abstain(self):
        for sentence in (
            "Synthetic Alpha Inc. does not supply Synthetic Beta Corp.",
            "Synthetic Alpha Inc. may supply Synthetic Beta Corp.",
            "Synthetic Alpha Inc. plans to supply Synthetic Beta Corp.",
            "Synthetic Alpha Inc. formerly supplied Synthetic Beta Corp.",
            "Synthetic Alpha Inc. supplies an unnamed customer.",
            "Synthetic Alpha Inc. supplies Synthetic Beta Corp. and Synthetic Gamma LLC.",
            "We supply Synthetic Beta Corp.",
            "Synthetic Alpha Inc. supplies Synthetic Alpha Inc.",
            "Synthetic Beta Corp. supplies Synthetic Gamma LLC.",
            "Synthetic Alpha Inc. supplies Synthetic Beta Corp. if approved.",
            "Synthetic Alpha Inc. and Synthetic Beta Corp. operate in the same industry.",
        ):
            with self.subTest(sentence=sentence):
                self.assertIsNone(prediction(self.run_sentence(sentence)))

    def test_ambiguous_identity_and_required_review_reference(self):
        aliases=self.aliases+[dict(alias="Synthetic Beta Corp.",node_id="c",review_reference="synthetic")]
        self.assertIsNone(prediction(self.run_sentence("Synthetic Alpha Inc. supplies Synthetic Beta Corp.",aliases=aliases)))
        with self.assertRaises(ValueError):
            self.run_sentence("Synthetic Alpha Inc. supplies Synthetic Beta Corp.",aliases=self.aliases+[dict(alias="we",node_id="a",review_reference="synthetic")])

    def test_rights_scope_and_document_guard(self):
        sentence="Synthetic Alpha Inc. supplies Synthetic Beta Corp."
        for field in ("local_analysis_permitted","derived_metadata_permitted","complete_context_reviewed"):
            with self.assertRaisesRegex(ValueError,"permission_required"):
                self.run_sentence(sentence,permission=dict(self.permission,**{field:False}))
        with self.assertRaisesRegex(ValueError,"permission_required"):
            self.run_sentence(sentence,permission=dict(self.permission,locator="different"))
        with self.assertRaisesRegex(ValueError,"sec_archive_document_required"):
            self.run_sentence(sentence,metadata=dict(self.meta,url="https://www.sec.gov.example.org/Archives/edgar/data/1/000000000125000001/synthetic.htm"))


    def test_punctuation_variant_conflict_and_provenance(self):
        sentence="Synthetic Alpha Inc. supplies Synthetic Beta Corp."
        aliases=self.aliases+[dict(alias="Synthetic Beta Corp",node_id="b",review_reference="second"),
                              dict(alias="Synthetic Beta Corp",node_id="c",review_reference="conflict")]
        self.assertIsNone(prediction(self.run_sentence(sentence,aliases=aliases)))
        aliases=self.aliases+[dict(alias="Synthetic Beta Corp",node_id="b",review_reference="second")]
        candidate=self.run_sentence(sentence,aliases=aliases)["candidates"][0]
        self.assertEqual(candidate["identity_review_references"]["b"],["second","synthetic"])

    def test_public_cutoff(self):
        sentence="Synthetic Alpha Inc. supplies Synthetic Beta Corp."
        with self.assertRaisesRegex(ValueError,"publication_outside_cutoff"):
            self.run_sentence(sentence,public_cutoff="2025-01-01T00:00:00Z")
        with self.assertRaisesRegex(ValueError,"publication_outside_cutoff"):
            self.run_sentence(sentence,metadata=dict(self.meta,public_at="2999-01-01T00:00:00Z"))


    def test_resolved_out_of_scope_punctuation_variant_abstains(self):
        aliases=self.aliases+[dict(alias="Synthetic Beta Corp",node_id="a",review_reference="conflicting")]
        result=self.run_sentence("Synthetic Alpha Inc. supplies Synthetic Beta Corp.",aliases=aliases)
        self.assertIsNone(prediction(result))


    def test_raw_source_url_normalization_rejected(self):
        url=self.meta["url"]
        for bad in (url.replace("sec.gov","sec.\ngov"),url.replace("sec.gov","sec.\tgov"),
                    "\x00"+url," "+url,url+"\x7f"):
            with self.subTest(url=bad),self.assertRaisesRegex(ValueError,"invalid_metadata_text"):
                self.run_sentence("Synthetic Alpha Inc. supplies Synthetic Beta Corp.",
                    metadata=dict(self.meta,url=bad),permission=dict(self.permission,url=bad))
        self.assertEqual(prediction(self.run_sentence("Synthetic Alpha Inc. supplies Synthetic Beta Corp.")),
                         [["a","b","supplies"]])
