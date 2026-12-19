"""Synthetic lifecycle and cutoff checks. No provider data or credentials."""
from dataclasses import FrozenInstanceError, replace
from datetime import date, datetime
import unittest

from research.patent_timeline import Application, Event, compare_applications


def day(n):
    return date(2024, 2, n)


US = Application("US", "00042", "US")
EP = Application("EP", "00042", "EP")
DE = Application("EP", "00042", "DE")
BASE = Event(application=US, publication="EXAMPLE-A", published_on=day(2),
             source="synthetic:USPTO", event_id="A", code="TEST-FILE",
             occurred_on=day(1), released_on=day(3), known_on=day(5),
             receipt="R1", reported_status="pending")
GRANT = replace(BASE, event_id="B", code="TEST-GRANT", occurred_on=day(8),
                released_on=day(9), known_on=day(12), receipt="R2", reported_status="granted")
FIX = replace(GRANT, receipt="R3", replaces="R2", code="TEST-FIX", reported_status="withdrawn",
              released_on=day(14), known_on=day(18))


def compare(*events, apps=(US,), public=29, known=29):
    return compare_applications(apps, events, public_through=day(public), known_through=day(known))


class PatentTimelineTests(unittest.TestCase):
    def test_independent_public_and_knowledge_cutoffs_no_lookahead(self):
        for public, known, status, count in [
            (2, 29, "unknown", 0), (29, 4, "unknown", 0), (3, 5, "pending", 1),
            (8, 29, "pending", 1), (29, 11, "pending", 1), (9, 12, "granted", 2),
            (13, 29, "granted", 2), (29, 17, "granted", 2), (14, 18, "withdrawn", 3),
        ]:
            with self.subTest(public=public, known=known):
                row, = compare(FIX, BASE, GRANT, public=public, known=known)
                self.assertEqual(row.reported_status, status)
                self.assertEqual(len(row.audit), count)
                self.assertEqual(row.audit, (BASE, GRANT, FIX)[:count])
                self.assertEqual(row.basis, row.events[-1:] if count else ())

    def test_lag_source_and_audit_are_immutable_and_reproducible(self):
        row, = compare(GRANT, FIX, BASE)
        self.assertEqual(row, compare(BASE, GRANT, FIX)[0])
        self.assertEqual(row.events, (BASE, FIX))
        self.assertEqual(row.audit, (BASE, GRANT, FIX))
        self.assertEqual((FIX.publication_lag_days, FIX.observation_lag_days), (6, 4))
        self.assertEqual((row.basis[0].source, row.basis[0].code), ("synthetic:USPTO", "TEST-FIX"))
        self.assertEqual(row.application.serial, "00042")
        self.assertIn("No legal-status opinion", row.scope)
        with self.assertRaises(FrozenInstanceError):
            row.reported_status = "granted"

    def test_no_inference_from_codes_or_arrival_order(self):
        procedure = replace(GRANT, reported_status=None)
        delayed = replace(BASE, known_on=day(25))
        self.assertEqual(compare(procedure)[0].reason, "no explicit status")
        self.assertEqual(compare(delayed, procedure)[0].basis, (delayed,))
        self.assertEqual(compare(delayed, GRANT)[0].basis, (GRANT,))
        unknown = replace(GRANT, reported_status="unknown")
        row, = compare(delayed, unknown)
        self.assertEqual((row.reported_status, row.basis), ("unknown", (unknown,)))

    def test_source_retraction_is_not_application_withdrawal(self):
        removed = replace(FIX, reported_status=None, retracted=True)
        row, = compare(BASE, removed, GRANT)
        self.assertEqual(row.events, (BASE,))
        self.assertEqual(row.reported_status, "pending")
        self.assertEqual(row.audit[-1], removed)
        self.assertEqual(compare(GRANT, removed)[0].reason, "no visible event")
        self.assertEqual(compare(GRANT, removed, known=17)[0].reported_status, "granted")

    def test_simultaneous_sources_agree_or_explicitly_conflict(self):
        other = replace(GRANT, source="synthetic:INPADOC", known_on=day(17))
        conflict = replace(other, reported_status="withdrawn")
        self.assertEqual(len(compare(GRANT, other)[0].basis), 2)
        self.assertEqual(compare(GRANT, conflict, known=16)[0].reported_status, "granted")
        row, = compare(GRANT, conflict)
        self.assertEqual((row.reported_status, row.reason), ("unknown", "conflicting same-day reports"))
        self.assertCountEqual(row.basis, [GRANT, conflict])
        self.assertEqual(row, compare(conflict, GRANT)[0])

    def test_office_jurisdiction_and_serial_are_distinct(self):
        regional = replace(BASE, source="synthetic:INPADOC", application=EP)
        national = replace(GRANT, source="synthetic:INPADOC", application=DE)
        other = Application("DE", "00042", "DE")
        rows = compare(regional, national, GRANT, apps=(DE, EP, US, other, Application("US", "42", "US")))
        self.assertEqual([r.reported_status for r in rows],
                         ["granted", "pending", "granted", "unknown", "unknown"])
        self.assertEqual(rows[0].events, (national,))
        self.assertEqual(rows[3].audit, ())
        self.assertEqual(compare(BASE, replace(GRANT, publication="OTHER"))[0].reason,
                         "ambiguous application publication")

    def test_duplicate_or_invalid_revision_chains_rejected(self):
        for events in [(BASE, BASE), (BASE, replace(BASE, receipt="COPY")), (FIX,),
                       (BASE, replace(FIX, replaces=BASE.receipt)),
                       (GRANT, replace(FIX, source="synthetic:INPADOC")),
                       (GRANT, FIX, replace(FIX, receipt="FORK")),
                       (GRANT, replace(FIX, known_on=day(11), released_on=day(11))),
                       (GRANT, replace(FIX, released_on=day(8))),
                       (replace(BASE, replaces="CYCLE"), replace(BASE, receipt="CYCLE", replaces="R1"))]:
            with self.subTest(events=events), self.assertRaises(ValueError):
                compare(*events)
        # A later fork cannot contaminate an earlier reproducible view.
        fork = replace(FIX, receipt="FORK", known_on=day(25))
        self.assertEqual(compare(GRANT, FIX, fork, known=18)[0].basis, (FIX,))

    def test_invalid_source_dates_and_status_metadata(self):
        for patch in [dict(rights="public"), dict(source="USPTO"), dict(source=""),
                      dict(publication=""), dict(code="bad code"), dict(receipt=""),
                      dict(replaces=BASE.receipt), dict(application=EP), dict(known_on=day(2)),
                      dict(occurred_on=day(4)), dict(published_on=day(4)),
                      dict(released_on="2024-02-03"), dict(released_on=datetime(2024, 2, 3)),
                      dict(reported_status="valid"), dict(retracted=True), dict(retracted=1)]:
            with self.subTest(patch=patch), self.assertRaises(ValueError):
                replace(BASE, **patch)
        with self.assertRaises(ValueError):
            replace(FIX, retracted=True)

    def test_empty_unknown_and_invalid_comparison_inputs(self):
        self.assertEqual(compare()[0].reported_status, "unknown")
        for app in [("US", "", "US"), ("US", 42, "US"), ("ZZ", "42", "US"), ("EP", "42", "us")]:
            with self.assertRaises(ValueError):
                Application(*app)
        for apps in [[], [US, US], [None], [US]*101]:
            with self.assertRaises(ValueError):
                compare(BASE, apps=apps)
        for rows in [[BASE]*10001, [None], "external", iter([BASE])]:
            with self.assertRaises(ValueError):
                compare_applications([US], rows, public_through=day(5), known_through=day(6))
        with self.assertRaises(ValueError):
            compare_applications([US], [BASE], public_through=day(5), known_through="today")
