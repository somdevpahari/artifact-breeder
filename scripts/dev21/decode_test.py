"""Roundtrip the complete production layout using a stationary explicitly synthetic buffer."""
import tempfile,sys
from analyze import *
meta=read(Path('release-v035-dev21'),'nonstepping.json')['summaries'][0]
with tempfile.TemporaryDirectory() as tmp:
 d=Path(tmp);h=480
 for name,obj in [('claim',dict(slot='synthetic-codec',hz=h,design=meta['name'])),('assembly',meta['meta']),('metrics',dict(steps=14*h,checks=0,metrics=dict(valid=True,dqReason=None,energy=0)))]:
    (d/(name+'.json')).write_text(json.dumps(obj))
 q=np.tile(meta['endpoint'],(14*h+1,1));q[:,0]=np.arange(len(q));q[:,1]=q[:,0]>4*h
 q.astype('<f8').tofile(d/'endpoints.f64');q[::4].astype('<f8').tofile(d/'sparse.f64')
 np.zeros(14*h,dtype='<u2').tofile(d/'counts.u16');(d/'points.bin').write_bytes(b'')
 a=analyze(d);assert a['rank']==(0,0,0,0,0.,0.) and a['outcome']=='FAIL'
 q[-1,39]+=.1;q.astype('<f8').tofile(d/'endpoints.f64');q[::4].astype('<f8').tofile(d/'sparse.f64')
 try:analyze(d)
 except AssertionError:pass
 else:raise ValueError('unbound joint accepted')
print('Lossless synthetic endpoint/cadence, empty contact and damaged-joint rejection verified.')
