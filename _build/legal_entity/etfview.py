"""ETF 成分股分析：四檔 ETF 的成分股、出現次數，以及外資、投信、主力買賣超。由 update.py 呼叫。
外資、投信、成交量：上市用證交所；上櫃用 Yahoo 股市逐日資料。主力 1 日：Yahoo 股市逐檔；主力 3、5 日：富邦前 50 名，未進榜為 null。"""
import json,re,subprocess,time,pathlib
H=pathlib.Path(__file__).resolve().parent
UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
n=lambda s:float(s.replace(',',''))
def page(c,p):
    for k in range(3):
        r=subprocess.run(['curl','-sSL','--fail','-m','40','-A',UA,f'https://tw.stock.yahoo.com/quote/{c}/{p}'],capture_output=True);time.sleep(.7+3*k)
        if r.returncode==0: return r.stdout.decode('utf8','replace')
    return ''
def text(s):
    s=re.sub(r'<script.*?</script>|<style.*?</style>','',s,flags=re.S);return re.sub(r'(\|\s*)+','|',re.sub(r'<[^>]+>','|',s))
def major(c,day):
    m=re.search(r'主力進出\|資料時間：\|([\d/]+)\|主力買賣超\(張\)\|(-?[\d,]+)\|',text(page(c,'broker-trading')))
    return int(n(m[2])) if m and m[1]==day.replace('-','/') else None
def otc(c,days):
    t=text(page(c+'.TWO','institutional-trading'));R={}
    for m in re.finditer(r'(20\d\d/\d\d/\d\d)\|(-?[\d,]+)\|(-?[\d,]+)\|(-?[\d,]+)\|(-?[\d,]+)\|[-\d.%]+\|[-\d.%]+\|([\d,]+)\|',t): R[m[1].replace('/','-')]=[int(n(m[i])) for i in (2,3,6)]
    nm=re.search(r'\|([^|]+)\|'+c+r'\|',t);s=re.search(r'已發行普通股數\|([\d,]+)',text(page(c+'.TWO','profile')))
    if any(d not in R for d in days) or not nm or not s: return None
    return nm[1].strip(),[R[d] for d in days],round(n(s[1])/1000)
def make(days,P,sh,vol,flow,M=None):
    G=json.loads((H/'etf_holdings.json').read_text('utf8'));E={}
    for e,v in G['etf'].items():
        c=[x for x in v['weight'] if x not in v['out']]
        if len(c)!=v['n']: raise RuntimeError(f'{e} 成分股 {len(c)} 檔，應為 {v["n"]} 檔')
        E[e]=c
    S={};miss=[]
    for c in sorted({c for L in E.values() for c in L}):
        lst=c in P[-1]
        if lst: nm=P[-1][c]['證券名稱'].strip();v=[max(1,round(vol(c,k))) for k in (1,3,5)];q=[[flow(w,c,k) for k in (1,3,5)] for w in (0,1)];i=round(sh.get(c,0)/1000)
        else:
            o=otc(c,days)
            if not o: miss.append(c);continue
            nm,r,i=o;s=lambda j,k:sum(x[j] for x in r[-k:]);v=[max(1,s(2,k)) for k in (1,3,5)];q=[[s(j,k) for k in (1,3,5)] for j in (0,1)]
        z=[major(c+('.TW' if lst else '.TWO'),days[-1]),None,None]
        if M:
            for j,k in enumerate((1,3,5)):
                f=next((a[2] for a in M[f'買{k}'] if a[0]==c),None);g=next((-a[2] for a in M[f'賣{k}'] if a[0]==c),None)
                if z[j] is None: z[j]=f if f is not None else g
        S[c]=[nm,v,i,*q,z,[e for e in E if c in E[e]],0 if lst else 1]
    if miss: raise RuntimeError('上櫃成分股資料讀不到或日期不符：'+'、'.join(miss))
    k=sum(x[5][0] is None for x in S.values())
    print('ETF 成分股',len(S),'檔；主力 1 日缺',k,'檔')
    (H/'etfview.json').write_text(json.dumps({'date':days[-1],'days':days,'hold':G['date'],'etf':{e:[G['etf'][e]['name'],len(E[e]),G['etf'][e]['out']] for e in E},'s':S},ensure_ascii=False,separators=(',',':')),'utf8')
