"""強弱分數：外資、投信、主力各 1/3；1、3、5 日權重 30/30/40；買賣超佔成交量七成、佔發行量三成；未知以 0 計。"""
WHO=('外資','投信','主力')
def nets(d,X,w,c):
    e=X['extra'].get(w,{}).get(c,[None]*3)
    return [e[i] if e[i] is not None else dict(d['rank'][f'{w}買{n}']).get(c,0)-dict(d['rank'][f'{w}賣{n}']).get(c,0) for i,n in enumerate((1,3,5))]
def score(d,X,c):
    s=d['stocks'][c];clip=lambda x:max(-1,min(1,x))
    o=[100*sum(p*(.7*clip(q/s[i+1]/(.3 if w=='主力' else .6))+.3*clip(q/s[4]/m)) for i,(p,m,q) in enumerate(zip((.3,.3,.4),(.01,.02,.04),nets(d,X,w,c)))) for w in WHO]
    return [c,sum(o)/3,*o]
