import math, unittest
from science import aggregate,discrimination
class Contract(unittest.TestCase):
    def evaluate(self,initial=0.,rear=None,mask=None,eligible=True,outcome='FAIL',hz=480):
        n=hz//2
        return aggregate(hz,initial,[1.]*(n+1) if rear is None else rear,[True]*n if mask is None else mask,eligible,outcome)
    def test_complete_priority(self):self.assertGreater(self.evaluate(outcome='PASS_STEP_RESOLVED')['rank'],self.evaluate()['rank'])
    def test_empty(self):self.assertEqual(self.evaluate(mask=[False]*240)['S'],0)
    def test_missing(self):
        with self.assertRaises(ValueError):self.evaluate(mask=[None]*240)
    def test_lengths(self):
        for kwargs in [dict(mask=[]),dict(rear=[1.]*240),dict(hz=1920)]:
            with self.assertRaises(ValueError):self.evaluate(**kwargs)
    def test_rear(self):
        for v in [math.nan,math.inf,'1']:
            with self.assertRaises(ValueError):self.evaluate(rear=[v]*241)
    def test_support(self):
        for v in [0,1,math.nan,'yes',float('inf')]:
            with self.assertRaises(ValueError):self.evaluate(mask=[v]*240)
    def test_nonpositive(self):
        for start in [1.,2.]:self.assertEqual(self.evaluate(initial=start)['A'],0)
    def test_cap(self):self.assertEqual(self.evaluate(rear=[4.]*241)['A'],1)
    def test_phase(self):
        q=[True,False]*120
        self.assertEqual(self.evaluate(mask=q),self.evaluate(mask=q[::-1]))
    def test_impact(self):self.assertEqual(self.evaluate(mask=[True]+[False]*239)['O'],1/240)
    def test_rollback(self):self.assertEqual(self.evaluate(rear=[2.]*120+[.25]+[2.]*120)['A'],.25/3.020)
    def test_formula(self):
        for h in (480,960):
            n=h//2;r=self.evaluate(initial=.2,mask=[True]*40+[False]*(n-40),hz=h)
            self.assertEqual(r['S'],((1.-.2)/3.020)*(40/n))
    def test_ineligible(self):self.assertIsNone(self.evaluate(eligible=False,outcome='UNRESOLVED')['rank'])
    def test_gate(self):
        for v in [[0,0,0,0],[0,.5,.5,0],[0,.25,.25,.5]]:self.assertFalse(discrimination(v)['passed'])
        self.assertTrue(discrimination([0,0,.25,.25])['passed'])
if __name__=='__main__':unittest.main(verbosity=2)
