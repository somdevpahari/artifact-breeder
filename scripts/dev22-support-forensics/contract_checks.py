"""Small analytical checks on proposed aggregation only. Point acceptance belongs to AB21."""
def proposed(eligible, passed, start, rear, qualified):
    if not eligible or len(rear)!=len(qualified)+1 or not qualified or None in qualified or None in rear:return None
    if passed:return (1,0.)
    a=max(0.,min(1.,(min(rear)-start)/3.020))
    return (0,a*sum(qualified)/len(qualified))
def checks():
    def s(q,rs=None,start=0):return proposed(True,False,start,[2.]*(len(q)+1) if rs is None else rs,q)
    assert s([1,0,1,0])>s([0]*4) and s([1,0,1,0])==s([0,1,0,1]) # intermittent support / phase shift
    assert s([0]*4,[8]*5)==(0,0.) and s([1,0,0,0],[8]*5)==(0,.25) # flight / brief impact
    assert s([1]*4,[0,8,0,8,0])==s([1]*4,[-1]*5)==(0,0.) # repeated jump, rollback
    assert s([1]*4,[1]*5,-1)==s([1]*4,[2]*5,0) # equal gain across translated rear extents
    assert s([1]*4,[8]*5)==s([1]*4,[40]*5) # cap
    assert s([None]*4) is None and proposed(False,True,0,[5]*5,[1]*4) is None # missing/excluded
    assert proposed(True,True,0,[5]*5,[1]*4)>s([1]*4,[5]*5) # binary priority
    print('Seven analytical aggregation families passed; no mechanical evaluation.')
if __name__=='__main__':checks()
