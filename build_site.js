/* =========================================================
   소식 글 자동 만들기 (build_site.js)
   - content/posts 의 .md 글을 읽어 dist 폴더에 소식 목록(news.html)과 글 페이지(news/*.html)를 만듭니다.
   - 지금 있는 페이지·이미지·robots.txt·sitemap.xml·admin 폴더는 dist 로 복사합니다. 원본은 건드리지 않아요.
   - 실행: 이 폴더에서  node build_site.js
   - 따로 설치할 것은 없습니다 (Node.js만 있으면 됨).
   ========================================================= */
'use strict';
const fs = require('fs');
const path = require('path');

/* ---------- 여기만 바꾸면 되는 설정 ----------
   공개 주소: 정해지면 아래 따옴표 안에 적어 주세요. (예: 'https://tongin-ending.netlify.app')
   비워 두면 Netlify가 알려 주는 주소를 자동으로 쓰고, 그것도 없으면 '[배포 후 입력]'으로 남깁니다. */
const SITE_URL_SETTING = '';

const SITE = {
  publisher: '통인익스프레스',
  pageName: '통인엔딩컨시어지 유품정리',
  newsTitle: '소식',
  newsDescription: '통인익스프레스 마케팅부서가 전하는 통인엔딩컨시어지 유품정리 소식과 안내 글이에요.',
  phone: '1899-5111',                              /* 입력된 상담 전화 */
  formUrl: 'https://forms.gle/oXNprL3uBNJKsJt26',  /* 입력된 견적 문의 구글폼 */
  noindex: false                                   /* 사내 매뉴얼 페이지라면 true (검색 제외 + sitemap 만들지 않음) */
};

/* 소식 채널(분류). 순서대로 버튼이 나오고, 채널마다 news-영어이름.html 페이지가 생겨요.
   여기를 바꾸면 관리 화면(admin)의 '분류' 선택지도 dist에서 자동으로 같이 바뀌어요. */
const CATEGORIES = [
  { name: '공지사항',        slug: 'notice',  desc: '운영 안내와 공지를 전해요.' },
  { name: '유품정리 가이드', slug: 'guide',   desc: '유품정리를 처음 준비하는 가족을 위한 안내 글이에요.' },
  { name: '생전정리',        slug: 'pre',     desc: '살아 계실 때 미리 하는 정리에 대한 글이에요.' },
  { name: '사후 행정·상속',  slug: 'after',   desc: '장례 뒤 챙길 행정 절차와 상속 기초 안내예요.' },
  { name: '현장 이야기',     slug: 'field',   desc: '정리 현장에서 전하는 이야기예요.' },
  { name: '회사 소식',       slug: 'company', desc: '통인엔딩컨시어지의 소식을 전해요.' }
];
/* 1회차 글쓰기방(CLAUDE.md)이 쓰는 분류 이름을 위 채널로 이어 줌 */
const CATEGORY_ALIASES = { '소식': '회사 소식', '안내': '공지사항', '정보': '유품정리 가이드', '이사준비': '유품정리 가이드' };
/* ------------------------------------------- */

const ROOT = __dirname;
const DIST = path.join(ROOT, 'dist');
const POSTS_DIR = path.join(ROOT, 'content', 'posts');
const PLACEHOLDER_URL = '[배포 후 입력]';
const SITE_URL = (SITE_URL_SETTING || process.env.URL || PLACEHOLDER_URL).replace(/\/+$/, '');
const HAS_URL = SITE_URL !== PLACEHOLDER_URL;

/* dist 로 복사하지 않을 것 */
const SKIP = new Set(['dist', 'content', 'build_site.js', 'netlify.toml', 'node_modules', '.git', '.github', '사진넣는곳.txt', '.gitkeep']);

const warnings = [];

/* =========================================================
   1. 도구 함수
   ========================================================= */
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function copyDir(src, dst) {
  fs.mkdirSync(dst, { recursive: true });
  for (const name of fs.readdirSync(src)) {
    if (SKIP.has(name)) continue;
    const s = path.join(src, name), d = path.join(dst, name);
    if (fs.statSync(s).isDirectory()) copyDir(s, d);
    else fs.copyFileSync(s, d);
  }
}
function fillUrl(text) { return HAS_URL ? text.split(PLACEHOLDER_URL).join(SITE_URL) : text; }

/* 글 속 이미지 주소를 페이지 위치에 맞게 바꿈 (/images/uploads/a.jpg → ../images/uploads/a.jpg) */
function assetPath(url, prefix) {
  if (!url) return '';
  if (/^(https?:)?\/\//i.test(url) || /^data:/i.test(url)) return url;
  return prefix + url.replace(/^\/+/, '');
}
function absUrl(rel) { return SITE_URL + '/' + rel.replace(/^\/+/, ''); }
function safeHref(url) {
  const u = String(url).trim();
  if (/^(javascript|vbscript|data):/i.test(u)) return '#';
  return u;
}

/* =========================================================
   2. 글 파일 읽기 (맨 위 정보 + 본문)
   ========================================================= */
function parseFrontMatter(src) {
  src = src.replace(/^﻿/, '');
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)([\s\S]*)$/);
  if (!m) return { data: {}, body: src };
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const mm = line.match(/^([A-Za-z_][\w-]*)\s*:\s*(.*)$/);
    if (!mm) continue;
    let v = mm[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1).replace(/\\"/g, '"').replace(/''/g, "'");
    }
    if (v === 'true') v = true; else if (v === 'false') v = false;
    data[mm[1]] = v;
  }
  return { data, body: m[2] };
}

function parseDate(v) {
  if (!v) return null;
  const s = String(v).trim();
  const m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return null;
  const iso = `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  return { iso, label: iso.replace(/-/g, '.') };
}

/* =========================================================
   3. 마크다운 → HTML (따로 설치 없이 쓰는 간단한 변환기)
   ========================================================= */
const FILL_IN = /^\s*\[(여기에 입력|확인 필요|연락처 확인 필요|이미지\s*\d+)[^\]]*\]\s*$/;

function inline(text, prefix) {
  const codes = [];
  let s = String(text).replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = esc(s);
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) =>
    `<img src="${esc(assetPath(src.replace(/&amp;/g, '&'), prefix))}" alt="${alt}" loading="lazy">`);
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, href) => {
    const h = safeHref(href.replace(/&amp;/g, '&'));
    const ext = /^https?:\/\//i.test(h);
    return `<a href="${esc(h)}"${ext ? ' target="_blank" rel="noopener"' : ''}>${t}</a>`;
  });
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<em>$2</em>');
  s = s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${esc(codes[+i])}</code>`);
  return s;
}

function markdownToHtml(md, prefix, fileName) {
  const lines = md.replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let para = [];
  const flush = () => { if (para.length) { out.push(`<p>${inline(para.join(' '), prefix)}</p>`); para = []; } };

  for (let i = 0; i < lines.length; i++) {
    let line = lines[i];

    /* 글쓰기방이 남긴 입력칸·이미지 칸은 화면에 내보내지 않고 경고로 알려 줌 */
    if (FILL_IN.test(line)) { flush(); warnings.push(`${fileName}: 화면에서 뺀 칸 → ${line.trim()}`); continue; }
    if (/\[(연락처 확인 필요|확인 필요)\]/.test(line)) {
      warnings.push(`${fileName}: 문장 속 확인 필요 표시를 뺐어요 → ${line.trim()}`);
      line = line.replace(/\s*\[(연락처 확인 필요|확인 필요)\]/g, '');
    }

    if (!line.trim()) { flush(); continue; }

    if (/^```/.test(line)) {
      flush();
      const code = [];
      while (++i < lines.length && !/^```/.test(lines[i])) code.push(lines[i]);
      out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
      continue;
    }
    let m;
    if ((m = line.match(/^(#{1,6})\s+(.*)$/))) {
      flush();
      const level = Math.min(Math.max(m[1].length, 2), 4); /* 글 제목이 h1이므로 본문은 h2부터 */
      out.push(`<h${level}>${inline(m[2], prefix)}</h${level}>`);
      continue;
    }
    if ((m = line.match(/^■\s*(.*)$/))) { flush(); out.push(`<h2>${inline(m[1], prefix)}</h2>`); continue; }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)) { flush(); out.push('<hr>'); continue; }

    if (/^>\s?/.test(line)) {
      flush();
      const q = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) { q.push(lines[i].replace(/^>\s?/, '')); i++; }
      i--;
      out.push(`<blockquote><p>${inline(q.join(' '), prefix)}</p></blockquote>`);
      continue;
    }
    if (/^\s*([-*+]|·)\s+/.test(line)) {
      flush();
      const items = [];
      while (i < lines.length && /^\s*([-*+]|·)\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*([-*+]|·)\s+/, '')); i++; }
      i--;
      out.push(`<ul>${items.map(t => `<li>${inline(t, prefix)}</li>`).join('')}</ul>`);
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      flush();
      const items = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) { items.push(lines[i].replace(/^\s*\d+[.)]\s+/, '')); i++; }
      i--;
      out.push(`<ol>${items.map(t => `<li>${inline(t, prefix)}</li>`).join('')}</ol>`);
      continue;
    }
    if (/^\s*\|/.test(line) && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}/.test(lines[i + 1])) {
      flush();
      const cells = r => r.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
      const head = cells(line);
      i += 2;
      const rows = [];
      while (i < lines.length && /^\s*\|/.test(lines[i])) { rows.push(cells(lines[i])); i++; }
      i--;
      out.push('<div class="table-wrap"><table><thead><tr>' +
        head.map(h => `<th>${inline(h, prefix)}</th>`).join('') + '</tr></thead><tbody>' +
        rows.map(r => '<tr>' + r.map(c => `<td>${inline(c, prefix)}</td>`).join('') + '</tr>').join('') +
        '</tbody></table></div>');
      continue;
    }
    para.push(line.trim());
  }
  flush();
  return out.join('\n');
}

/* =========================================================
   4. 지금 웹페이지(index.html)에서 메뉴·푸터를 가져와 다른 위치에서도 쓰게 고침
   ========================================================= */
const indexSrc = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const pick = re => { const m = indexSrc.match(re); if (!m) throw new Error('index.html에서 찾지 못함: ' + re); return m[0]; };
const HEADER = pick(/<header class="site-header"[\s\S]*?<\/header>/);
const FOOTER = pick(/<footer class="site-footer">[\s\S]*?<\/footer>/);
const MOBILE_BAR = pick(/<nav class="mobile-bar"[\s\S]*?<\/nav>/);

function addNewsLink(html, prefix, current) {
  if (/href="[^"]*news\.html"/.test(html)) {
    /* 이미 있는 소식 링크: 소식 페이지에서는 '지금 보는 곳' 표시만 더함 */
    return current ? html.replace(/(<a class="nav-news" href="[^"]*news\.html")/, '$1 aria-current="page"') : html;
  }
  return html.replace(/(<nav class="nav"[^>]*>[\s\S]*?)(\s*<\/nav>)/,
    `$1\n      <a href="${prefix}news.html"${current ? ' aria-current="page"' : ''}>소식</a>$2`);
}
/* 원본에서 dist/news.html 로 걸어 둔 소식 링크를 dist 안의 위치에 맞게 바꿈 */
function fixNewsLink(html, prefix) {
  return html.replace(/href="dist\/news\.html"/g, `href="${prefix}news.html"`);
}
function relink(html, prefix) {
  return fixNewsLink(html, prefix)
    .replace(/href="#/g, `href="${prefix}index.html#`)
    .replace(/src="images\//g, `src="${prefix}images/`);
}
function chrome(prefix, current) {
  return {
    header: addNewsLink(relink(HEADER, prefix), prefix, current),
    footer: relink(FOOTER, prefix),
    mobileBar: relink(MOBILE_BAR, prefix)
  };
}

function head({ title, description, canonical, ogType, ogImage, prefix, jsonLd }) {
  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
${SITE.noindex ? '<meta name="robots" content="noindex, nofollow">\n' : ''}<link rel="canonical" href="${esc(canonical)}">
<meta property="og:type" content="${ogType}">
<meta property="og:locale" content="ko_KR">
<meta property="og:site_name" content="${esc(SITE.pageName)} 안내">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(canonical)}">
${ogImage ? `<meta property="og:image" content="${esc(ogImage)}">\n` : ''}<meta name="theme-color" content="#0A1830">
<script>document.documentElement.classList.add('js');</script>
<link rel="preconnect" href="https://cdn.jsdelivr.net" crossorigin>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="${prefix}style.css">
<link rel="stylesheet" href="${prefix}news.css">
${jsonLd ? `<script type="application/ld+json">\n${JSON.stringify(jsonLd, null, 2)}\n</script>\n` : ''}</head>`;
}

/* =========================================================
   5. 글 모으기
   ========================================================= */
let extraCount = 0;
function normalizeCategory(raw, file) {
  if (!raw) return '';
  let name = String(raw).trim();
  if (CATEGORY_ALIASES[name]) name = CATEGORY_ALIASES[name];
  if (!CATEGORIES.some(c => c.name === name)) {
    /* 목록에 없는 분류는 채널을 자동으로 하나 더 만듦 */
    CATEGORIES.push({ name, slug: 'etc-' + (++extraCount), desc: `${name} 글을 모았어요.` });
    warnings.push(`${file}: 채널 목록에 없는 분류 "${name}" → 채널을 자동으로 추가했어요 (build_site.js의 CATEGORIES에 넣으면 이름표를 정할 수 있어요)`);
  }
  return name;
}
const catOf = name => CATEGORIES.find(c => c.name === name);
const catPage = (name, prefix) => { const c = catOf(name); return c ? `${prefix}news-${c.slug}.html` : `${prefix}news.html`; };
function loadPosts() {
  if (!fs.existsSync(POSTS_DIR)) return [];
  const posts = [];
  for (const file of fs.readdirSync(POSTS_DIR)) {
    if (!/\.md$/i.test(file)) continue;
    const { data, body } = parseFrontMatter(fs.readFileSync(path.join(POSTS_DIR, file), 'utf8'));
    if (data.draft === true || data.draft === 'true') continue;          /* 임시저장 글은 내보내지 않음 */
    if (!data.title) { warnings.push(`${file}: 제목(title)이 없어 건너뜀`); continue; }
    const date = parseDate(data.date);
    if (!date) warnings.push(`${file}: 작성일(date)이 없거나 형식이 달라요 (예: 2026-12-04)`);
    const slug = file.replace(/\.md$/i, '').trim().replace(/\s+/g, '-');
    posts.push({
      file, slug,
      title: String(data.title),
      date,
      category: normalizeCategory(data.category, file),
      summary: data.summary ? String(data.summary) : '',
      image: data.image ? String(data.image) : '',
      body
    });
  }
  posts.sort((a, b) => ((b.date && b.date.iso) || '').localeCompare((a.date && a.date.iso) || '') || a.title.localeCompare(b.title, 'ko'));
  return posts;
}
const postHref = (slug, prefix) => `${prefix}news/${encodeURIComponent(slug)}.html`;

/* =========================================================
   6. 소식 목록 페이지 (news.html)
   ========================================================= */
const PH_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7l8-4 8 4-8 4z"/><path d="M4 7v10l8 4 8-4V7"/><path d="M12 11v10"/></svg>';

function cardImage(post, prefix) {
  if (!post.image) return `<div class="news-thumb news-thumb--empty">${PH_ICON}</div>`;
  return `<div class="news-thumb" data-ph><img src="${esc(assetPath(post.image, prefix))}" alt="" loading="lazy"><div class="ph-empty">${PH_ICON}</div></div>`;
}

function buildNewsList(allPosts, active) {
  const prefix = '';
  const c = chrome(prefix, true);
  const cat = active ? catOf(active) : null;
  const fileName = cat ? `news-${cat.slug}.html` : 'news.html';
  const canonical = absUrl(fileName);
  const posts = cat ? allPosts.filter(p => p.category === cat.name) : allPosts;
  const pageTitle = cat ? `${cat.name} | ${SITE.newsTitle}` : SITE.newsTitle;
  const description = cat ? `${SITE.pageName} ${cat.name}: ${cat.desc}` : SITE.newsDescription;

  /* 채널 버튼: 전체 + 채널들 (글 수 함께 표시) */
  const chip = (label, href, isOn, count) =>
    `<li><a class="chip${isOn ? ' is-on' : ''}" href="${href}"${isOn ? ' aria-current="page"' : ''}>${esc(label)}<span class="chip-count">${count}</span></a></li>`;
  const chips = `<ul class="chips" aria-label="소식 채널">
        ${chip('전체', 'news.html', !cat, allPosts.length)}
        ${CATEGORIES.map(k => chip(k.name, `news-${k.slug}.html`, cat && cat.name === k.name, allPosts.filter(p => p.category === k.name).length)).join('\n        ')}
      </ul>`;

  const cards = posts.length
    ? `<ul class="news-grid">\n${posts.map(p => `      <li>
        <a class="news-card" href="${postHref(p.slug, prefix)}">
          ${cardImage(p, prefix)}
          <div class="news-card-body">
            <p class="news-meta">${p.category ? `<span class="news-cat">${esc(p.category)}</span>` : ''}${p.date ? `<time datetime="${p.date.iso}">${p.date.label}</time>` : ''}</p>
            <h2 class="news-card-title">${esc(p.title)}</h2>
            ${p.summary ? `<p class="news-card-sum">${esc(p.summary)}</p>` : ''}
          </div>
        </a>
      </li>`).join('\n')}\n    </ul>`
    : `<p class="news-empty">${cat ? '아직 이 채널에 올라온 글이 없어요.' : '아직 올라온 소식이 없어요.'}</p>`;

  return `${head({ title: `${pageTitle} | ${SITE.pageName} | ${SITE.publisher}`, description, canonical, ogType: 'website', ogImage: '', prefix })}
<body class="page-sub">
<a class="skip-link" href="#main">본문 바로가기</a>
${c.header}
<main id="main">
  <section class="news-banner">
    <div class="container">
      <nav class="crumbs crumbs--dark" aria-label="현재 위치"><a href="index.html">홈</a><span aria-hidden="true">›</span>${cat
        ? `<a href="news.html">소식</a><span aria-hidden="true">›</span><span aria-current="page">${esc(cat.name)}</span>`
        : '<span aria-current="page">소식</span>'}</nav>
      <h1 class="news-banner-title">${cat ? esc(cat.name) : '소식'}</h1>
      <p class="news-banner-sub">${esc(cat ? cat.desc : SITE.newsDescription)}</p>
    </div>
  </section>
  <section class="section news-list">
    <div class="container">
      <div class="news-head">
        <p class="news-eyebrow">NEWS</p>
        <h2 class="news-head-title">${esc(SITE.pageName)} 소식</h2>
        <span class="news-head-line" aria-hidden="true"></span>
        <p class="news-head-sub">채널을 골라 원하는 글만 모아 보세요.</p>
      </div>
      ${chips}
    ${cards}
    </div>
  </section>
</main>
${c.footer}
${c.mobileBar}
<script src="script.js" defer></script>
</body>
</html>
`;
}

/* =========================================================
   7. 글 페이지 (news/글이름.html)
   ========================================================= */
function buildPost(post) {
  const prefix = '../';
  const c = chrome(prefix, false);
  const canonical = absUrl(`news/${encodeURIComponent(post.slug)}.html`);
  const img = post.image ? assetPath(post.image, prefix) : '';
  const imgAbs = post.image ? (/^https?:/i.test(post.image) ? post.image : absUrl(post.image)) : '';
  const description = post.summary || post.title;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    publisher: { '@type': 'Organization', name: SITE.publisher }
  };
  if (post.date) jsonLd.datePublished = post.date.iso;
  if (post.summary) jsonLd.description = post.summary;
  if (imgAbs) jsonLd.image = imgAbs;

  const bodyHtml = markdownToHtml(post.body, prefix, post.file);
  const buttons = [
    SITE.formUrl ? `<a class="btn btn-primary" href="${esc(SITE.formUrl)}" target="_blank" rel="noopener">견적 문의하기</a>` : '',
    SITE.phone ? `<a class="btn btn-ghost" href="tel:${SITE.phone.replace(/[^\d+]/g, '')}">전화 상담 ${esc(SITE.phone)}</a>` : ''
  ].filter(Boolean).join('\n          ');

  return `${head({ title: `${post.title} | ${SITE.pageName} 소식 | ${SITE.publisher}`, description, canonical, ogType: 'article', ogImage: imgAbs, prefix, jsonLd })}
<body class="page-sub">
<a class="skip-link" href="#main">본문 바로가기</a>
${c.header}
<main id="main">
  <article class="post">
    <div class="container post-wrap">
      <nav class="crumbs" aria-label="현재 위치"><a href="../index.html">홈</a><span aria-hidden="true">›</span><a href="../news.html">소식</a><span aria-hidden="true">›</span><span aria-current="page">${esc(post.title)}</span></nav>
      <header class="post-head">
        <p class="news-meta">${post.category ? `<a class="news-cat" href="${catPage(post.category, prefix)}">${esc(post.category)}</a>` : ''}${post.date ? `<time datetime="${post.date.iso}">${post.date.label}</time>` : ''}</p>
        <h1 class="post-title">${esc(post.title)}</h1>
        ${post.summary ? `<p class="post-sum">${esc(post.summary)}</p>` : ''}
      </header>
      ${img ? `<figure class="post-cover" data-ph><img src="${esc(img)}" alt="" fetchpriority="high"><div class="ph-empty">${PH_ICON}</div></figure>` : ''}
      <div class="prose">
${bodyHtml}
      </div>
      <aside class="post-cta" aria-label="상담 안내">
        <p class="post-cta-title">서울 전지역 및 수도권 유품정리, 편하게 문의하세요</p>
        <div class="post-cta-btns">
          ${buttons}
        </div>
      </aside>
      <nav class="post-back" aria-label="돌아가기">
        <a href="../news.html">← 소식 목록</a>
        <a href="../index.html">${esc(SITE.pageName)} 안내로 돌아가기</a>
      </nav>
    </div>
  </article>
</main>
${c.footer}
${c.mobileBar}
<script src="../script.js" defer></script>
</body>
</html>
`;
}

/* =========================================================
   8. 실행
   ========================================================= */
function main() {
  fs.rmSync(DIST, { recursive: true, force: true });
  copyDir(ROOT, DIST);

  /* 복사한 index.html: 메뉴에 '소식' 추가 + 공개 주소 채우기 */
  const distIndex = path.join(DIST, 'index.html');
  fs.writeFileSync(distIndex, fillUrl(addNewsLink(fixNewsLink(fs.readFileSync(distIndex, 'utf8'), ''), '', false)));

  const posts = loadPosts();
  fs.writeFileSync(path.join(DIST, 'news.html'), buildNewsList(posts, null));
  for (const k of CATEGORIES) fs.writeFileSync(path.join(DIST, `news-${k.slug}.html`), buildNewsList(posts, k.name));

  /* 관리 화면의 '분류' 선택지를 채널 목록과 똑같이 맞춤 */
  const distConfig = path.join(DIST, 'admin', 'config.yml');
  if (fs.existsSync(distConfig)) {
    fs.writeFileSync(distConfig, fs.readFileSync(distConfig, 'utf8')
      .replace(/(name:\s*category[\s\S]*?options:\s*)\[[^\]]*\]/, `$1[${CATEGORIES.map(k => k.name).join(', ')}]`));
  }
  fs.mkdirSync(path.join(DIST, 'news'), { recursive: true });
  for (const p of posts) fs.writeFileSync(path.join(DIST, 'news', p.slug + '.html'), buildPost(p));

  /* robots.txt: 공개 주소 채우기 */
  const robots = path.join(DIST, 'robots.txt');
  if (fs.existsSync(robots)) fs.writeFileSync(robots, fillUrl(fs.readFileSync(robots, 'utf8')));

  /* sitemap.xml: 첫 페이지 + 소식 목록 + 모든 글 (사내용이면 만들지 않음) */
  const sitemapPath = path.join(DIST, 'sitemap.xml');
  if (SITE.noindex) {
    fs.rmSync(sitemapPath, { force: true });
  } else {
    const today = new Date().toISOString().slice(0, 10);
    const urls = [
      { loc: absUrl(''), lastmod: today },
      { loc: absUrl('news.html'), lastmod: (posts[0] && posts[0].date && posts[0].date.iso) || today },
      ...CATEGORIES.map(k => {
        const first = posts.find(p => p.category === k.name);
        return { loc: absUrl(`news-${k.slug}.html`), lastmod: (first && first.date && first.date.iso) || today };
      }),
      ...posts.map(p => ({ loc: absUrl(`news/${encodeURIComponent(p.slug)}.html`), lastmod: p.date ? p.date.iso : today }))
    ];
    fs.writeFileSync(sitemapPath, `<?xml version="1.0" encoding="UTF-8"?>
${HAS_URL ? '' : '<!-- 공개 주소가 정해지면 build_site.js 맨 위 SITE_URL_SETTING에 적고 다시 실행하세요. -->\n'}<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(u => `  <url>\n    <loc>${esc(u.loc)}</loc>\n    <lastmod>${u.lastmod}</lastmod>\n  </url>`).join('\n')}
</urlset>
`);
  }

  console.log(`완료: 소식 글 ${posts.length}개 → dist/news.html, dist/news/`);
  console.log(`공개 주소: ${SITE_URL}${HAS_URL ? '' : ' (아직 정해지지 않음)'}`);
  if (warnings.length) { console.log('\n확인해 주세요:'); warnings.forEach(w => console.log(' - ' + w)); }
}

main();
