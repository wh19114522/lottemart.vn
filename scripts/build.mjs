#!/usr/bin/env node
/**
 * 构建：site/ + public/ + data/ + bp/ → dist/
 *
 *   npm run build
 *
 * 规则：
 *  - site/**       → dist/**（页面与前端资源）
 *  - public/**     → dist/**（_headers / _redirects / favicon / bp）
 *  - data/**       → dist/data/**（商品数据）
 *  - /checkout     → 同时生成 dist/checkout.html 与 dist/checkout/index.html（两种形态都 200）
 */
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST = path.join(ROOT, 'dist');

/* 站点对外域名：canonical / og:url / sitemap 都用它。
 * 优先级：环境变量 SITE_ORIGIN > wrangler.toml 的 SITE_ORIGIN > 默认 lottemart.cfd
 * 换域名时只改这一处（或部署时设 SITE_ORIGIN），不要写死在页面里。 */
const SITE_ORIGIN = (() => {
  if (process.env.SITE_ORIGIN) return String(process.env.SITE_ORIGIN).replace(/\/+$/, '');
  try {
    const wr = fs.readFileSync(path.join(ROOT, 'wrangler.toml'), 'utf8');
    const m = wr.match(/^\s*SITE_ORIGIN\s*=\s*"([^"]+)"/m);
    if (m) return m[1].replace(/\/+$/, '');
  } catch (e) {}
  return 'https://lottemart.cfd';
})();

const log = (...a) => console.log('[build]', ...a);

const rmrf = (p) => fs.rmSync(p, { recursive: true, force: true });
const ensure = (p) => fs.mkdirSync(p, { recursive: true });

const copyDir = (src, dest) => {
  if (!fs.existsSync(src)) return 0;
  let n = 0;
  ensure(dest);
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) n += copyDir(s, d);
    else {
      fs.copyFileSync(s, d);
      n++;
    }
  }
  return n;
};

const main = () => {
  const t0 = Date.now();
  rmrf(DIST);
  ensure(DIST);

  const nSite = copyDir(path.join(ROOT, 'site'), DIST);
  log(`site → dist : ${nSite} 个文件`);

  const nPublic = copyDir(path.join(ROOT, 'public'), DIST);
  log(`public → dist : ${nPublic} 个文件`);

  const nData = copyDir(path.join(ROOT, 'data'), path.join(DIST, 'data'));
  log(`data → dist/data : ${nData} 个文件`);

  // /checkout 双形态：/checkout 与 /checkout/ 都 200（不 301）
  const checkoutSrc = path.join(DIST, 'checkout.html');
  if (fs.existsSync(checkoutSrc)) {
    ensure(path.join(DIST, 'checkout'));
    fs.copyFileSync(checkoutSrc, path.join(DIST, 'checkout', 'index.html'));
    log('/checkout 双形态已生成');
  }

  /* ---- 静态资源指纹：/assets/* 头里是 immutable（一年），改名或用 ?v= 才能让老访客换到新代码
   *      这里给 HTML 里的 css/js 引用加上 ?v=<commit-time>，HTML 本身 no-cache，所以每次部署都会生效 */
  let commitShort = '';
  try {
    commitShort = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim();
  } catch (e) {}
  const assetVer = (commitShort || 'v') + '-' + Date.now().toString(36).slice(-4);
  let patched = 0;
  const stampHtml = (dir) => {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, ent.name);
      if (ent.isDirectory()) {
        if (ent.name === 'data' || ent.name === 'bp') continue;
        stampHtml(p);
        continue;
      }
      if (!ent.name.endsWith('.html')) continue;
      const src = fs.readFileSync(p, 'utf8');
      const out = src.replace(/(\/assets\/[\w.-]+\.(?:js|css))(?=["')])/g, `$1?v=${assetVer}`);
      if (out !== src) {
        fs.writeFileSync(p, out, 'utf8');
        patched++;
      }
    }
  };
  stampHtml(DIST);
  log(`assets 版本号 ?v=${assetVer}（改写了 ${patched} 个 HTML）`);

  /* =========================================================================
   * 首页 SSR 注入：把爬虫（不执行 JS 的 facebookexternalhit / AI 抓取器）需要的一切
   * 直接写进静态 HTML —— title / description / OG 全套 / JSON-LD / 首屏商品文本。
   * 用户浏览器里画面完全不变（JS 跑完会覆盖 .lm-main）。
   * ====================================================================== */
  const readDistJson = (f, fb) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(DIST, 'data', f), 'utf8'));
    } catch (e) {
      return fb;
    }
  };
  const esc = (s) =>
    String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const vnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + '₫';

  const home = readDistJson('home.json', {});
  const deals30 = readDistJson('deals30.json', { items: [] });
  const items = (deals30.items || []).slice(0, 12);
  const cIdx = path.join(DIST, 'index.html');
  if (fs.existsSync(cIdx) && (deals30.items || []).length) {
    let h = fs.readFileSync(cIdx, 'utf8');
    const origin = SITE_ORIGIN;
    const title = 'LOTTE Mart Việt Nam — Đi chợ online, giao nhanh 2 giờ';
    const desc =
      `Deal 3 Chấm — Giảm Đến 70%: ${items
        .slice(0, 5)
        .map((x) => x.n)
        .join(', ')}… Cùng ${deals30.items.length} sản phẩm giảm giá, miễn phí vận chuyển nội thành TP.HCM & Hà Nội.`;
    const heroImg = (home.hero || [])[0]?.img || '/assets/promo-hero.jpg';

    const ld = {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: deals30.title || 'Deal 3 Chấm — Giảm Đến 70%',
      numberOfItems: deals30.items.length,
      itemListElement: items.map((x, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        item: {
          '@type': 'Product',
          name: x.n,
          url: `${origin}${x.u}`,
          image: x.im ? `https://img.lottemart.cfd/media/catalog/product/cache/300x300/${x.im}` : undefined,
          offers: { '@type': 'Offer', price: String(x.p), priceCurrency: 'VND' },
        },
      })),
    };

    /* 首屏兜底：JS 没跑 / 跑超时，爬虫也能读到真实文字与价格 */
    const ssrBlock = `<div class="container lm-ssr"><h1>${esc(deals30.title || 'Deal 3 Chấm — Giảm Đến 70%')}</h1>
<p class="lm-ssr-sub">${esc(deals30.subtitle || '')}</p>
<ul class="lm-ssr-list">${items
      .map((x) => `<li><a href="${esc(x.u)}">${esc(x.n)}</a> — <strong>${vnd(x.p)}</strong> <del>${vnd(x.l)}</del></li>`)
      .join('')}</ul>
<p>LOTTE Mart Việt Nam — Đi chợ online, giao nhanh 2 giờ. Miễn phí vận chuyển nội thành TP.HCM &amp; Hà Nội.</p></div>`;

    /* 先按行剔除模板里已有的 description / og:* / twitter:* / canonical，避免重复标签 */
    h = h
      .split('\n')
      .filter(
        (line) =>
          !/^\s*<meta\s+(?:name="description"|property="og:[^"]+"|name="twitter:[^"]+")/i.test(line) &&
          !/^\s*<link\s+rel="canonical"/i.test(line)
      )
      .join('\n');

    h = h
      .replace(/<title>.*?<\/title>/is, `<title>${esc(title)}</title>`)
      .replace(
        '</head>',
        `  <meta name="description" content="${esc(desc)}">
  <meta property="og:title" content="LOTTE Mart Việt Nam — Deal 3 Chấm Giảm Đến 70%">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:image" content="${esc(heroImg)}">
  <meta property="og:url" content="${origin}/">
  <meta property="og:site_name" content="LOTTE Mart Việt Nam">
  <meta property="og:type" content="website">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${esc(heroImg)}">
  <link rel="canonical" href="${origin}/">
  <script type="application/ld+json">${JSON.stringify(ld)}</script>
</head>`
      )
      .replace('<main class="lm-main"></main>', `<main class="lm-main">${ssrBlock}</main>`);
    fs.writeFileSync(cIdx, h, 'utf8');
    log(`首页 SSR 注入：${items.length} 个商品 + OG 全套 + JSON-LD`);
  }

  /* =========================================================================
   * sitemap：静态页 + 类目 + 商品（分片，每片 1000，避免超大文件）
   * ====================================================================== */
  {
    const SITE = SITE_ORIGIN;
    const search = readDistJson('search.json', []);
    const menu = readDistJson('menu.json', {});
    const urls = [];

    const staticPages = ['/', '/search', '/cart', '/login', '/register', '/faq', '/about-us', '/privacy'];
    for (const u of staticPages) urls.push({ loc: SITE + u, pri: u === '/' ? '1.0' : '0.6' });

    const walkCats = (nodes) => {
      for (const n of nodes || []) {
        if (n && n.url) urls.push({ loc: SITE + n.url, pri: '0.6' });
        if (n && n.children) walkCats(n.children);
      }
    };
    walkCats(menu.nodes || []);

    for (const it of search) if (it && it.u) urls.push({ loc: SITE + it.u, pri: '0.8' });

    const CHUNK = 1000;
    const chunks = [];
    for (let i = 0; i < urls.length; i += CHUNK) chunks.push(urls.slice(i, i + CHUNK));
    const xmlUrl = (u) => `  <url><loc>${u.loc.replace(/&/g, '&amp;')}</loc><priority>${u.pri}</priority></url>`;
    chunks.forEach((c, i) => {
      const body = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${c
        .map(xmlUrl)
        .join('\n')}\n</urlset>\n`;
      fs.writeFileSync(path.join(DIST, `sitemap-${i + 1}.xml`), body, 'utf8');
    });
    const idx = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${chunks
      .map((_, i) => `  <sitemap><loc>${SITE}/sitemap-${i + 1}.xml</loc></sitemap>`)
      .join('\n')}\n</sitemapindex>\n`;
    fs.writeFileSync(path.join(DIST, 'sitemap.xml'), idx, 'utf8');

    const rb = path.join(DIST, 'robots.txt');
    const rbOld = fs.existsSync(rb) ? fs.readFileSync(rb, 'utf8') : 'User-agent: *\nAllow: /\n';
    if (!/Sitemap:/i.test(rbOld)) fs.writeFileSync(rb, rbOld.trimEnd() + `\n\nSitemap: ${SITE}/sitemap.xml\n`, 'utf8');

    log(`sitemap：${urls.length} 个 URL → ${chunks.length} 个分片 + sitemap.xml`);
  }

  // 必备文件自检
  const must = ['_headers', '_redirects', 'index.html', 'checkout.html', 'order.html', 'product.html', 'category.html', '404.html', 'favicon.ico', 'bp/connector.js', 'bp/config.json', 'bp/connector.css', 'data/menu.json', 'data/home.json', 'sitemap.xml'];
  const missing = must.filter((f) => !fs.existsSync(path.join(DIST, f)));
  if (missing.length) {
    console.error('[build] 缺少文件：', missing.join(', '));
    process.exit(1);
  }

  const files = (function count(dir) {
    let n = 0;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) n += e.isDirectory() ? count(path.join(dir, e.name)) : 1;
    return n;
  })(DIST);

  const size = (function sum(dir) {
    let n = 0;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) n += e.isDirectory() ? sum(path.join(dir, e.name)) : fs.statSync(path.join(dir, e.name)).size;
    return n;
  })(DIST);

  /* ---- 部署指纹：/version.json（用来确认线上跑的是哪一次构建） ---- */
  let commit = '';
  try {
    commit = execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim();
  } catch (e) {}
  const cfgSrc = fs.readFileSync(path.join(ROOT, 'site', 'assets', 'config.js'), 'utf8');
  const cfgRate = Number((cfgSrc.match(/discountRate:\s*([\d.]+)/) || [])[1] || 1);
  const countDealItems = (f) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(ROOT, 'data', f), 'utf8')).items.length;
    } catch (e) {
      return 0;
    }
  };
  const deal30Count = countDealItems('deals30.json');
  const stamp = {
    commit,
    builtAt: new Date().toISOString(),
    files,
    siteOrigin: SITE_ORIGIN,
    features: {
      safePage: false,
      cloak: false,
      discountRate: cfgRate,
      discountScope: cfgRate < 1 ? 'site-wide' : `deals-only(${deal30Count})`,
      freeShipping: false,
      freeShipThreshold: 100000,
      shippingFee: 15000,
      deals30: deal30Count,
      ssr: true,
      sitemap: true,
    },
  };
  fs.writeFileSync(path.join(DIST, 'version.json'), JSON.stringify(stamp, null, 2), 'utf8');
  log(`version.json：commit=${commit || '?'} builtAt=${stamp.builtAt}`);

  log(`完成：dist/ ${files} 个文件，${(size / 1e6).toFixed(1)} MB，${((Date.now() - t0) / 1000).toFixed(1)}s`);
  if (files > 20000) {
    console.warn('[build] ⚠ 超过 Cloudflare Pages 20000 文件上限，请减少数据分片');
    process.exit(1);
  }
};

main();
