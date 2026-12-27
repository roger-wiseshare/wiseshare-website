"""套用網頁「新增/刪除個股」送出的 GitHub issue。
用法：gh api 'repos/roger-wiseshare/wiseshare-website/issues?state=all&per_page=100' > issues.json
      python3 _build/daily_tracking/apply_requests.py issues.json      依序套用尚未處理的變更
      python3 _build/daily_tracking/apply_requests.py --drop 台股 9999   新增的代號查無此股時移除
只採用網站擁有者帳號開立、標題為「追蹤清單變更」的 issue；內文只認固定格式，其他文字一律忽略。"""
import json,re,sys,pathlib
p=pathlib.Path(__file__).parent/'data.json'; D=json.loads(p.read_text(encoding='utf-8')); W=D['watch']; OWNER='roger-wiseshare'; MAX=25
K={'台股':'tw','美股':'us'}; RE={'tw':r'\d{4,6}[A-Z]?','us':r'[A-Z]{1,5}(?:[.-][A-Z])?'}
def drop(m,c):
    W[m]=[x for x in W[m] if x!=c]; D[m]=[x for x in D[m] if x['code']!=c]
if sys.argv[1]=='--drop': drop(K[sys.argv[2]],sys.argv[3]); print('已移除',sys.argv[3])
else:
    for i in sorted(json.load(open(sys.argv[1],encoding='utf-8')),key=lambda i:i['number']):
        if i.get('pull_request') or i['user']['login']!=OWNER or i['title'].strip()!='追蹤清單變更' or i['number'] in D['applied']: continue
        for ln in (i['body'] or '').splitlines():
            g=re.fullmatch(r'(新增|刪除)(台股|美股) (\S+)',ln.strip())
            if not g or not re.fullmatch(RE[K[g[2]]],g[3]): continue
            m,c=K[g[2]],g[3]
            if g[1]=='刪除' and c in W[m] and len(W[m])>1: drop(m,c); print('刪除',g[2],c)
            elif g[1]=='新增' and c not in W[m] and len(W[m])<MAX: W[m].append(c); print('新增',g[2],c)
            else: print('略過',ln.strip())
        D['applied'].append(i['number'])
p.write_text(json.dumps(D,ensure_ascii=False,indent=1),encoding='utf-8')
for m in('tw','us'):
    miss=[c for c in W[m] if c not in {x['code'] for x in D[m]}]
    if miss: print('需補資料',m,' '.join(miss))
