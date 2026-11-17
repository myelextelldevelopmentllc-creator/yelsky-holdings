import unittest
from research.indicators import selection_indicators

class IndicatorTests(unittest.TestCase):
    def metrics(self):
        current={'revenue':200.,'operating_income':40.,'net_income':25.,'depreciation_amortization':10.,'free_cash_flow':30.,'debt_current':10.,'debt_noncurrent':90.,'cash':20.,'equity':200.,'pretax_income':40.,'tax_expense':10.}
        history=[{'period_end':f'{year}-12-31','values':dict(current,revenue=200./1.1**i)} for i,year in enumerate(range(2025,2019,-1))]
        return {'period_end':'2025-12-31','values':current,'prior':dict(current,revenue=180.),'history':history}
    def test_ratios_growth_and_missing_feeds(self):
        result=selection_indicators(self.metrics(),500.,'2026-01-15','2026-01-20')['values']
        self.assertAlmostEqual(result['revenue_cagr_3y'],.1,places=3)
        self.assertAlmostEqual(result['revenue_cagr_5y'],.1,places=3)
        self.assertEqual(result['revenue_growth_consistency'],1.)
        self.assertAlmostEqual(result['roic'],30/280)
        self.assertEqual(result['debt_ebitda'],2.)
        self.assertEqual(result['pe'],20.)
        self.assertEqual(result['ev_ebitda'],11.6)
        self.assertEqual(result['ev_sales'],2.9)
        self.assertIsNone(result['earnings_revisions']);self.assertIsNone(result['insider_ownership'])
        self.assertIsNone(result['momentum']);self.assertIsNone(result['volatility'])
    def test_missing_debt_loss_and_stale_data_never_become_zero(self):
        metrics=self.metrics();del metrics['values']['debt_current']
        result=selection_indicators(metrics,500.,'2026-01-15','2026-01-20')['values']
        self.assertIsNone(result['debt_ebitda']);self.assertIsNone(result['ev_ebitda'])
        metrics['values']['net_income']=-1
        self.assertIsNone(selection_indicators(metrics,500.,'2026-01-15','2026-01-20')['values']['pe'])
        self.assertIsNone(selection_indicators(self.metrics(),500.,'2025-11-01','2026-01-20')['values']['pe'])
        result=selection_indicators(self.metrics(),500.,'2028-01-15','2028-01-20')
        self.assertFalse(result['fresh']);self.assertTrue(all(v is None for v in result['values'].values()))
