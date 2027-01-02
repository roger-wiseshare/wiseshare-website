"""大盤強弱指標：11 項各評 0～10 分，依權重加總成 0～10 分。由 update.py 呼叫；也可單獨執行 python3 _build/legal_entity/market.py
日資料自動抓證交所；月資料讀 macro.json（過期就不計分，權重由其他項目分攤）。狀態與結果存 cache/market.json，讀到一項存一項，失敗可重跑接續。
權重＝（領先性×2＋實證＋時效）÷ 全部合計，每項 0～3 分：
 領先性：3 官方領先指標或前瞻調查；2 市場上常用的先行訊號；1 同時反映現況
 實證：2014～2026 年月底值與後 60 個交易日指數報酬的等級相關，絕對值 0.15 以上 3、0.10 以上 2、0.05 以上 1；前後兩段方向相反者最高 1；樣本不足 60 筆為 0；月資料沒有自行檢驗，官方編製的領先指標給 1，其餘 0
 時效：每日更新 3；每月更新 1"""
import json,re,sys,time,subprocess,pathlib,datetime as dt
H=pathlib.Path(__file__).resolve().parent;CA=H/'cache';ST=CA/'market.json'
UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
num=lambda s:float(str(s).replace(',','')) if re.search(r'\d',str(s)) else None
# 代號：名稱, 類別, 領先性, 實證, 時效
IND={'macd':('週線 MACD 柱狀體','趨勢',2,1,3),'ma60':('季線乖離','趨勢',1,1,3),'ma240':('年線乖離','趨勢',1,1,3),'adl':('騰落（20 日）','趨勢',2,0,3),
 'lead':('景氣領先指標','總經',3,1,1),'pmi':('製造業未來六個月展望','總經',3,0,1),'money':('M1B 減 M2 年增率','總經',2,0,1),'signal':('景氣對策信號','總經',1,0,1),
 'foreign':('外資買賣超（20 日）','籌碼',2,0,3),'margin':('融資維持率','籌碼',1,0,3),'value':('大盤估值','估值',1,0,3)}
# 上市公司整體股價淨值比、本益比，2016～2026 年 44 個季底（由證交所個股資料加權計算），供算百分位
PBQ=[1.45,1.47,1.51,1.51,1.59,1.61,1.61,1.65,1.66,1.66,1.69,1.73,1.75,1.76,1.76,1.78,1.79,1.81,1.82,1.82,1.87,1.9,1.96,2.01,2.07,2.14,2.18,2.24,2.25,2.26,2.3,2.36,2.39,2.39,2.42,2.47,2.51,2.61,2.92,3.06,3.2,3.21,4.19,4.48]
PEQ=[10.1,10.3,11.4,12.4,12.8,13.6,14.0,14.2,14.3,14.5,14.6,14.6,14.9,15.1,15.1,15.2,15.2,15.2,15.2,15.3,15.4,15.6,15.7,16.6,16.7,17.1,17.8,18.2,18.5,18.7,18.7,19.0,20.0,20.5,20.7,21.0,21.2,21.3,22.3,22.5,23.2,23.6,25.7,30.8]
ANC={'macd':(-.89,1.06),'ma60':(-3.21,6.51),'ma240':(-7.42,21.43)}  # 上下限：2014～2026 年月底值的第 10 與第 90 百分位
clip=lambda x:max(0.,min(10.,x));lin=lambda x,a,b:clip((x-a)/(b-a)*10)
def pw(x,P):
    if x<=P[0][0]: return P[0][1]
    for (a,p),(b,q) in zip(P,P[1:]):
        if x<=b: return p+(q-p)*(x-a)/(b-a)
    return P[-1][1]
LIM=[None]  # 抓取期限（秒），由 run 設定，避免證交所忙碌時拖住每日看板
def get(p):
    for k in range(4):
        if LIM[0] and time.time()>LIM[0]: raise RuntimeError('超過抓取時間上限，沿用舊資料')
        r=subprocess.run(['curl','-sS','-m','40','-A',UA,f'https://www.twse.com.tw/rwd/zh/{p}&response=json'],capture_output=True);time.sleep(4)
        try: return json.loads(r.stdout)
        except ValueError: time.sleep(12+12*k)
    raise RuntimeError(f'證交所讀不到 {p}')
def run(day=None,limit=None):
    LIM[0]=time.time()+limit if limit else None
    S=json.loads(ST.read_text('utf8')) if ST.exists() else {}
    for k in ('idx','ad','ff','mm','pv','hist'): S.setdefault(k,{})
    save=lambda:ST.write_text(json.dumps(S,ensure_ascii=False,separators=(',',':')),'utf8');warn=[]
    def tr(nm,f):
        try: f();save()
        except Exception as e: warn.append(nm);print(f'⚠ 大盤指標 {nm} 沒有更新：',repr(e)[:150])
    now=dt.datetime.now(dt.timezone.utc)+dt.timedelta(hours=8);end=dt.date.fromisoformat(day) if day else now.date()
    def idx(m):
        for r in get(f'afterTrading/FMTQIK?date={m}01').get('data',[]):
            y,mo,d=r[0].split('/');S['idx'][f'{int(y)+1911}-{mo}-{d}']=[num(r[4]),num(r[2])]
    def allidx():
        a=dt.date.fromisoformat(max(S['idx'])) if S['idx'] else end-dt.timedelta(1100)
        y,m=a.year,a.month
        while (y,m)<=(end.year,end.month): idx(f'{y}{m:02d}');save();y,m=(y+1,1) if m==12 else (y,m+1)
    tr('指數',allidx)
    D=[d for d in sorted(S['idx']) if d<=end.isoformat()];last=D[-1];L20=D[-20:];C=[S['idx'][d][0] for d in D]
    def ad(d):
        for t in get(f"afterTrading/MI_INDEX?type=MS&date={d.replace('-','')}").get('tables',[]):
            if '漲跌證券數' in (t.get('title') or ''):
                g=lambda r:int(num(r[2].split('(')[0]));S['ad'][d]=[g(t['data'][0]),g(t['data'][1])];return
        raise RuntimeError('沒有漲跌家數')
    def ff(d):
        for r in get(f"fund/BFI82U?type=day&dayDate={d.replace('-','')}").get('data',[]):
            if r[0].startswith('外資及陸資'): S['ff'][d]=num(r[3]);return
        raise RuntimeError('沒有法人金額')
    for d in L20:
        if d not in S['ad']: tr(f'騰落 {d}',lambda:ad(d))
        if d not in S['ff']: tr(f'外資 {d}',lambda:ff(d))
    def rd(n): return json.loads((CA/f'{last}_{n}.json').read_text('utf8'))
    def mm():
        px={r[0]:num(r[3]) for r in rd('MI_INDEX')};v=a=0
        for t in get(f"marginTrading/MI_MARGN?selectType=ALL&date={last.replace('-','')}").get('tables',[]):
            for r in t.get('data') or []:
                if r[0].startswith('融資金額'): a=num(r[5])*1000
                elif len(r)>10 and px.get(r[0].strip()): v+=(num(r[6]) or 0)*1000*px[r[0].strip()]
        if not a or not .8<v/a<3: raise RuntimeError('融資資料尚未公布或不完整')
        S['mm'][last]=round(v/a,4)
    def pv():
        px={r[0]:num(r[3]) for r in rd('MI_INDEX')};sh={r[0]:num(r[1]) for r in json.loads(sorted(CA.glob('*_MI_QFIIS.json'))[-1].read_text('utf8'))}
        j=get(f"afterTrading/BWIBBU_d?selectType=ALL&date={last.replace('-','')}");F=j['fields'];b,e=F.index('股價淨值比'),F.index('本益比');k1=k2=bv=ni=n=0
        for r in j['data']:
            c=r[0].strip();p,q=num(r[b]),num(r[e])
            if px.get(c) and sh.get(c) and p:
                k=px[c]*sh[c];k1+=k;bv+=k/p;n+=1
                if q: k2+=k;ni+=k/q
        if n<800: raise RuntimeError('估值資料不完整')
        S['pv'][last]=[round(k1/bv,3),round(k1/ni,2)]
    if last not in S['mm']: tr('融資維持率',mm)
    if last not in S['pv']: tr('估值',pv)
    # 評分
    POS=[]  # 位置說明：名稱, 數值文字, 偏高線文字, 是否偏高；只供參考，不影響分數
    O={};ma=lambda n:sum(C[-n:])/n;md=lambda s:f'{int(s[5:7])}/{int(s[8:])}'
    def put(k,s,val,why,date,src=None): O[k]={'s':round(s,1),'v':val,'w':why,'d':date,'src':src}
    w=[];k0=None
    for d,c in zip(D,C):
        k=dt.date.fromisoformat(d).isocalendar()[:2]
        if k==k0: w[-1]=c
        else: w.append(c);k0=k
    a=b=w[0];s=0
    for x in w: a+=(x-a)*2/13;b+=(x-b)*2/27;df=a-b;s+=(df-s)*2/10
    h=(df-s)/w[-1]*100;ok240=len(C)>=240
    if len(w)>=100: put('macd',lin(h,*ANC['macd']),f'{h:+.2f}%','柱狀體（DIF 減訊號線）佔指數比率，'+('動能轉強' if h>0 else '動能偏弱')+'。',md(last))
    for k,n,nm in (('ma60',60,'季線'),('ma240',240,'年線')):
        if len(C)>=n: z=(C[-1]/ma(n)-1)*100;put(k,lin(z,*ANC[k]),f'{z:+.1f}%',f"指數 {C[-1]:,.0f} 在{nm} {ma(n):,.0f} {'之上' if z>0 else '之下'}。",md(last))
    A=[S['ad'][d] for d in L20 if d in S['ad']]
    if len(A)>=18 and last in S['ad']:
        u,v=map(sum,zip(*A));z=(u-v)/(u+v)*100;put('adl',lin(z,-15,15),f'{z:+.1f}%',f'近 20 日上漲 {u:,} 家次、下跌 {v:,} 家次。',md(last))
    if len(C)>=240: z=(C[-1]/ma(240)-1)*100;POS.append(['年線乖離',f'{z:+.1f}%',f"{ANC['ma240'][1]:+.1f}%",z>=ANC['ma240'][1]])
    F=[d for d in L20 if d in S['ff']]
    if len(F)>=18 and last in S['ff']:
        q=sum(S['ff'][d] for d in F);z=q/sum(S['idx'][d][1] for d in F)*100;put('foreign',lin(z,-4.5,3.3),f'{z:+.2f}%',f"近 20 日{'買超' if q>0 else '賣超'} {abs(q)/1e8:,.0f} 億元，佔成交金額比率。",md(last))
    fresh=lambda X:max((d for d in X if d in D[-5:]),default=None)
    d=fresh(S['mm'])
    if d: z=S['mm'][d]*100;POS.append(['融資維持率',f'{z:.0f}%','180%',z>=180]);put('margin',pw(z,[(130,5),(140,2),(160,5),(170,7),(180,6),(200,2)]),f'{z:.0f}%','上市融資股票市值 ÷ 融資金額（自行估算）。'+('槓桿過熱。' if z>=180 else '水位正常。' if z>=160 else '低於 2016 年以來中位數約 166%，安全邊際較薄。'),md(d))
    d=fresh(S['pv'])
    if d:
        p,e=S['pv'][d];pc=lambda x,Q:sum(q<=x for q in Q)/len(Q);a,b=pc(p,PBQ),pc(e,PEQ);POS.append(['估值百分位',f'{(a+b)*50:.0f}%','90%',(a+b)/2>=.9]);put('value',10*(1-(a+b)/2),f'{p:.2f} 倍',f'股價淨值比 {p:.2f} 倍，在 2016 年以來第 {a*100:.0f} 百分位；本益比 {e:.1f} 倍，第 {b*100:.0f} 百分位。越貴分數越低。',md(d))
    M=json.loads((H/'macro.json').read_text('utf8'));t=end.isoformat();live=lambda k:M[k]['until']>=t and M[k]['pub']<=t
    if live('lead'): x=M['lead'];put('lead',clip(lin(x['chg'],-.6,.6)+(1 if x['streak']>=3 else -1 if x['streak']<=-3 else 0)),f"{x['chg']:+.2f}%",f"不含趨勢指數 {x['index']}，月變動，連 {abs(x['streak'])} 個月{'上升' if x['streak']>0 else '下滑'}。",x['period'],x['src'])
    if live('signal'): x=M['signal'];g=x['score']-x['prev'];put('signal',clip(lin(x['score'],9,45)+(1 if g>=3 else -1 if g<=-3 else 0)),f"{x['score']} 分",f"{x['light']}，較上月 {g:+d} 分。反映現況，領先性低。",x['period'],x['src'])
    if live('pmi'): x=M['pmi'];put('pmi',clip(lin(x['outlook'],40,60)+(1.5 if x['chg']>=5 else -1.5 if x['chg']<=-5 else 0)),f"{x['outlook']:.1f}",f"較上月 {x['chg']:+.1f} 點；50 以上代表看好。同月製造業 PMI {x['pmi']}。",x['period'],x['src'])
    if live('money'): x=M['money'];g=x['m1b']-x['m2'];put('money',lin(g,-3,3),f'{g:+.2f} 點',f"M1B {x['m1b']:.2f}%、M2 {x['m2']:.2f}%，"+('黃金交叉' if g>0 else '死亡交叉')+'。',x['period'],x['src'])
    pt={k:v[2]*2+v[3]+v[4] for k,v in IND.items()};T=sum(pt.values());cov=sum(pt[k] for k in O);rows=[]
    for k,v in IND.items():
        o=O.get(k);rows.append({'k':k,'n':v[0],'g':v[1],'p':list(v[2:]),'bw':round(pt[k]/T*100,1),**({'ew':round(pt[k]/cov*100,1),'c':round(o['s']*pt[k]/cov,2),**o} if o else {})})
    tot=round(sum(O[k]['s']*pt[k] for k in O)/cov,1) if cov/T>=.6 else None
    G=[[g,round(sum(O[k]['s']*pt[k] for k in O if IND[k][1]==g)/c,1),round(c/cov*100,1)] for g in ('總經','趨勢','籌碼','估值') if (c:=sum(pt[k] for k in O if IND[k][1]==g))]
    if tot is not None: S['hist'][last]=tot
    p=[d for d in sorted(S['hist']) if d<last]
    S['out']={'date':last,'close':C[-1],'total':tot,'prev':[p[-1],S['hist'][p[-1]]] if p else None,'hist':[[d,S['hist'][d]] for d in sorted(S['hist'])[-60:]],'cov':round(cov/T*100),'groups':G,'pos':POS,'rows':rows}
    for d in sorted(S['idx'])[:-800]: del S['idx'][d]
    for k in ('ad','ff','mm','pv'):
        for d in sorted(S[k])[:-70]: del S[k][d]
    save();print(f"大盤強弱 {last}：{tot} 分，涵蓋權重 {S['out']['cov']}%",'｜',[(r['n'],r.get('s'),r.get('v')) for r in rows]);return S['out']
if __name__=='__main__': run(sys.argv[1] if len(sys.argv)>1 else None)
