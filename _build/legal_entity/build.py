"""由 data.json 與 template.html 產生 /legal_entity/ 頁面。用法：python3 _build/legal_entity/build.py"""
import json,hashlib,pathlib
from PIL import Image,ImageDraw
H=pathlib.Path(__file__).resolve().parent;OUT=H.parents[1]/'legal_entity';OUT.mkdir(exist_ok=True)
VER='1.1'
d=json.loads((H/'data.json').read_text('utf8'));t=(H/'template.html').read_text('utf8')
X=json.loads((H/'strength.json').read_text('utf8'))
# 強弱分數：外資、投信、主力各 1/3；1、3、5 日權重 30/30/40；買賣超佔成交量七成、佔發行量三成；未進榜以 0 計
def score(c):
    s=d['stocks'][c];clip=lambda x:max(-1,min(1,x));o=[]
    for w in ('外資','投信','主力'):
        e=X['extra'].get(w,{}).get(c,[None]*3);z=0
        for i,(p,n,m) in enumerate(((.3,1,.01),(.3,3,.02),(.4,5,.04))):
            q=e[i] if e[i] is not None else dict(d['rank'][f'{w}買{n}']).get(c,0)-dict(d['rank'][f'{w}賣{n}']).get(c,0)
            z+=p*(.7*clip(q/s[i+1]/(.3 if w=='主力' else .6))+.3*clip(q/s[4]/m))
        o.append(100*z)
    return [c,sum(o)/3,*o]
SC=sorted(map(score,d['stocks']),key=lambda x:-x[1]);etf={c:k for k,v in X['etf_in'].items() for c in v}
row=lambda x:[x[0],*map(round,x[1:]),'pick' if x[0] in [p['c'] for p in X['picks']] else etf.get(x[0]) or ('hot' if x[0] in X['hot'] else '')]
ST={'top':[row(x) for x in SC[:15]],'low':[row(x) for x in SC[::-1][:7]],'n':len(SC),'picks':X['picks'],'skip':X['skip']}
md=lambda s:f"{int(s[5:7])}/{int(s[8:])}"
for k,v in {'__DATE__':d['date'].replace('-','/'),'__D3__':'、'.join(map(md,d['days'][-3:])),'__D5__':'、'.join(map(md,d['days'])),'__SD__':md(d['shares_date']),'__VER__':VER,
 '__DATA__':json.dumps({'stocks':d['stocks'],'rank':d['rank'],'st':ST},ensure_ascii=False,separators=(',',':'))}.items(): t=t.replace(k,v)
h=d['date']+'-'+hashlib.sha256(t.encode()).hexdigest()[:10]
(OUT/'index.html').write_text(t.replace('__HASH__',h),'utf8')
(OUT/'version.json').write_text(json.dumps({'v':h}))
sw=(OUT.parent/'daily_tracking/sw.js').read_text('utf8').split('\n',1)[1].replace("daily_tracking-","legal_entity-")
(OUT/'sw.js').write_text(f"const CACHE='legal_entity-{h}';\n"+sw,'utf8')
ic=lambda f,s,p:{'src':f,'sizes':f'{s}x{s}','type':'image/png','purpose':p}
(OUT/'manifest.webmanifest').write_text(json.dumps({'name':'法人主力買賣超看板','short_name':'法人買賣超','description':'上市個股外資、投信、主力買賣超前 20 名','id':'/legal_entity/','start_url':'/legal_entity/?source=pwa','scope':'/legal_entity/','display':'standalone','orientation':'any','lang':'zh-TW','background_color':'#15171a','theme_color':'#15171a','icons':[ic('icon-192.png',192,'any'),ic('icon-512.png',512,'any'),ic('icon-maskable-512.png',512,'maskable')]},ensure_ascii=False,indent=2),'utf8')
def icon(f,s,z=1):
    im=Image.new('RGB',(1024,1024),'#15171a');g=ImageDraw.Draw(im);c=lambda v:512+(v-512)*z
    g.rectangle([c(506),c(190),c(518),c(834)],fill='#a3a9b1')
    for y,l,r in((230,300,150),(400,220,260),(570,130,310),(740,80,200)):
        g.rounded_rectangle([c(490-l),c(y-50),c(490),c(y+50)],16,fill='#26a67a');g.rounded_rectangle([c(534),c(y-50),c(534+r),c(y+50)],16,fill='#ef5350')
    im.resize((s,s),Image.LANCZOS).save(OUT/f)
icon('icon-192.png',192);icon('icon-512.png',512);icon('apple-touch-icon.png',180);icon('icon-maskable-512.png',512,.8)
print(h)
