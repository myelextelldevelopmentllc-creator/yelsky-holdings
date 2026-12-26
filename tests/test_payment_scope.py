"""Published receipts for three changed interim windows and one unrelated issuer."""
from datetime import date, timedelta
import hashlib
import json
import unittest

from research.database import connect, import_companyfacts
from research.metrics import annual_metrics, trailing_metrics
from research.report import _sec_annual_view

# Each line is a separate SEC statement. USD thousands, positive payments.
TRLV = ("0001754195", "2026-02-26", "0001754195-26-000019", 272821, 44193)
Q = [
    ("03-31", "2026-05-07", "0001754195-26-000032", 55706, 13484, 51129, 20795),
    ("06-30", "2026-08-07", "0001754195-26-000069", 108847, 34495, 137224, 36808),
    ("09-30", "2026-11-05", "0001754195-26-000089", 183268, 63517, 213605, 53408),
]
NBIX = ("0000914475", "2026-02-11", "0000914475-26-000007", 782700, 34000)
NBIX_Q3 = ("09-30", "2026-11-02", "0000914475-26-000054", 677400, 28500, 394300, 36400)


def report(issuer, quarter, same_day=False):
    cik, date_fy, fy, cash, ppe = issuer
    end, filed, receipt, now, capex, old, outlay = quarter
    fields = {}
    for name, amounts in zip(("NetCashProvidedByUsedInOperatingActivities", "PaymentsToAcquirePropertyPlantAndEquipment"),
                             ((cash, now, old), (ppe, capex, outlay))):
        points = [dict(start="2025-01-01", end="2025-12-31", filed=date_fy, accn=fy, form="10-K", val=amounts[0]*1000)]
        for year, amount in zip(("2026", "2025"), amounts[1:]):
            points.append(dict(start=year+"-01-01", end=year+"-"+end, filed=filed, accn=receipt,
                               form="10-Q", val=amount*1000))
        fields[name] = {"units":{"USD":points}}
    facts = dict(cik=cik, facts={"us-gaap":fields})
    meta = dict(sha256=hashlib.sha256(json.dumps(facts).encode()).hexdigest(),
                url="local-reconciliation", cache_path="private", retrieved_at=filed)
    db = connect(":memory:")
    try:
        import_companyfacts(db, facts, meta)
        day = filed if same_day else (date.fromisoformat(filed) + timedelta(days=1)).isoformat()
        annual = annual_metrics(db, cik, day)
        trailing = trailing_metrics(db, cik, day, annual)
        return _sec_annual_view(db, cik, day, annual, trailing)
    finally:
        db.close()


class PaymentScope(unittest.TestCase):
    def test_three_interim_presentations_keep_receipts_and_supported_operating_cash(self):
        for quarter, separate in zip(Q, ((16883, 3912), (28453, 8355), (40782, 12626))):
            self.assertEqual(sum(separate), quarter[-1])
            annual, flow, _ = report(TRLV, quarter)
            self.assertEqual(annual["values"]["free_cash_flow"], 228628000)
            self.assertEqual(flow["reason"], "changed_payment_scope")
            self.assertEqual(flow["status"], "unavailable")
            self.assertEqual(flow["operating_cash"], (TRLV[-2]+quarter[3]-quarter[5])*1000)
            self.assertEqual(flow["payment_scope"]["accession"], quarter[2])
            self.assertEqual(flow["evidence"]["prior"][1]["value"], quarter[-1]*1000)
            for field in ("capex", "free_cash_flow", "current_ytd_fcf", "prior_ytd_fcf"):
                self.assertIsNone(flow[field])

    def test_public_availability_and_unrecognized_comparative(self):
        for quarter in Q:
            _, held, _ = report(TRLV, quarter, same_day=True)
            self.assertNotIn("payment_scope", held)
            self.assertNotIn(quarter[2], json.dumps(held))
            changed = (*quarter[:5], quarter[5]-393, quarter[6])
            _, flow, _ = report(TRLV, changed)
            self.assertIsNone(flow["operating_cash"])
            self.assertIsNone(flow["free_cash_flow"])

    def test_larger_prior_interim_alone_does_not_mean_a_scope_change(self):
        self.assertGreater(NBIX_Q3[-1], NBIX[-1])
        _, flow, _ = report(NBIX, NBIX_Q3)
        self.assertEqual(flow["status"], "available")
        self.assertEqual(flow["capex"], 26100000)
        self.assertEqual(flow["free_cash_flow"], 1039700000)
