"""產生 daily_tracking/：讀 data.json，驗證後輸出 index.html、sw.js 與 version.json。
用法：python3 _build/daily_tracking/build.py（資料不合格會列出問題並以代碼 1 結束，不寫任何檔案）"""
import json,re,sys,html,hashlib,datetime as dt,pathlib
here=pathlib.Path(__file__).parent; out=here.parent.parent/'daily_tracking'
raw=(here/'data.json').read_text(encoding='utf-8'); D=json.loads(raw); err=[]
TW,US=D['watch']['tw'],D['watch']['us']
KP=['加權指數','外資現貨','外資台指期','新台幣兌美元','道瓊','標普 500','納斯達克','費城半導體','.VIX','美元指數','西德州原油','美國十年期公債']
def need(ok,msg):
    if not ok: err.append(msg)
need(all(1<=len(a)<=25 and len(set(a))==len(a) for a in(TW,US)),'追蹤清單須為 1～25 檔且不可重複')
need([x['code'] for x in D['tw']]==TW,'台股代號或順序不符'); need([x['code'] for x in D['us']]==US,'美股代號或順序不符')
dd={k:dt.date.fromisoformat(D[k]) for k in('tw_date','us_date','checked','next_session')}
today=(dt.datetime.now(dt.timezone.utc)+dt.timedelta(hours=8)).date()
need(0<=(today-dd['checked']).days<=1,'checked 必須是今天（台北時間）')
for k in('tw_date','us_date'): need(0<=(dd['checked']-dd[k]).days<=12 and dd[k].weekday()<5,f'{k} 過舊或不是交易日')
need(dd['next_session']>dd['tw_date'] and dd['next_session'].weekday()<5,'next_session 不合理')
for x in D['tw']+D['us']:
    try: need(float(x['close'].replace(',',''))>0,x['code']+' 收盤價錯誤')
    except ValueError: err.append(x['code']+' 收盤價不是數字')
    need(isinstance(x['pct'],(int,float)) and abs(x['pct'])<=(10.1 if x['code'] in TW else 40),x['code']+' 漲跌幅異常')
for x in D['tw']:
    c=float(x['close'].replace(',','')); p=float(x['pts'].replace(',','')); need(abs(p/(c-p)*100-x['pct'])<0.06,x['code']+' 漲跌點數與漲跌幅不一致')
    for k in('foreign','trust','dealer','brokers','view','target'): need(x[k],x['code']+' 缺 '+k)
need(len(D['kpis'])==12 and all(k['label'].startswith(p) and k['value'] and k['note'] for k,p in zip(D['kpis'],KP)),'kpis 須為 12 項且順序固定')
need(len(D['brief'])==5 and D['sources'],'brief 或 sources 數量不符')
need(all(s['u'].startswith('https://') for s in D['sources']),'來源網址須為 https')
EP=json.loads((here/'eps.json').read_text(encoding='utf-8'))
K=[l.split(',') for l in (here/'taiex.csv').read_text(encoding='utf-8').split()[1:]]; K=[[x[0]]+[float(v) for v in x[1:]] for x in K]
need(len(K)>=130 and all(len(x)==8 for x in K),'taiex.csv 至少要有 130 個交易日，每列 8 欄（含外資、投信買賣超）')
need(all(p[0]<q[0] for p,q in zip(K,K[1:])),'taiex.csv 日期須由舊到新且不可重複')
need(all(x[2]>=max(x[1],x[4]) and x[3]<=min(x[1],x[4]) and x[5]>0 for x in K),'taiex.csv 開高低收或成交金額不合理')
need(K[-1][0]==D['tw_date'],'taiex.csv 最後一列必須是 tw_date')
obv=0
for i,x in enumerate(K):  # OBV：第一列為 0，收盤上漲加、下跌減當日成交金額（億元）
  if i: obv+=x[5]*((x[4]>K[i-1][4])-(x[4]<K[i-1][4]))
  x.append(round(obv,2))
# 壓力／支撐：近 120 日最近一個「前後各 3 日內最高（低），且之後盤中未再超過（跌破）」的波段高（低）點
def level(c,s,n=3):
  W=K[-120:]
  for i in range(len(W)-n-1,n-1,-1):
    if all(s*x[c]<=s*W[i][c] for x in W[i-n:]): return [W[i][0],W[i][c]]
LV=[level(2,1),level(3,-1)]
if '--stats' in sys.argv:  # 撰寫「台股情勢」用的參考數字，只列印、不產生網頁
  C=[x[4] for x in K]; W=K[-120:]; H=max(W,key=lambda x:x[2]); L=min(W[W.index(H):],key=lambda x:x[3]); avg=lambda a:sum(a)/len(a)
  print('最新',K[-1]); print('壓力、支撐',LV); print(f'月線 MA20 {avg(C[-20:]):,.2f}、季線 MA60 {avg(C[-60:]):,.2f}、5 日均量 {avg([x[5] for x in K[-5:]]):,.2f} 億元')
  print(f'近 120 日最高 {H[2]:,.2f}（{H[0]}），其後最低 {L[3]:,.2f}（{L[0]}），反彈收復 {(C[-1]-L[3])/((H[2]-L[3]) or 1):.1%}')
  print('其後最低收盤',min((x[4],x[0]) for x in W[W.index(H):])); print(f'外資 MA5 {avg([x[6] for x in K[-5:]]):+,.2f}、投信 MA5 {avg([x[7] for x in K[-5:]]):+,.2f} 億元')
  print('日期,開,高,低,收,成交,外資,投信,OBV'); [print(*x,sep=',') for x in K[-60:]]; sys.exit()
def lvtxt(name,kind,v,act):
  if not v: return f'<p><b>{name}</b>：近 120 日沒有符合條件的波段{kind}，圖上不畫線。</p>'
  return f'<p><b>{name} {v[1]:,.2f} 點</b>：{int(v[0][5:7])}/{int(v[0][8:])} 的波段{kind}，距最新收盤 {(v[1]/K[-1][4]-1)*100:+.2f}%。{act}</p>'
kn=(lvtxt('壓力','高點',LV[0],'指數反彈到這附近容易遇到賣壓；收盤站上，壓力才算化解。')+lvtxt('支撐','低點',LV[1],'指數回檔到這附近較可能出現買盤；收盤跌破，支撐即失守。')
 +'<p><b>畫法</b>：白色虛線取近 120 日最近一個「前後各 3 個交易日內最高（或最低），且之後盤中未再超過（或跌破）」的價位，每日自動重算，僅供參考。</p>'
 +'<p><b>外資／投信</b>：上市股票每日買賣超金額（億元），紅柱為買超、綠柱為賣超，黃線為 5 日平均（MA5），兩圖刻度不同。'
 +'；'.join(f'近 {n} 日合計外資 {sum(x[6] for x in K[-n:]):+,.2f} 億、投信 {sum(x[7] for x in K[-n:]):+,.2f} 億' for n in (5,20))+'。</p>'
 +f'<p><b>OBV</b>：以每日成交金額累計，收盤上漲就加、下跌就減，自 {K[0][0].replace("-","/")} 起算。刻度與成交金額不同，請看方向以及與指數是否背離，不宜比較高度。</p>')
need(f'{abs(K[-1][6]):,.2f} 億元'==D['kpis'][1]['value'] and ('買超' if K[-1][6]>=0 else '賣超') in D['kpis'][1]['label'],'taiex.csv 最新外資買賣超與頁首外資現貨不一致')
need(f'{K[-1][4]:,.2f}'==D['kpis'][0]['value'],'taiex.csv 最新收盤與頁首加權指數不一致')
W=D['week']; need(3<=len(W['events'])<=14 and W['calls_lead'],'未來五日事件數量不符或缺法說會說明')
for x in W['events']: need(all(x[k] for k in('date','time','market','name','prev','cons','us','tw')) and x['level'] in('高','中','低'),x['name']+' 欄位不完整')
for x in W['calls']: need(all(x[k] for k in('date','time','code','name','focus','us','tw')),x['name']+' 法說會欄位不完整')
for w in('那斯達克','那指','原文','undefined','TODO'): need(w not in raw,'出現不可用字詞：'+w)
if err: print('\n'.join('✗ '+e for e in err)); sys.exit(1)
def f(t): return re.sub(r'(?<![\w/&#])[+-]?\d[\d,.]*%?',lambda m:f'<span class="n">{m[0]}</span>',html.escape(t))
md=lambda d:f'{d.month}/{d.day}'
sg=lambda v:'pu' if v>0 else 'pd' if v<0 else ''
P=lambda v:f'{v:+.2f}%' if v else '0.00%'
same=dd['tw_date']==dd['us_date']; day=md(dd['tw_date']) if same else f"台股 {md(dd['tw_date'])}、美股 {md(dd['us_date'])}"
h1=f'台美股 {day} 追蹤日報' if same else '台美股追蹤日報'
mx=max(abs(x['pct']) for x in D['tw']+D['us']) or 1
O=D.get('outlook') or {}; ot=json.dumps(O,ensure_ascii=False)
need(O.get('asof')==D['tw_date'],'outlook（台股情勢）的 asof 必須是 tw_date，內容要依最新收盤重寫')
need(all(O.get(k) for k in('lead','risk')) and all(1<=len(O.get(k,[]))<=4 for k in('pos','neg','watch')) and len(O.get('cases',[]))==3 and all(len(c)==3 for c in O['cases']),'outlook 欄位不完整')
need(all(f'{v[1]:,.0f}' in ot for v in LV if v),'outlook 未提到目前的壓力或支撐價位（四捨五入到整數）')
UL=('TSM','GOOG','NVDA')
TX='<dt><button type="button" class="ix" data-code="IX0001" title="看加權指數即時 3 分 K">加權指數<i>即時 ›</i></button></dt>'
LN='黃色虛線是日 K 的壓力與支撐：取近 120 個交易日（到前一交易日為止）最近一個「前後各 3 日內最高（或最低），且之後未再超過（或跌破）」的價位，未還原除權息；離目前畫面太遠時改以較淡的虛線標在圖的上方或下方，僅供參考。橘色虛線是現價，百分比是現價在支撐與壓力之間的位置，算法為（現價－支撐）÷（壓力－支撐）：0% 在支撐、100% 在壓力，超過 100% 是已站上壓力，負值是已跌破支撐。右側直立長條依實際價差按比例分配，紅色是現價到壓力的距離、綠色是現價到支撐的距離；壓力或支撐不在畫面內時，長條的分界與現價線高度不同，以橘色折線相連。'
LS=json.dumps({'IX0001':{'name':'加權指數','close':K[-1][4],'eps':None}}|{x['code']:{'name':x['name'],'close':float(x['close'].replace(',','')),'eps':EP['eps'].get(x['code'])} for x in D['tw']}|{x['code']:{'name':x['name'],'close':float(x['close'].replace(',','')),'eps':EP['us']['eps'].get(x['code']),'us':1} for x in D['us'] if x['code'] in UL},ensure_ascii=False) if not err else ''
def outlook():
  ul=lambda t,k:f'<div><h4>{t}</h4><ul>'+''.join('<li>'+(f'<b>{html.escape(a)}</b>：{f(b)}' if b else f(a))+'</li>' for a,_,b in (x.partition('：') for x in O[k]))+'</ul></div>'
  return (f'<section class="ol" id="outlook"><h3>台股情勢<small>依 {dd["tw_date"].month}/{dd["tw_date"].day} 收盤資料判斷</small></h3><p class="ld">{f(O["lead"])}</p>'
   f'<div class="o2">{ul("可能接近底部的跡象","pos")}{ul("還不能確認落底的理由","neg")}</div>'
   '<table class="ot"><thead><tr><th scope="col">情境</th><th scope="col">可能低點</th><th scope="col">判斷依據</th></tr></thead><tbody>'+''.join(f'<tr><th scope="row">{html.escape(a)}</th><td class="rg">{html.escape(b)}</td><td>{f(c)}</td></tr>' for a,b,c in O['cases'])+'</tbody></table>'
   f'{ul("接下來看的價位","watch")}<p class="rk">{f(O["risk"])}</p></section>')
def chart(a,t):
    tw=t=='台股'; tag=lambda x:(f'<button type="button" class="r" data-code="{x["code"]}" title="看 {html.escape(x["name"])} 即時 3 分 K">','</button>') if tw or x['code'] in UL else ('<div class="r">','</div>')
    r=''.join(tag(x)[0]+f'<b>{x["code"]}</b><span class="t">{html.escape(x["name"].replace(" ETF",""))}</span><span class="tr"><i class="{"up" if x["pct"]>0 else "dn"}" style="width:{abs(x["pct"])/mx*100:.1f}%"></i></span><span class="v {sg(x["pct"])}">{P(x["pct"])}</span>'+tag(x)[1] for x in sorted(a,key=lambda x:-x['pct']))
    return f'<div class="ch" role="group" aria-label="{t}漲跌幅"><h3>{t} {len(a)} 檔<small>{"點選個股看即時 3 分 K" if tw else "點選 "+"、".join(UL)+" 看即時 3 分 K"}</small></h3>{r}</div>'
al=sorted(D['tw']+D['us'],key=lambda x:-x['pct']); hi,lo=al[0],al[-1]
word=lambda x:f'{"漲" if x["pct"]>0 else "跌"} {abs(x["pct"]):.2f}%' if x['pct'] else '平盤'
head=f'{hi["name"]}{word(hi)} 居首，{lo["name"]}{word(lo)} 最弱'
def table(cls,cols,rows):
    W=sum(w for _,w in cols)
    return f'<div class="scroll" tabindex="0" role="region" aria-label="表格，可左右捲動"><table class="{cls}"><colgroup>'+''.join(f'<col style="width:{w/W*100:.1f}%">' for _,w in cols)+'</colgroup><thead><tr>'+''.join(f'<th scope="col"{" class=name" if i==0 else ""}>{c}</th>' for i,(c,_) in enumerate(cols))+'</tr></thead><tbody>'+''.join('<tr><th scope="row" class="name">'+r[0]+'</th>'+''.join(f'<td>{c}</td>' for c in r[1:])+'</tr>' for r in rows)+'</tbody></table></div>'
pc=lambda x:f'<span class="n {sg(x["pct"])}">{P(x["pct"])}</span>'
twt=table('w',[('代號',1.4),('名稱',1.9),('收盤',1.7),('單日漲跌',2),('外資',3.1),('投信',3.1),('自營商',2.4),('主力／分點',4.2),('機構觀點',3),('目標價參考',3.9)],
 [[x['code'],f(x['name']),f(x['close']),pc(x)+f('（'+x['pts']+'）')]+[f(x[k]) for k in('foreign','trust','dealer','brokers','view','target')] for x in D['tw']])
def cons(x):
    if not x['ratings']: return f(x['view'])
    return f(x['view']+'（'+'／'.join(map(str,x['ratings']))+'）')+'<span class="cb" aria-hidden="true">'+''.join(f'<i style="flex:{n}"></i>' for n in x['ratings'])+'</span>'
ust=table('m',[('代號',1.7),('名稱／分類',3.3),('收盤',4.3),('單日漲跌',6),('機構共識',4.2),('目標價／估值參考',7.2)],
 [[x['code'],f(x['name']),f(x['close']+x['close_note']),pc(x)+(('' if x['chg_note'].startswith('（') else '；')+f(x['chg_note']) if x['chg_note'] else ''),cons(x),f(x['target'])] for x in D['us']])
im=lambda t:f(t).replace('偏多','<b class="pu">偏多</b>').replace('偏空','<b class="pd">偏空</b>')
wkt=table('m',[('日期',2.3),('台灣時間',1.5),('指標／事件',4),('前值／現況',3),('市場預估',3),('影響程度',1.5),('對美股的影響',6),('對台股的影響',6)],
 [[f(x['date']),f(x['time']),f(x['market']+'｜'+x['name']),f(x['prev']),f(x['cons']),f'<span class="lv l{"高中低".index(x["level"])}">{x["level"]}</span>',im(x['us']),im(x['tw'])] for x in W['events']]).replace('class="m"','class="w k"')
cat=table('m',[('日期',2.3),('台灣時間',1.5),('公司',2.5),('觀察重點',6.5),('對美股的影響',5),('對台股的影響',6)],
 [[f(x['date']),f(x['time']),html.escape(x['code']+' '+x['name']),f(x['focus']),im(x['us']),im(x['tw'])] for x in W['calls']]).replace('class="m"','class="w k"')
nav=[('taiex','K 線圖'),('move','漲跌幅'),('tw','台股'),('us','美股'),('week','未來五日'),('brief','摘要'),('open','備註'),('src','來源')]
desc=f'台股 {len(TW)} 檔與美股 {len(US)} 檔的收盤、漲跌、法人買賣超、機構共識與目標價，每日上午 7 點半更新。'
page=f'''<!DOCTYPE html>
<html lang="zh-Hant-TW"><head><meta charset="utf-8"><title>{h1}｜智享數位資通</title>
<meta name="description" content="{desc}"><meta name="author" content="Roger Wang">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#235a7a">
<link rel="canonical" href="https://www.wiseshare.com.tw/daily_tracking/"><link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="apple-touch-icon.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="台美股日報">
<meta property="og:title" content="{h1}"><meta property="og:description" content="{desc}"><meta property="og:type" content="website"><meta property="og:url" content="https://www.wiseshare.com.tw/daily_tracking/"><meta property="og:image" content="https://www.wiseshare.com.tw/daily_tracking/icon-512.png">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Sans+TC:wght@400;500;700;900&display=swap">
<style>
{(here/'style.css').read_text(encoding='utf-8').strip()}
</style></head><body>
<header><h1>{h1}</h1><p>基準日 {f(day)}，查核日 {D['checked'].replace('-','/')}。漲跌幅皆為單日，與前一交易日收盤相比。</p><p class="by">by Roger Wang</p></header>
<div class="tiles">{''.join('<dl>'+''.join(f'<div>{TX if k["label"]=="加權指數" else f'<dt>{html.escape(k["label"])}</dt>'}<dd>{html.escape(k["value"])}</dd><dd class="s">{html.escape(k["note"])}</dd></div>' for k in D['kpis'][i:i+4])+'</dl>' for i in(0,4,8))}</div>
<section id="taiex"><div class="kh"><h2><button type="button" class="hx" data-code="IX0001" title="看加權指數即時 3 分 K">加權指數 K 線圖<small>點選看即時 3 分 K</small></button></h2><div class="kb" role="group" aria-label="切換期間"><button type="button" data-d="60" aria-pressed="false">60 日</button><button type="button" data-d="120" aria-pressed="true">120 日</button></div></div>
<p id="kr" class="kr"></p><div id="kc"></div><div class="kn">{kn}</div>{outlook() if not err else ""}</section>
<div class="bar"><nav class="scroll" aria-label="章節">{''.join(f'<a href="#{a}">{b}</a>' for a,b in nav)}</nav></div>
<main><section id="move"><h2>單日漲跌：{head}</h2><p class="lg"><span><i class="up"></i>上漲</span><span><i class="dn"></i>下跌</span></p><div class="two">{chart(D['tw'],'台股')}{chart(D['us'],'美股')}</div></section>
<section id="tw"><h2>一、台股核心標的追蹤表（{len(TW)} 檔）</h2><p>單位為新台幣元與張。5 日累計為 {f(D['five_day'])}。</p>{twt}{'<p>'+f(D['tw_note'])+'</p>' if D['tw_note'] else ''}</section>
<section id="us"><h2>二、美股對照標的追蹤表（{len(US)} 檔）</h2><p>單位為美元。機構共識括號內依序為買進、中立、賣出家數；目標價為平均值，括號內為最低到最高。</p><p class="lg"><span><i class="k1"></i>買進</span><span><i class="k2"></i>中立</span><span><i class="k3"></i>賣出</span></p>{ust}</section>
<section id="week"><h2>三、未來五日重大指標（包含個股法說會）公布</h2><p>{f(W['range'])}。{f(W['lead'])}</p><h3>重大指標與事件</h3>{wkt}<h3>個股法說會</h3><p>{f(W['calls_lead'])}</p>{cat if W['calls'] else ''}<p>{f(W['later'])}</p></section>
<section id="brief"><h2>四、五大領域精簡摘要（{D['next_session'].replace('-','/')} 開盤前參考）</h2><ul>{''.join(f'<li><strong>{html.escape(b["t"])}</strong><span class="x">{f(b["text"])}</span></li>' for b in D['brief'])}</ul></section>
<section id="open"><h2>五、資料備註</h2><ul>{''.join('<li>'+f(n)+'</li>' for n in D['notes'])}</ul></section>
<section id="src"><h2>資料來源</h2><ul class="src">{''.join(f'<li><a href="{html.escape(s["u"])}">{html.escape(s["t"])}</a></li>' for s in D['sources'])}</ul></section></main>
<footer><p>作者：Roger Wang｜版本 v2.5（2026/12/30）</p><p>以上為市場資料整理，不構成投資建議，投資決策請自行判斷並承擔風險。</p></footer>
<script>{(here/'kline.js').read_text(encoding='utf-8').strip().replace('/*DATA*/[]',json.dumps(K[-130:],separators=(',',':'))).replace('/*LV*/[]',json.dumps(LV))}</script>
<dialog id="live" aria-labelledby="live-t"><div class="lw"><div class="lh"><h3 id="live-t" class="lt"></h3><p class="lp" aria-live="polite"></p><button type="button" class="lx" aria-label="關閉">✕</button></div>
<p class="lm" role="status"></p>
<div class="ls" hidden><div class="s1"><p>即時行情需要<b>您自己的富果行情 API 金鑰</b>。資料由您的瀏覽器直接向富果取得，本站不經手也不儲存。</p><ol><li>到<a href="https://developer.fugle.tw/docs/key/" target="_blank" rel="noopener">富果開發者網站</a>登入，在「金鑰申請及管理」新增行情 API 金鑰。</li><li>把金鑰貼在下方。金鑰只存在這台裝置的瀏覽器，請勿在公用電腦輸入。</li></ol><form><label for="fk">行情 API 金鑰</label><input id="fk" type="password" autocomplete="off" spellcheck="false"><button type="submit">儲存並開啟</button></form></div><div class="s2" hidden><p>美股即時行情需要<b>您自己的 Alpaca 模擬帳戶金鑰</b>，與富果的金鑰分開。免費，用電子郵件即可註冊，不必開戶入金。資料由您的瀏覽器直接向 Alpaca 取得，本站不經手也不儲存。</p><ol><li>到 <a href="https://app.alpaca.markets/signup" target="_blank" rel="noopener">Alpaca 網站</a>註冊並登入，切換到 <b>Paper</b>（模擬）帳戶。</li><li>在 API Keys 產生金鑰，會得到 Key ID 與 Secret Key 兩組文字；Secret Key 只顯示一次。</li><li>貼在下方。<b>請勿使用真實交易帳戶的金鑰</b>，它可以下單。金鑰只存在這台裝置的瀏覽器，請勿在公用電腦輸入。</li></ol><form><label for="ak">Key ID</label><input id="ak" class="wd" type="text" autocomplete="off" autocapitalize="off" spellcheck="false"><label for="as">Secret Key</label><input id="as" type="password" autocomplete="off" spellcheck="false"><button type="submit">儲存並開啟</button></form></div></div>
<div class="lb" hidden><div class="io" hidden></div><div class="kr lr"></div><p class="lvt"></p><div class="lc"><div class="lsvg"></div><div class="lq" tabindex="0" aria-label="左右捲動看其他時段"><i></i></div></div><div class="lz" hidden><span></span><button type="button">回到最新 ›</button></div><dl class="lg2"></dl><p class="ln n1">內盤是以買價成交、外盤是以賣價成交的累計張數；開盤第一筆不分內外盤，兩者相加會小於總量。量比＝今日平均每分鐘成交量÷過去 5 日平均每分鐘成交量；昨量比＝今日累計成交量÷昨日總量。本益比以最新成交價除以近四季每股盈餘（由證交所 {EP["date"].replace("-","/")} 本益比換算）。SAR 參數 0.02／0.2；時間軸上的三角形是 SAR 變盤點，紅色▲為翻多、綠色▼為翻空，最新一根未收完前可能變動。灰色點線是昨收，離目前畫面的價位太遠時不顯示。{LN}</p><p class="ln n2" hidden>指數沒有成交張數，成交量改以成交金額（億元）表示。量比＝今日平均每分鐘成交金額÷過去 5 日平均每分鐘成交金額；昨量比＝今日累計成交金額÷昨日總額。證交所沒有提供大盤的內盤量與外盤量，也沒有單量，因此改列累計委賣、委買量（掛單，不是成交）與成交金額；本益比不適用。SAR 參數 0.02／0.2；時間軸上的三角形是 SAR 變盤點，紅色▲為翻多、綠色▼為翻空，最新一根未收完前可能變動。灰色點線是昨收，離目前畫面的價位太遠時不顯示。{LN}</p><p class="ln n3" hidden>時間為台灣時間，價格為美元，只含美股正規交易時段。免費方案的全市場成交資料延遲 15 分鐘，最近約 16～19 分鐘先用 IEX 單一交易所的即時成交補上，成交量柱以半透明表示，之後自動換成全市場資料；因此最近幾根的高低價可能略有調整。成交均價、成交筆數、量比與昨量比只計全市場資料。量比＝今日平均每分鐘成交量÷過去 5 日平均每分鐘成交量；昨量比＝今日累計成交量÷昨日正規時段總量。美股來源沒有內盤量與外盤量，改列成交均價與成交筆數。本益比以最新成交價除以近四季每股盈餘（{EP["us"]["date"].replace("-","/")} 取自 stockanalysis.com）。SAR 參數 0.02／0.2；紅色▲為翻多、綠色▼為翻空，最新一根未收完前可能變動。灰色點線是昨收，離目前畫面的價位太遠時不顯示。{LN}</p></div>
<p class="lf">行情來源：<span class="sc">富果 Fugle</span> <a class="ly" target="_blank" rel="noopener">到 Yahoo 股市看這檔</a><button type="button" class="lk">移除金鑰</button></p></div></dialog>
<script>{(here/'live.js').read_text(encoding='utf-8').strip().replace('/*STOCKS*/{}',LS)}</script>
<script>if('serviceWorker' in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js',{{scope:'./',updateViaCache:'none'}}).catch(()=>{{}}));
/* 開啟或切回 App 時比對 version.json，有新版就自動重新載入；即時視窗開著時等關閉後再更新 */
(()=>{{const V='__BUILD__',L=document.getElementById('live');let last=0,wait=false;
const go=v=>{{try{{const k='dt-reload',[a,t]=(sessionStorage.getItem(k)||'').split('|');if(a===v&&Date.now()-t<120000)return;sessionStorage.setItem(k,v+'|'+Date.now())}}catch(e){{return}}location.reload()}};
const chk=async()=>{{if(document.hidden||Date.now()-last<5000)return;last=Date.now();try{{const r=await fetch('version.json?t='+Date.now(),{{cache:'no-store'}});if(!r.ok)return;const v=(await r.json()).v;if(!v||v===V)return;if(L.open){{if(!wait){{wait=true;L.addEventListener('close',()=>go(v),{{once:true}})}}}}else go(v)}}catch(e){{}}}};
document.addEventListener('visibilitychange',chk);addEventListener('pageshow',chk);addEventListener('focus',chk);addEventListener('online',chk);setInterval(chk,600000)}})();</script>
</body></html>'''
out.mkdir(exist_ok=True)
BUILD=D['checked']+'-'+hashlib.sha256(page.encode()).hexdigest()[:10]  # 內容有變就換版，手機 App 依此判斷是否更新
(out/'index.html').write_text(page.replace('__BUILD__',BUILD),encoding='utf-8')
(out/'version.json').write_text(json.dumps({'v':BUILD})+'\n',encoding='utf-8')
(out/'sw.js').write_text('''const CACHE='daily_tracking-%s';
self.addEventListener('install',e=>{e.waitUntil(caches.open(CACHE).then(c=>c.addAll(['./','icon-192.png','manifest.webmanifest'].map(u=>new Request(u,{cache:'reload'})))).then(()=>self.skipWaiting()));});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('daily_tracking-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));});
self.addEventListener('fetch',e=>{
  const r=e.request;
  if(r.method!=='GET'||new URL(r.url).origin!==location.origin)return;
  if(new URL(r.url).pathname.endsWith('version.json'))return;
  e.respondWith((r.mode==='navigate'?fetch(r.url,{cache:'no-store',credentials:'same-origin'}):fetch(r)).then(res=>{if(res.ok){const cp=res.clone();caches.open(CACHE).then(c=>c.put(r,cp));}return res;}).catch(()=>caches.match(r).then(m=>m||caches.match('./'))));
});
'''%BUILD,encoding='utf-8')
print('✓ 已產生',h1,'｜',head)
