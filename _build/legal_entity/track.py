"""起漲訊號背後記錄（不顯示在網頁）。由 update.py 在最後呼叫；單獨執行時列出累計結果：python3 _build/legal_entity/track.py
規則固定於 2026-12-29，之後不可依結果調整，否則檢驗失去意義：
 嚴格版 S：成交量≥1000張；收盤在20日均線上，且前3日內曾在均線下（含）或創20日收盤新高；量≥前20日均量1.5倍；當日漲幅≥全市場中位數+2個百分點；
   外資+投信買超≥成交量5%；5日漲幅<15%且離均線<12%；創20日收盤新高；外資+投信5日合計買超。tr=1 表示投信買超也≥成交量5%（主要觀察組）
 W：看板「兩週觀察名單」。
 進場＝次一交易日開盤，出場＝第5、10個交易日收盤，已還原除權息；b＝同日全部上市股（量≥1000張）的平均報酬。lock=1 為次日一字漲停買不到
 track/d/日期.json：{"ex":{代號:除權息參考價/前收盤},"r":{代號:[開,收,量(張),外資,投信(張),是否一字]}}，保留最近45個交易日"""
import json,re,pathlib,sys
H=pathlib.Path(__file__).resolve().parent;R=H/'track';DD=R/'d'
rd=lambda f:json.loads(f.read_text('utf8'));wr=lambda f,o:f.write_text(json.dumps(o,ensure_ascii=False,separators=(',',':')),'utf8')
num=lambda s:float(str(s).replace(',','')) if re.search(r'\d',str(s)) else None
med=lambda L:sorted(L)[len(L)//2] if len(L)%2 else sum(sorted(L)[len(L)//2-1:len(L)//2+1])/2
def exright(curl,a,b):
    for k in range(5):
        try: j=json.loads(curl(f'https://www.twse.com.tw/rwd/zh/exRight/TWT49U?startDate={a.replace("-","")}&endDate={b.replace("-","")}&response=json'))
        except ValueError: continue
        o={}
        for r in j.get('data') or []:
            y,m,d=map(int,re.findall(r'\d+',r[0]));o.setdefault(f'{y+1911}-{m:02d}-{d:02d}',{})[r[1]]=num(r[4])/num(r[3])
        return o
    raise RuntimeError('除權息資料讀不到')
def load():
    F=sorted(DD.glob('*.json'));return [f.stem for f in F],[rd(f) for f in F]
def series(Z,c,i0,i1):
    """i0..i1 的還原收盤與開盤；中間缺資料或有不明跳動回傳 None"""
    C=[];O=[];k=1
    for i in range(i1,i0-1,-1):
        r=Z[i]['r'].get(c)
        if not r or r[1] is None: return None
        C.append(r[1]*k);O.append((r[0] or r[1])*k);k*=Z[i]['ex'].get(c,1)
    C.reverse();O.reverse()
    if any(abs(b/a-1)>.105 for a,b in zip(C,C[1:])): return None
    return O,C
def scan(D,Z,i):
    B={}
    for c,r in Z[i]['r'].items():
        s=series(Z,c,i-20,i)
        if s: B[c]=(s[1],[Z[j]['r'][c][2] for j in range(i-20,i+1)])
    m=med([C[-1]/C[-2]-1 for C,_ in B.values()]);out=[]
    for c,(C,V) in B.items():
        if V[-1]<1000: continue
        ma=lambda k:sum(C[len(C)-20-k:len(C)-k])/20
        # 前3日的均線需要更早的資料，資料不足時視為沒有跌破
        s23=series(Z,c,i-23,i) if i>=23 else None;E=s23[1] if s23 else C
        cross=any(len(E)-20-k>=0 and E[-1-k]<=sum(E[len(E)-20-k:len(E)-k])/20 for k in (1,2,3))
        hi=max(C[:-1]);m20=ma(0);r=Z[i]['r'][c];av=sum(V[:-1])/20
        s5=sum(sum(Z[j]['r'][c][3:5]) for j in range(i-4,i+1))
        if C[-1]>m20 and (cross or C[-1]>hi) and av and V[-1]>=1.5*av and C[-1]/C[-2]-1>=m+.02 and (r[3]+r[4])/V[-1]>=.05 and C[-1]/C[-6]-1<.15 and C[-1]/m20<1.12 and C[-1]>hi and s5>0:
            out.append({'g':'S','d':D[i],'c':c,'px':r[1],'vr':round(V[-1]/av,2),'f':round(r[3]/V[-1],3),'t':round(r[4]/V[-1],3),'tr':int(r[4]/V[-1]>=.05)})
    return out
def ret(Z,c,i,n):
    s=series(Z,c,i,i+n);return s[1][-1]/s[0][1]-1 if s else None
def fill(D,Z,L):
    ix={d:i for i,d in enumerate(D)};bm={}
    for x in L:
        i=ix.get(x['d'])
        if i is None: continue
        if 'lock' not in x and i+1<len(D) and x['c'] in Z[i+1]['r']: x['lock']=Z[i+1]['r'][x['c']][5]
        for n in (5,10):
            if f'r{n}' in x or i+n>=len(D): continue
            if (i,n) not in bm:
                a=[q for c,r in Z[i]['r'].items() if r[2]>=1000 and (q:=ret(Z,c,i,n)) is not None];bm[i,n]=sum(a)/len(a)
            q=ret(Z,x['c'],i,n);x[f'r{n}']=None if q is None else round(q,4);x[f'b{n}']=round(bm[i,n],4)
def run(days,P,T,picks,curl):
    DD.mkdir(parents=True,exist_ok=True);have={f.stem for f in DD.glob('*.json')};new=[k for k,d in enumerate(days) if d not in have or (k==len(days)-2 and '開盤價' in next(iter(P[k].values())))]  # 前一日重寫，採定案的法人資料
    if new:
        if have and min(days)>max(have): raise RuntimeError('記錄中斷超過 5 個交易日，需要補資料')
        ex=exright(curl,min(days),days[-1])
        for k in new:
            Q={}
            for c,p in P[k].items():
                if not re.fullmatch(r'[1-9]\d{3}',c) or c[:2]=='91' or not num(p['收盤價']): continue
                if '開盤價' not in p: raise RuntimeError(f'{days[k]} 沒有開盤價')
                o,h,l,e=(num(p[x]) for x in ('開盤價','最高價','最低價','收盤價'));f,t=T[k].get(c,(0,0))
                Q[c]=[o,e,round((num(p['成交股數']) or 0)/1000),round(f/1000),round(t/1000),int(o==h==l)]
            # 除權息日遇臨時休市時順延：併入上一個檔案日之後、當天以前的資料
            prev=max([d for d in have if d<days[k]]);X={}
            for d,v in ex.items():
                if prev<d<=days[k]: X.update(v)
            wr(DD/f'{days[k]}.json',{'ex':{c:round(v,6) for c,v in X.items() if c in Q},'r':Q});have.add(days[k])
    D,Z=load()
    # 一字漲停：開高低相同且較前一日上漲8%以上
    for i in range(1,len(D)):
        for c,r in Z[i]['r'].items():
            p=Z[i-1]['r'].get(c)
            if r[5] and not (p and r[0]/(p[1]*Z[i]['ex'].get(c,1))-1>.08): r[5]=0
    f=R/'signals.json';L=rd(f) if f.exists() else [];t=days[-1]
    L=[x for x in L if x['d']!=t]+scan(D,Z,len(D)-1)+[{'g':'W','d':t,'c':c} for c in picks]
    for x in L:
        if x['d']==t: x['n']=P[-1][x['c']]['證券名稱'].strip()
    fill(D,Z,L);wr(f,L)
    for d in D[:-45]: (DD/f'{d}.json').unlink()
    n=[x for x in L if x['d']==t and x['g']=='S'];print('起漲記錄：今天嚴格版',len(n),'檔，其中投信組',[x['n'] for x in n if x['tr']],'｜累計',len(L),'筆')
def report():
    L=rd(R/'signals.json');G={'嚴格版＋投信':lambda x:x['g']=='S' and x['tr'],'嚴格版全部':lambda x:x['g']=='S','兩週觀察名單':lambda x:x['g']=='W'}
    print('記錄期間',L[0]['d'],'～',L[-1]['d'])
    for k,g in G.items():
        for n in (5,10):
            a=[x for x in L if g(x) and x.get(f'r{n}') is not None and not x.get('lock')]
            if a: r=[x[f'r{n}'] for x in a];print(f"{k} {n}日 {len(a)}筆/{len({x['d'] for x in a})}天 上漲{sum(q>0 for q in r)/len(r):.0%} 平均{sum(r)/len(r):+.2%} 扣成本{sum(r)/len(r)-.00585:+.2%} 比市場{sum(x[f'r{n}']-x[f'b{n}'] for x in a)/len(a):+.2%}")
            else: print(k,f'{n}日 尚無到期資料')
if __name__=='__main__': report()
