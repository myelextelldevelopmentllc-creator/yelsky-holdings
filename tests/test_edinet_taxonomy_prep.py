from datetime import date, datetime, timezone, timedelta
from hashlib import sha256
import unittest
from research.edinet_taxonomy_prep import (
    applicability_evidence, inspect_fixture_xbrl, taxonomy_production_enabled,
    PUBLIC_BOUND, REVIEW_BOUND, RULES,
)

NOW = dict(as_of_public=REVIEW_BOUND,as_of_known=REVIEW_BOUND)


def instance(inner=b""):
    return b'<x:xbrl xmlns:x="http://www.xbrl.org/2003/instance">'+inner+b'</x:xbrl>'


class TaxonomyEvidenceTests(unittest.TestCase):
    def test_all_reviewed_boundary_rules(self):
        self.assertEqual(len(RULES),9)
        for rule in RULES:
            with self.subTest(category=rule.category):
                self.assertEqual(applicability_evidence(rule.category,rule.date_basis,
                    rule.starts_on,**NOW),("on_or_after_reviewed_boundary",rule))
                self.assertEqual(applicability_evidence(rule.category,rule.date_basis,
                    rule.starts_on-timedelta(days=1),**NOW),("before_reviewed_boundary",rule))

    def test_distinct_public_and_knowledge_clocks(self):
        for times in (dict(as_of_public=PUBLIC_BOUND-timedelta(microseconds=1),as_of_known=REVIEW_BOUND),
                      dict(as_of_public=REVIEW_BOUND,as_of_known=REVIEW_BOUND-timedelta(microseconds=1))):
            self.assertEqual(applicability_evidence("annual_report","period_end",date(2026,3,31),**times),
                             ("unknown",None))
        self.assertEqual(applicability_evidence("annual_report","period_end",date(2026,3,31),
                         as_of_public=PUBLIC_BOUND,as_of_known=REVIEW_BOUND)[0],
                         "on_or_after_reviewed_boundary")

    def test_no_taxonomy_guessing_or_activation(self):
        for category,basis in (("annual_report","submission"),("unknown","period_end"),
                               ("amended_quarterly_report","period_end")):
            self.assertEqual(applicability_evidence(category,basis,date(2026,7,1),**NOW),("unknown",None))
        self.assertFalse(taxonomy_production_enabled())


class XbrlStructuralTests(unittest.TestCase):
    def test_fixture_digest_counts_and_no_fact_output(self):
        raw=instance(b"<x:context id='c'>text</x:context>")
        result=inspect_fixture_xbrl(raw)
        self.assertEqual(result.sha256,sha256(raw).hexdigest())
        self.assertEqual((result.elements,result.max_depth,result.text_characters),(2,2,4))
        self.assertFalse(hasattr(result,"facts"))

    def test_dtd_entity_and_pi_are_rejected(self):
        for prefix in (b'<!DOCTYPE x:xbrl [<!ENTITY e "value">]>',
                       b'<!DOCTYPE x:xbrl SYSTEM "file:///tmp/nope">',
                       b'<?xml-stylesheet href="https://example.invalid/a"?>'):
            with self.subTest(prefix=prefix),self.assertRaises(ValueError):
                inspect_fixture_xbrl(prefix+instance())

    def test_xinclude_and_invalid_document(self):
        for raw in (instance(b'<i:include xmlns:i="http://www.w3.org/2001/XInclude" href="https://example.invalid"/>'),
                    b"<wrong/>",instance(b"<x:context>"),b"\xff",b"\x00"):
            with self.subTest(raw=raw),self.assertRaises(ValueError):
                inspect_fixture_xbrl(raw)

    def test_resource_limits(self):
        for raw in (instance(b"<a>"*64+b"</a>"*64),instance(b"<a/>"*50000),
                    instance(b"x"*1000001),
                    instance(b"<a "+b" ".join(f"k{i}='v'".encode() for i in range(65))+b"/>"),
                    instance(b'<a x="'+b"x"*8193+b'"/>'),b"x"*2000001):
            with self.subTest(length=len(raw)),self.assertRaises(ValueError):
                inspect_fixture_xbrl(raw)

    def test_schema_reference_is_not_resolved(self):
        raw=instance(b'<l:schemaRef xmlns:l="http://www.xbrl.org/2003/linkbase" '
                     b'xmlns:k="http://www.w3.org/1999/xlink" k:href="https://example.invalid/t.xsd"/>')
        self.assertEqual(inspect_fixture_xbrl(raw).elements,2)

    def test_rights_and_encoding(self):
        with self.assertRaises(ValueError):
            inspect_fixture_xbrl(instance(),rights="approved")
        with self.assertRaises(ValueError):
            inspect_fixture_xbrl(b'<?xml version="1.0" encoding="ISO-8859-1"?>'+instance())
        self.assertEqual(inspect_fixture_xbrl(b'<?xml version="1.0" encoding="UTF-8"?>'+instance()).elements,1)
