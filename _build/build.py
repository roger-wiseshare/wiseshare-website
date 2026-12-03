# 官網建置腳本：把 pages/ 裡每頁的主內容，套上共用的頁首、頁尾，輸出到儲存庫根目錄。
# 用法：python3 _build/build.py
import hashlib
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = ROOT / '_build' / 'pages'

SITE = 'https://www.wiseshare.com.tw'

# 檔名：(頁面標題, 主選單中對應的項目, 搜尋結果描述)
# 標題放搜尋關鍵字在前、公司名在後；描述約 80～100 字，重點放前 60 字（手機版搜尋結果大約只顯示這麼多）。
META = {
    'index': ('企業數位轉型與 B2B 銷售顧問｜傳產接班與經營實戰｜智享數位資通', None,
              '專為中小企業與傳統產業打造的實戰顧問。涵蓋經營制度化、B2B 銷售培訓、數位與 AI 轉型、二代接班傳承。顧問年資 25 年以上，不寫空泛報告，進公司陪跑到制度落地。先做免費 3 分鐘企業健檢。'),
    'services': ('企業轉型顧問服務：經營、B2B 銷售、數位轉型與接班', 'services',
                 '三大轉型領域（企業經營、B2B 銷售、數位轉型）加上接班傳承專案，每一項都能用實戰培訓、一對一輔導或轉型陪跑來做。看服務矩陣，找出公司該從哪裡開始。'),
    'services-management': ('企業經營轉型顧問：建立標準化管理制度', 'services',
                            '解決老闆事事親力親為、老臣帶不動的管理難題。把老師傅與老幹部的個人經驗變成公司的標準制度，年度目標拆到每個部門、每個月，讓接班有制度可依。'),
    'services-sales': ('B2B 銷售轉型與顧問式銷售培訓', 'services',
                       '專為製造業、技術服務與中堅 B2B 企業設計。透過方法論培訓、主管教練與駐場陪跑，把王牌業務的成交直覺變成全團隊都能複製的高毛利接單系統，擺脫削價競爭。'),
    'services-digital': ('企業數位轉型與 AI 導入顧問：先順流程再上系統', 'services',
                         '讓買了卻沒人用的 ERP、CRM 真正跑起來。顧問走進現場，先把派工、報價、追單流程順過一遍，再用最簡單的方式導入系統與 AI，讓資深員工也願意用。'),
    'services-succession': ('二代接班傳承輔導：接班人一對一培訓', 'services',
                            '為企業接班人量身打造的一對一培訓輔導，全程保密。協助二代建立經營全局觀、管理威信與決策自信，化解兩代與老臣之間的摩擦，讓交棒不傷感情、不傷業績。'),
    'industry': ('傳產轉型顧問：傳統產業管理、業務與數位升級', 'services',
                 '專為台灣傳統產業與中堅企業設計。不推翻過去的成功基礎，幫公司裝上管理制度、業務開發與數位系統，解決技術一流、獲利卻越來越薄的困境。'),
    'methodology': ('服務模式：實戰培訓、一對一輔導、轉型陪跑', 'methodology',
                    '不給厚重報告，只給能落地的做法。依公司發展階段、預算與急迫程度，選擇實戰培訓（帶兵練功）、一對一輔導（老闆智囊）或轉型陪跑（駐廠盯場），也可以組合。'),
    'checkup': ('免費 3 分鐘企業轉型健檢（12 題線上測驗）', 'checkup',
                '12 題選擇題，涵蓋經營、業務、數位、接班四個面向。答完馬上看到公司的轉型燈號，以及最該優先處理的一件事。免費、免註冊。'),
    'about': ('關於我們', 'about',
              '智享數位資通成立於 2020 年，是陪伴中小企業與傳統產業做經營、B2B 銷售、數位轉型與接班傳承的實戰顧問團隊，已服務超過 30 家企業，其中超過 10 家為上市櫃公司。'),
    'team': ('顧問團隊', 'about',
             '智享數位資通顧問深耕製造、流通與通訊行業超過 25 年，具備經營管理、數位與 AI 科技、銷售實戰經驗，擔任新一代企業接班人輔導業師，陪跑中小企業轉型落地。'),
    'contact': ('預約免費轉型診斷', 'contact',
                '留下聯絡資料與目前最頭痛的問題，顧問會在 5 個工作天內聯繫您，安排 60 分鐘的免費初步診斷。不推銷套裝課程，先把問題看清楚。'),
    'privacy': ('隱私權聲明', None,
                '智享數位資通官網的隱私權聲明：說明我們蒐集哪些聯絡資料、用途與保存方式。'),
}

# 只有首頁放的結構化資料（JSON-LD），跟首頁上看得到的內容一致
INDEX_JSONLD = (ROOT / '_build' / 'index-jsonld.json')

NAV = [
    ('services', '轉型領域 ▾', [
        ('services.html', '總覽與服務矩陣'),
        ('services-management.html', '企業經營轉型'),
        ('services-sales.html', 'B2B 銷售轉型'),
        ('services-digital.html', '企業數位轉型'),
        ('services-succession.html', '接班傳承專案'),
        ('industry.html', '傳產轉型專區'),
    ]),
    ('methodology', '服務模式', None),
    ('checkup', '企業健檢', None),
    ('about', '關於我們 ▾', [
        ('about.html', '關於我們'),
        ('team.html', '顧問團隊'),
    ]),
]


def header(current):
    items = []
    for key, label, sub in NAV:
        cur = ' aria-current="page"' if key == current else ''
        href = f'{key}.html'
        if sub:
            links = '\n'.join(f'        <a href="{h}">{t}</a>' for h, t in sub)
            items.append(f'    <div class="dd"><a href="{href}"{cur}>{label}</a>\n      <div class="dd-menu">\n{links}\n      </div>\n    </div>')
        else:
            items.append(f'    <a href="{href}"{cur}>{label}</a>')
    cta_cur = ' aria-current="page"' if current == 'contact' else ''
    items.append(f'    <a class="nav-cta" href="contact.html"{cta_cur}>預約免費診斷</a>')
    nav = '\n'.join(items)
    return f'''<header class="site"><div class="wrap">
  <a class="brand" href="index.html" aria-label="回首頁"><img class="logo logo-light" src="images/logo-horizontal.png" width="506" height="120" alt="智享數位資通 Consulting&amp;Technology"><img class="logo logo-dark" src="images/logo-horizontal-dark-gold.png" width="506" height="120" alt="智享數位資通 Consulting&amp;Technology"></a>
  <nav class="main" aria-label="主選單">
{nav}
  </nav>
</div></header>'''


FOOTER = '''<footer class="site"><div class="wrap">
  <div><div class="slogan">陪企業把轉型做出成果</div><div>© 智享數位資通｜rogerwang@wiseshare.com.tw</div></div>
  <div style="display:flex;gap:16px;flex-wrap:wrap;align-items:flex-end"><a href="checkup.html">3 分鐘企業健檢</a><a href="privacy.html">隱私權聲明</a></div>
</div></footer>'''


# 樣式表加上版本號，改版後瀏覽器不會沿用舊的快取
CSS_VER = hashlib.md5((ROOT / 'style.css').read_bytes()).hexdigest()[:8]


def page(name):
    title, current, desc = META[name]
    full = title if name == 'index' else f'{title}｜智享數位資通'
    url = SITE + '/' if name == 'index' else f'{SITE}/{name}.html'
    ld = ''
    if name == 'index':
        ld = '<script type="application/ld+json">\n' + INDEX_JSONLD.read_text(encoding='utf-8').strip() + '\n</script>\n'
    body = (PAGES / f'{name}.html').read_text(encoding='utf-8').rstrip('\n')
    float_btn = '' if name in ('contact', 'checkup') else '<a class="btn primary float-cta" href="contact.html">預約免費診斷</a>\n'
    js = {'checkup': 'checkup.js', 'contact': 'contact.js'}.get(name)
    script = f'<script src="{js}" defer></script>\n' if js else ''
    return f'''<!doctype html>
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{full}</title>
<meta name="description" content="{desc}">
<link rel="canonical" href="{url}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="智享數位資通">
<meta property="og:locale" content="zh_TW">
<meta property="og:title" content="{full}">
<meta property="og:description" content="{desc}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{SITE}/images/logo-square.png">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Noto+Serif+TC:wght@600;700&family=Noto+Sans+TC:wght@400;500;700&display=swap">
<link rel="stylesheet" href="style.css?v={CSS_VER}">
<link rel="icon" type="image/png" href="images/favicon.png">
<link rel="apple-touch-icon" href="images/apple-touch-icon.png">
{ld}{script}</head>
<body>
{header(current)}
<main>
{body}
</main>
{FOOTER}
{float_btn}</body>
</html>
'''


for name in META:
    (ROOT / f'{name}.html').write_text(page(name), encoding='utf-8')
print('built', len(META), 'pages')
