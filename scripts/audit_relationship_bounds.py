"""Run on a disposable checkout. Synthetic local evidence with no private state."""
import unittest
from dataclasses import replace
from decimal import Decimal
from pathlib import Path
from tempfile import TemporaryDirectory
from research.database import connect
from research.disclosed_relationships import import_review_ledger, neighbors
from research.relationship_dependency import Dependency, concentration
from test_disclosed_relationships import NOW, ledger


class RelationshipBounds(unittest.TestCase):
    def test_review_boundary_in_both_directions(self):
        with TemporaryDirectory() as folder:
            db=connect(Path(folder)/'test.sqlite3')
            try:
                db.execute('INSERT INTO issuers VALUES (?,?,?,?,?)',
                           ('0001811210','Synthetic Parent, Inc.',None,None,NOW))
                import_review_ledger(db,ledger())
                issuer=db.execute('SELECT entity_id FROM entity_issuer_links WHERE cik=?',('0001811210',)).fetchone()[0]
                own=neighbors(db,issuer,as_of=NOW)
                self.assertEqual(len(own),1)
                child=own[0]['target_node']
                for node,direction,kind in [(issuer,'out','owns'),(child,'in','supplies')]:
                    for at,count in [('2026-11-28T11:59:59.999999Z',0),(NOW,1),('2026-11-28T07:00:00-05:00',1)]:
                        with self.subTest(kind=kind,at=at):
                            self.assertEqual(len(neighbors(db,node,as_of=at,direction=direction,kind=kind)),count)
                bad=ledger()
                bad['decisions'][0].update(observed_at="2026-11-28T12:00:00.000001Z",reviewed_at=NOW)
                with self.assertRaisesRegex(ValueError,"review_before_observation"):
                    import_review_ledger(db,bad)
                self.assertEqual(neighbors(db,issuer,as_of=NOW),own)
                db.execute("UPDATE disclosed_relationship_edges SET reviewed_at='2020-01-01T00:00:00+00:00'")
                self.assertFalse(neighbors(db,issuer,as_of=NOW))
                db.execute('UPDATE disclosed_relationship_edges SET reviewed_at=NULL')
                self.assertFalse(neighbors(db,issuer,as_of=NOW))
                db.execute("UPDATE disclosed_relationship_edges SET reviewed_at='0000'")
                self.assertFalse(neighbors(db,issuer,as_of=NOW))
            finally:
                db.close()

    def test_date_precision_import(self):
        from research.disclosed_relationships import _time
        self.assertEqual(_time("2026-03-03T12:00:00.000001Z"),"2026-03-03T12:00:00.000001+00:00")
        for sep in ('.', ','):
            with self.assertRaisesRegex(ValueError, 'unsupported_timestamp_precision'):
                _time("2026-03-03T12:00:00"+sep+"0000001Z")

    def test_submillisecond_review_in_browser_module(self):
        import subprocess
        subprocess.run(['node', '-e', """
            const assert=require('node:assert/strict');
            const q=require('./research/relationship_review.js');
            const party=cik=>({kind:'issuer',cik,name:'Synthetic '+cik});
            const e=q.parseEdge({candidate_id:'x', kind:'supplies', source:party('0000000001'),
              target:party('0000000002'),decision:'confirmed',note:'Review',reviewer:'Test',
              evidence_label:'Test',evidence_url:'https://example.invalid/',
              observed_at:'2026-03-03T11:00:00Z',reviewed_at:'2026-03-03T07:00:00.000001-05:00'});
            const at=Date.parse('2026-03-03T12:00:00Z');
            const state={focal:e.target.cik,depth:1,direction:'in',cutoff:at};
            const size=reviewedThrough=>q.snapshot([e],{...state,reviewedThrough}).size;
            for (const key of ['observed_at','reviewed_at','valid_from','valid_until']) {
              for (const value of [at,[at],{},false,"","malformed"]) {
                const invalid={...e,[key]:value};
                assert.equal(q.reviewedDecision(invalid),false);
                assert.equal(q.snapshot([invalid],{...state,reviewedThrough:at+1}).size,0);
              }
            }
            const inverted={...e,valid_from:e.reviewed_at,valid_until:e.observed_at};
            assert.equal(q.reviewedDecision(inverted),false);
            assert.equal(q.snapshot([inverted],{...state,reviewedThrough:at+1}).size,0);
            assert.equal(size(at),0);
            assert.equal(size(at+1),1);
            assert.equal(q.reviewedDecision({...e, observed_at:'2026-03-03T12:00:00.000002Z'}),false);
        """], check=True)

    def test_exact_before_rounding(self):
        for kind in ('revenue','procurement'):
            for size in (34,65,256):
                d=10**size
                row=Dependency('R','A',kind,'2025-01-01','2025-12-31','USD','scope','basis',d,d,'A','S')
                extra=replace(row,counterparty='B',numerator=1,evidence_id='B')
                def share(a,b):
                    return concentration([a,b],nonoverlap_review_reference='checked')['observed_share']
                for pair in [(row,extra),(extra,row)]:
                    with self.subTest(kind=kind,size=size,first=pair[0].counterparty):
                        with self.assertRaisesRegex(ValueError,'aggregate_exceeds_denominator'):
                            share(*pair)
                self.assertEqual(share(replace(row,numerator=d-1),extra),Decimal(1))
                self.assertEqual(share(replace(row,numerator=0),replace(extra,numerator=0)),0)


if __name__=='__main__':
    unittest.main()
