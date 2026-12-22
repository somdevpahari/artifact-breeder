import unittest
from retention import measure,loads,rank
class Tests(unittest.TestCase):
 def test_frozen_roster(self):
    for h in (480,960):
        n=h//2;t=h//10
        def run(level,valid,where=3.1):
            point=[(1,'floor',where,0.,0.,1.,1.,0.)]
            pts=[point if b==1 else None if b is None else [] for b in valid]
            return measure([level]*(n+1),pts,4.,h,.4)
        airborne=run(3,[0]*n);supported=run(2,[1]*n,2.6)
        self.assertGreater(rank(supported,2,True),rank(airborne,3,True))
        cases=[([0]*(n-t-1)+[1]*(t+1),3),([0]*(n-1)+[1],0),([0]*(n-t+1)+[1]*(t-1),0),
               ([0]*(n-t)+[1]*t,3),([1]*(n-t-1)+[0]+[1]*t,3),([1]*(n-1)+[None],None),([1]*n,4)]
        for v,e in cases:
            m=run(3,v)
            self.assertEqual(None if m is None else m['supported'],e)
        self.assertEqual(run(3,[1]*(n-1)+[0])['refinement'],0)
        self.assertEqual(rank(None,3,True),None)
        self.assertGreater(rank(run(3,[1]*n),4,True),rank(supported,3,True))
        rollback=run(1,[1]*n,1.5)
        self.assertLess(rank(rollback,max([3,1,3,1]),True),rank(supported,2,True))
        self.assertEqual(rank(rollback,max([3,1]),True),rank(rollback,max([3,1,3,1]),True))
 def test_location(self):
    for terr,x,y,expected in [('crest',2.4,.1,[1,0,0]),('crest',2.41,.1,[0,0,0]),('floor',2.4,0,[1,1,0]),('floor',3,0,[1,1,1])]:
        p=(3,terr,x,y,0,1,1,.025)
        self.assertEqual(loads([p],4,960),expected)
        self.assertIsNone(loads([p,p],4,960))
if __name__=='__main__':unittest.main(verbosity=2)
