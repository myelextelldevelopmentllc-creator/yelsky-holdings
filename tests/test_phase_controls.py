import unittest
from datetime import datetime,timezone,timedelta
from research.model_checks import accounting_checks
from scripts.site_health import validate_manifest

class PhaseControlTests(unittest.TestCase):
    def test_accounting_identities_and_missing_inputs(self):
        checks=accounting_checks({'assets':100,'liabilities':40,'equity':60,'free_cash_flow':10,'operating_cash':15,'capex':5,'debt_current':-1})
        self.assertEqual(checks[0]['status'],'pass');self.assertEqual(checks[1]['status'],'pass')
        self.assertTrue(any(c['status']=='review' for c in checks));self.assertTrue(any(c['status']=='missing' for c in checks))
        self.assertEqual(accounting_checks({'assets':100,'liabilities':40,'equity':50})[0]['status'],'review')
    def test_published_freshness_and_incomplete_manifest(self):
        now=datetime.now(timezone.utc)
        data={'generated_at_utc':now.isoformat(),'snapshot_id':'test','screen_runs':{'quality':'test'},'candidate_common':100}
        self.assertEqual(validate_manifest(data,now)['status'],'healthy')
        for age in (4,-1):
            with self.assertRaises(ValueError):validate_manifest(dict(data,generated_at_utc=(now-timedelta(hours=age)).isoformat()),now)
        with self.assertRaisesRegex(ValueError,'stale: generated'):
            validate_manifest(dict(data,generated_at_utc=(now-timedelta(hours=4)).isoformat()),now)
        with self.assertRaisesRegex(ValueError,'future dated'):
            validate_manifest(dict(data,generated_at_utc=(now+timedelta(hours=1)).isoformat()),now)
        with self.assertRaises(ValueError):validate_manifest(dict(data,screen_runs={}),now)
