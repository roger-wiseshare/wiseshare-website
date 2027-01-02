"""每日更新：抓證交所官方資料＋主力排行，重算排名與強弱分數，再產生網頁。
用法：python3 _build/legal_entity/update.py [--date YYYY-MM-DD] [--main /tmp/main.txt]
結束代碼：0 成功；3 當天沒有新的交易日資料（不用更新）；4 需要主力資料檔（--main 路徑）；1 資料不合格（不寫任何檔案）
主力資料檔（純文字）：第一行是資料日期 YYYY-MM-DD；接著六段，每段第一行為「買1」「賣1」「買3」「賣3」「買5」「賣5」，
其後每列「名次,代號,收盤價,買賣超張數」，照網頁順序含 ETF，名次從 1 開始連續，至少 40 列；個股（不含 ETF）不足 30 檔時要讀到第 50 列，不加千分位"""
import json,re,sys,time,subprocess,pathlib,datetime as dt
H=pathlib.Path(__file__).resolve().parent;sys.path.insert(0,str(H));sys.dont_write_bytecode=True
from score import score,nets,WHO
UA='Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36'
def curl(u,enc='utf-8',tries=3):
    for k in range(tries):
        r=subprocess.run(['curl','-sSL','--fail','-m','60','-A',UA,u],capture_output=True);time.sleep(2+3*k)
        if r.returncode==0 and r.stdout: return r.stdout.decode(enc,'replace')
    raise RuntimeError(f'讀取失敗 {u}：{r.stderr.decode()[:200]}')
CA=H/'cache';CA.mkdir(exist_ok=True)
def tw(path,day):
    # 每個交易日讀成功後存精簡檔，之後不必重抓（證交所連續讀取容易被擋）
    KEEP={'afterTrading/MI_INDEX':['證券代號','證券名稱','成交股數','收盤價','開盤價','最高價','最低價'],'fund/T86':['證券代號','外陸資買賣超股數(不含外資自營商)','投信買賣超股數'],'fund/MI_QFIIS':['證券代號','發行股數']}
    k=path.split('?')[0];f=CA/f"{day}_{k.split('/')[1]}.json"
    # 法人資料當天傍晚後仍會更正：當天抓的只算暫存（T86p，限當天21:30後），隔天會重抓一次定案
    nt=dt.datetime.now(dt.timezone.utc)+dt.timedelta(hours=8);prov=k=='fund/T86' and day==nt.date()
    if prov: f=CA/f'{day}_T86p.json'
    if f.exists(): return [dict(zip(KEEP[k],r)) for r in json.loads(f.read_text('utf8'))]
    R=_tw(path,day)
    if R and not (prov and nt.time()<dt.time(21,30)): f.write_text(json.dumps([[str(r[x]).strip() for x in KEEP[k]] for r in R],ensure_ascii=False,separators=(',',':')),'utf8')
    time.sleep(4);return R
def _tw(path,day):
    for k in range(8):  # 證交所偶爾回傳非 JSON 的忙碌頁，等一下再試
        t=curl(f'https://www.twse.com.tw/rwd/zh/{path}&date={day:%Y%m%d}&response=json')
        try: j=json.loads(t);break
        except ValueError: print('證交所回傳非 JSON，重試',k+1,repr(t[:80]));time.sleep(10+8*k)
    else: die(f'證交所 {path} {day} 連續八次回傳非 JSON')
    if j.get('stat')!='OK' or j.get('date')!=f'{day:%Y%m%d}': return None
    t=j if 'fields' in j else next((x for x in j['tables'] if '證券代號' in x.get('fields',[])),None)
    if not t or len(t['data'])<900: return None
    return [dict(zip(t['fields'],r)) for r in t['data']]
num=lambda s:float(str(s).replace(',','')) if re.search(r'\d',str(s)) else None
ok=lambda c:bool(re.fullmatch(r'[1-9]\d{3}',c))
def die(m,code=1): print('✗',m);sys.exit(code)
now=dt.datetime.now(dt.timezone.utc)+dt.timedelta(hours=8)
end=dt.date.fromisoformat(sys.argv[sys.argv.index('--date')+1]) if '--date' in sys.argv else now.date()
# 1. 最近五個交易日的成交量與收盤
days=[];x=end
while len(days)<5:
    if (end-x).days>25: die('25 天內找不到五個交易日')
    if x.weekday()<5:
        r=tw('afterTrading/MI_INDEX?type=ALLBUT0999',x)
        if r: days.append((x,r))
        elif x==end: print(f'{x} 沒有收盤資料（休市或尚未公布）');sys.exit(3)
    elif x==end: print(f'{x} 是週末');sys.exit(3)
    x-=dt.timedelta(1)
days.reverse();D=[d for d,_ in days];iso=[d.isoformat() for d in D];print('交易日',iso)
P=[{r['證券代號'].strip():r for r in rows} for _,rows in days]
vol=lambda c,n:sum((num(p[c]['成交股數']) or 0) if c in p else 0 for p in P[-n:])/1000
closes=lambda c:[num(p[c]['收盤價']) for p in P if c in p and num(p[c]['收盤價'])]
# 2. 外資（不含外資自營商）、投信
T=[]
for d in D:
    r=tw('fund/T86?selectType=ALLBUT0999',d)
    if not r: die(f'{d} 三大法人資料尚未公布或讀不到')
    T.append({q['證券代號'].strip():(num(q['外陸資買賣超股數(不含外資自營商)']),num(q['投信買賣超股數'])) for q in r})
both=lambda c,n:int(sum(sum(t.get(c,(0,0))) for t in T[-n:])/1000)
flow=lambda w,c,n:int(sum(t.get(c,(0,0))[w] for t in T[-n:])/1000)
# 3. 發行股數：取最近一個可查的日期
sh=None
for d in reversed(D):
    r=tw('fund/MI_QFIIS?selectType=ALLBUT0999',d)
    if r: sh={q['證券代號'].strip():num(q['發行股數']) for q in r};sd=d;break
if not sh: die('讀不到發行股數')
# 4. 主力：依序直接讀永豐金、富邦（同一套嘉實系統、同一份資料），都讀不到才用 --main 資料檔
MAJOR=(('永豐金','https://stockchannelnew.sinotrade.com.tw'),('富邦','https://fubon-ebrokerdj.fbs.com.tw'))
def major(host):
    M={'date':iso[-1]}
    for side,p in (('買','F'),('賣','FA')):
        for n in (1,3,5):
            h=curl(f'{host}/z/zg/zg_{p}_0_{n}.djhtm','big5',1).replace('&nbsp;',' ')
            if f'日期：{D[-1]:%m/%d}' not in h: raise RuntimeError(f'{side}{n} 資料日期不是 {D[-1]:%m/%d}')
            L=[]
            for tr in re.findall(r'<tr[^>]*>(.*?)</tr>',h,re.S|re.I):
                m=re.search(r"GenLink2stk\('(?:AS)?(\w+)'",tr) or re.search(r"Link2Stk\('(\w+)'",tr);q=re.findall(r'<td[^>]*>\s*([-+\d,.%\s]+?)\s*</td>',tr)
                if m and len(q)>=5: L.append([m[1],num(q[1]),abs(int(num(q[-1])))])
            if len(L)<40: raise RuntimeError(f'{side}{n} 頁面解析不完整，只有 {len(L)} 列')
            M[f'{side}{n}']=L
    return M
def readmain(f):
    t=[x.strip() for x in pathlib.Path(f).read_text('utf8').splitlines() if x.strip()];M={'date':t[0]};k=None
    for x in t[1:]:
        if x in ('買1','賣1','買3','賣3','買5','賣5'): k=x;M[k]=[];continue
        r,c,cl,q=x.split(',')
        if int(r)!=len(M[k])+1: die(f'主力{k} 名次不連續：{x}')
        M[k].append([c,float(cl),abs(int(q))])
    return M
M=None
for w,host in MAJOR:
    try: M=major(host);print('主力：直接讀取',w);break
    except Exception as e: print(f'主力無法直接讀取{w}：',str(e)[:160])
if not M:
    if '--main' not in sys.argv: print(f'需要 {iso[-1]} 的主力資料檔');sys.exit(4)
    M=readmain(sys.argv[sys.argv.index('--main')+1])
    if M['date']!=iso[-1]: die(f"主力資料檔日期 {M['date']} 不是 {iso[-1]}")
TOP=30  # 每份名單的檔數；主力只公布 50 列（含 ETF），個股可能不足 30 檔
err=[]
for side in '買賣':
    for n in (1,3,5):
        k=f'{side}{n}';L=M.get(k,[])
        if len(L)<40: err.append(f'主力{k} 只有 {len(L)} 列')
        if len(L)<50 and sum(ok(r[0]) for r in L)<TOP: err.append(f'主力{k} 只有 {len(L)} 列且個股不足 {TOP} 檔，請補讀到 50 列')
        if any(a[2]<b[2] for a,b in zip(L,L[1:])): err.append(f'主力{k} 張數沒有由大到小')
        if len({r[0] for r in L})!=len(L): err.append(f'主力{k} 代號重複')
        for c,cl,q in L:
            if c not in P[-1]: err.append(f'主力{k} {c} 不在證交所名單')
            elif num(P[-1][c]['收盤價']) and abs(num(P[-1][c]['收盤價'])-float(cl))>.011: err.append(f"主力{k} {c} 收盤 {cl} 與證交所 {P[-1][c]['收盤價']} 不符")
            elif q>vol(c,n): err.append(f'主力{k} {c} 買賣超大於成交量')
if err: [print('✗',e) for e in err[:30]];sys.exit(1)
# 5. 前 TOP 名；外投＝外資＋投信
allc=[c for c in P[-1] if ok(c) and sh.get(c) and vol(c,5)>0];R={}
for n in (1,3,5):
    for wi,w in enumerate(('外資','投信','外投')):
        L=sorted(((c,flow(wi,c,n) if wi<2 else both(c,n)) for c in allc),key=lambda z:-z[1])
        R[f'{w}買{n}']=[[c,q] for c,q in L[:TOP] if q>0];R[f'{w}賣{n}']=[[c,-q] for c,q in L[::-1][:TOP] if q<0]
    for s in '買賣': R[f'主力{s}{n}']=[[c,q] for c,_,q in M[f'{s}{n}'] if ok(c) and sh.get(c)][:TOP]
for k,L in R.items():
    if len(L)<12: err.append(f'{k} 只有 {len(L)} 檔')
    for c,q in L:
        if q>vol(c,int(k[3])): err.append(f'{k} {c} 買賣超大於成交量')
if err: [print('✗',e) for e in err[:30]];sys.exit(1)
# 外資與投信同步買超／賣超：從全部上市個股挑兩者同方向者，依合計張數取前 TOP 名
SY={}
for n in (1,3,5):
    L=[(c,flow(0,c,n),flow(1,c,n)) for c in allc]
    SY[f'買{n}']=sorted([list(x) for x in L if x[1]>0 and x[2]>0],key=lambda z:-z[1]-z[2]);SY[f'賣{n}']=sorted([[x[0],-x[1],-x[2]] for x in L if x[1]<0 and x[2]<0],key=lambda z:-z[1]-z[2])
SN={k:len(v) for k,v in SY.items()};SY={k:v[:TOP] for k,v in SY.items()}
U=sorted({c for L in R.values() for c,_ in L}|{x[0] for L in SY.values() for x in L})
ma=lambda c:[next((q for a,_,q in M[f'買{n}'] if a==c),0)-next((q for a,_,q in M[f'賣{n}'] if a==c),0) or None for n in (1,3,5)]
data={'date':iso[-1],'days':iso,'shares_date':sd.isoformat(),'stocks':{c:[P[-1][c]['證券名稱'].strip(),*[max(1,round(vol(c,n))) for n in (1,3,5)],round(sh[c]/1000)] for c in U},'rank':R,'sync':SY,'sync_n':SN}
etf=[e for e in json.loads((H/'etf.json').read_text('utf8'))['list'] if e['until']>=iso[0]]
X={'extra':{'外資':{c:[flow(0,c,n) for n in (1,3,5)] for c in U},'投信':{c:[flow(1,c,n) for n in (1,3,5)] for c in U},'主力':{c:ma(c) for c in U}},'etf_in':{e['etf']:e['codes'] for e in etf}}
# 6. 觀察名單（規則固定，不人工挑選）
SC=sorted((score(data,X,c) for c in U),key=lambda z:-z[1]);tag={c:e['etf'] for e in etf for c in e['codes']}
name=lambda c:data['stocks'][c][0];chg=lambda c:(closes(c)[-1]/closes(c)[0]-1)*100
def why(L):
    b=[w for w,q in L if q[2]>0];v=[w for w,q in L if q[2]<0];t=[w for w,q in L if q[2]>0 and q[0]<0]
    return f"近五日{'、'.join(b)}買超"+(f"，{'、'.join(v)}賣超" if v else '')+(f"；但最近一日{'、'.join(t)}轉為賣超" if t else '')+'。'
X['hot']=[z[0] for z in SC[:15] if chg(z[0])>=15];picks=[]
for c,s,f,t,m in SC:
    F,T_,Z=(nets(data,X,w,c) for w in WHO)
    if len(picks)==4 or s<15: break
    if c in tag or c in X['hot'] or m<=0 or Z[0]<0 or max(f,t)<=0: continue
    lv='優先' if min(f,t)>-15 and F[0]+T_[0]>0 and F[2]+T_[2]>0 else '次要'
    pc=lambda q:' → '.join(f'{q[i]/data["stocks"][c][i+1]*100:.0f}%' for i in (2,1,0))
    picks.append({'c':c,'lv':lv,'close':f'{closes(c)[-1]:,.2f}','ref':f'{min(closes(c)):,.2f}','flow':f'外資 {pc(F)}；投信 {pc(T_)}；主力 {pc(Z)}',
     'why':f'股價 {D[0].month}/{D[0].day} 至 {D[-1].month}/{D[-1].day} {"上漲" if chg(c)>=0 else "下跌"} {abs(chg(c)):.1f}%。'+why([('外資',F),('投信',T_),('主力',Z)])})
X['picks']=picks;top=[z[0] for z in SC[:15]];J='、'.join;nc=lambda c:f'{name(c)}（{c}）';sk=[]
for e in etf:
    a=[nc(c) for c in top if tag.get(c)==e['etf']]
    if a: sk.append([J(a),f"{e['etf']} 新成分股，換股過渡期到 {int(e['until'][5:7])}/{int(e['until'][8:])}，買盤可能是被動換股。"])
a=[c for c in X['hot'] if c not in tag]
if a: sk.append([J(map(nc,a)),'股價五個交易日已漲 '+J(f'{chg(c):.1f}%' for c in a)+'，短線過熱。'])
sk.append([J(nc(z[0]) for z in SC[::-1][:3]),'籌碼分數最低的三檔。']);X['skip']=sk;X['links']=[e['src'] for e in etf]
# 7. 寫檔、留存歷史（供日後檢驗分數是否有效）、產生網頁
W=lambda f,o:f.write_text(json.dumps(o,ensure_ascii=False,separators=(',',':')),'utf8')
W(H/'data.json',data);W(H/'strength.json',X);(H/'history').mkdir(exist_ok=True)
W(H/'history'/f'{iso[-1]}.json',{'picks':[p['c'] for p in picks],'scores':[[z[0],round(z[1],1),closes(z[0])[-1]] for z in SC]})
try:  # 大盤強弱指標：失敗不影響個股看板，網頁沿用上次結果並標示其日期
    if '--date' not in sys.argv: import market;market.run(iso[-1],limit=180)
except Exception as e: print('⚠ 大盤強弱指標沒有更新（不影響看板）：',repr(e)[:200])
subprocess.run([sys.executable,str(H/'build.py')],check=True)
for f in CA.glob('*.json'):
    if f.name[:10]<iso[0]: f.unlink()
print('發行股數日期',sd,'｜檔數',len(U));print('觀察名單',[(name(p['c']),p['lv'],p['flow'],p['why']) for p in picks]);print('最強',[(name(z[0]),round(z[1])) for z in SC[:12]]);print('最弱',[(name(z[0]),round(z[1])) for z in SC[::-1][:7]])
# 8. 起漲訊號背後記錄（不影響網頁）
if '--date' not in sys.argv:
    try:
        import track
        track.run(iso,P,T,[p['c'] for p in picks],curl)
    except Exception as e: print('⚠ 起漲記錄沒有更新（不影響看板）：',repr(e)[:200])
