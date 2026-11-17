"""Accounting diagnostics. Passing identities does not certify financial statements."""
import math


def accounting_checks(metrics):
    checks=[]
    def identity(name,left,right,fields):
        if not all(isinstance(metrics.get(k),(int,float)) and math.isfinite(metrics[k]) for k in fields):
            checks.append({'name':name,'status':'missing','difference':None});return
        delta=left()-right();tolerance=max(1,abs(left())*1e-6)
        checks.append({'name':name,'status':'pass' if abs(delta)<=tolerance else 'review','difference':delta})
    identity('Assets = liabilities + equity',lambda:metrics['assets'],lambda:metrics['liabilities']+metrics['equity'],['assets','liabilities','equity'])
    identity('FCF = operating cash − capex',lambda:metrics['free_cash_flow'],lambda:metrics['operating_cash']-metrics['capex'],['free_cash_flow','operating_cash','capex'])
    for key in ('cash','debt_current','debt_noncurrent','property_plant_equipment','depreciation_amortization'):
        value=metrics.get(key);checks.append({'name':key+' source value','status':'missing' if value is None else 'review' if not isinstance(value,(int,float)) or not math.isfinite(value) or value<0 else 'pass','difference':None})
    checks.append({'name':'Debt definition, lease obligations, minority/preferred claims','status':'analyst_review','difference':None})
    checks.append({'name':'Diluted weighted-average shares versus current outstanding shares','status':'analyst_review','difference':None})
    checks.append({'name':'Working-capital composition, accounting comparability and financing availability','status':'analyst_review','difference':None})
    return checks
