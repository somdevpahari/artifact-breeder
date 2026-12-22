from fixtures import *
from geometry import core
import unittest
from math import sqrt

class Verification(unittest.TestCase):
    def test_roster(self):
        rows={}
        for case,(outcome,reason) in spec['fixtures'].items():
            rows[case]={}
            for rate in (2,4,8):
                r=score(spec,design,fixture(case,rate))
                rows[case][rate]=r
                self.assertEqual((r['outcome'],r['reason']),(outcome,reason),(case,rate,r))
        path=R/'results.json';data=json.dumps(rows,indent=2,sort_keys=True)
        if path.exists():self.assertEqual(path.read_text(),data)
        else:path.write_text(data)
    def test_geometry(self):
        box=(2,0,2.4,.1)
        for kind in ('chassis','segment'):
            s=Shape(kind,.4,.2)
            for angle in (0,.3,-1.4,pi,2*pi):
                p=Pose(.84,.42,angle);ex=extent(s,p);points=core(s,angle)
                rad=.1 if kind=='segment' else 0.
                for actual,expected in zip(ex,(p.x+min(x for x,y in points)-rad,p.y+min(y for x,y in points)-rad,p.x+max(x for x,y in points)+rad,p.y+max(y for x,y in points)+rad)):self.assertAlmostEqual(actual,expected)
                self.assertAlmostEqual(gap(s,p,box),gap(s,Pose(p.x+1,p.y-2,p.angle+2*pi),(3,-2,3.4,-1.9)))
            for depth in [0,.002,.004,.006,.008]:
                for p in [Pose(2.2,.2-depth,0),Pose(2-.2-(.1 if kind=='segment' else 0)+depth,.05,0)]:
                    self.assertAlmostEqual(gap(s,p,box),-depth,places=11)
        self.assertAlmostEqual(gap(Shape('segment',.4,.2),Pose(1.7,.2,0),box),sqrt(.02)-.1)
        self.assertGreater(gap(Shape('chassis',.5,.02),Pose(1.87,.21,pi/4),box),0)
    def test_translation(self):
        o=fixture('clean')
        dx=7
        frames=[replace(f,poses=tuple(replace(p,x=p.x+dx) for p in f.poses)) for f in o.frames]
        points={k:[replace(p,x=p.x+dx) for p in pts] for k,pts in o.support.items()}
        box=spec['box'][:]
        box[0]+=dx;box[2]+=dx
        a=score(spec,design,o)
        b=score(spec|{'box':box,'finish':spec['finish']+dx},design,replace(o,frames=frames,support=points))
        self.assertEqual(a['components'],b['components'])
        self.assertAlmostEqual(a['min_terminal_clearance_m'],b['min_terminal_clearance_m'])
        self.assertEqual(a['first_crossing_endpoint_s'],b['first_crossing_endpoint_s'])
    def test_missing(self):
        obs=fixture('clean')
        for fs in [obs.frames[:-1],obs.frames[:10]+obs.frames[9:],obs.frames[::-1],
                   [replace(obs.frames[0],poses=(Pose(float('nan'),0,0),)*len(parts)),*obs.frames[1:]]]:
            self.assertEqual(score(spec,design,replace(obs,frames=fs))['reason'],'record')
        for alt in [replace(obs,complete=False),replace(obs,validity='unknown'),
                    replace(obs,support={}),replace(obs,analytic_linear=False)]:
            self.assertEqual(score(spec,design,alt)['outcome'],'UNRESOLVED')
        k=14*obs.hz
        r=score(spec,design,replace(obs,support=obs.support|{k:None}))
        self.assertEqual(r['terminal_suffix_s'],0)
        p=obs.support[k][0]
        for invalid in [replace(p,terrain='obstacle'),replace(p,ny=-1),replace(p,impulse=0)]:
            self.assertEqual(score(spec,design,replace(obs,support=obs.support|{k:[invalid]}))['reason'],'support')
    def test_thresholds(self):
        obs=fixture('clean')
        # Threshold variants of clean/crest families, with unchanged physical poses.
        r=score(spec,design,obs)
        self.assertAlmostEqual(r['terminal_suffix_s'],.5)
        self.assertAlmostEqual(r['min_terminal_clearance_m'],plan['bounds']['minX']+4.5-3)
        self.assertEqual(score(spec|{'margin':r['min_terminal_clearance_m']},design,obs)['components']['finish'],'PASS')
        for case,depth,expected in [('grazing',.004,'PASS'),('penetration',.020,'UNRESOLVED')]:
            cfg=spec|({'allowed_depth':depth} if case=='grazing' else {'definite_depth':depth})
            self.assertEqual(score(cfg,design,fixture(case))['outcome'],expected)
        self.assertEqual(score(spec,design,replace(fixture('rollback'),analytic_linear=False))['outcome'],'UNRESOLVED')
if __name__=='__main__':unittest.main(verbosity=2)
