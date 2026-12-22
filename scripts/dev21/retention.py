"""Integer-step endpoint contract; points have already been associated with a solve-time fixture."""
from math import isfinite,hypot
def loads(points,mass,hz):
    if points is None:return None
    summed=[0.,0.,0.]
    seen=set()
    for key,terrain,x,y,nx,ny,impulse,proximity in points:
        if key in seen or terrain not in ('floor','crest') or not all(map(isfinite,(x,y,nx,ny,impulse,proximity))) or abs(hypot(nx,ny)-1)>1e-8 or impulse<0 or proximity<0:return None
        seen.add(key)
        if ny<.9 or proximity>.025:continue
        on_floor=terrain=='floor' and abs(y)<=.025
        on_top=terrain=='crest' and 2<=x<=2.4 and abs(y-.1)<=.025
        for i,ok in enumerate((on_floor or on_top,on_floor and x>=2.4,on_floor and x>=3.)):
            if ok:summed[i]+=ny*impulse
    return [v>=.05*mass*9.81/hz for v in summed]

def measure(levels,points,mass,hz,within,eligible=True):
    """Input spans closed final half-second. Geometric achievement supplied by caller."""
    if len(levels)!=hz//2+1 or len(points)!=hz//2:return None
    suffix=[0,0,0]
    for a,b,obs in zip(levels,levels[1:],points):
        mask=loads(obs,mass,hz)
        if mask is None:return None
        for i,v in enumerate(mask):suffix[i]=suffix[i]+1 if v and min(a,b)>i else 0
    success=eligible and suffix[2]==hz//2
    retained=4 if success else levels[-1]
    supported=4 if success else max([0]+[i+1 for i,v in enumerate(suffix) if v>=hz//10])
    return dict(success=success,retained=retained,supported=supported,suffix_steps=suffix,
                duration=min(1.,2*suffix[2]/hz),refinement=min(1.,max(0.,within)) if supported==retained else 0.)

def rank(m,achieved,eligible):
    if m is None or not eligible:return None
    return (int(m['success']),m['supported'],m['retained'],4 if m['success'] else achieved,m['duration'],m['refinement'])
