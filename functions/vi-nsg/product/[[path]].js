/**
 * /vi-nsg/product/<url_key>-p<id> → 200 直出 product.html，并把内容注入静态 HTML
 *
 * 为什么要注入：前端是"JS 空壳"（HTML 里只有 <main class="lm-main"></main>），
 * 而 facebookexternalhit / AI 抓取器 / 部分审核爬虫**不执行 JS**，看不到商品名、价格、图片。
 * 这里在边缘把 title / description / OG 全套 / JSON-LD / 首屏文本写进 HTML，
 * 浏览器里的渲染结果完全不变（JS 跑完会覆盖 .lm-main）。
 */
const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const vnd = (n) => new Intl.NumberFormat('vi-VN').format(Number(n) || 0) + '₫';

export async function onRequest({ env, request }) {
  const url = new URL(request.url);
  const res = await env.ASSETS.fetch(new URL('/product.html', request.url));
  const baseHeaders = { ...Object.fromEntries(res.headers), 'Content-Type': 'text/html; charset=utf-8' };

  let html = await res.text();
  const m = url.pathname.match(/-p(\d+)\/?$/);
  const id = m ? m[1] : '';
  if (!id) return new Response(html, { status: 200, headers: baseHeaders });

  let p = null;
  try {
    const shard = await (
      await env.ASSETS.fetch(new URL(`/data/p/${Number(id) % 100}.json`, request.url))
    ).json();
    p = shard[String(id)] || null;
  } catch (e) {
    p = null;
  }
  if (!p) return new Response(html, { status: 200, headers: baseHeaders });

  const name = String(p.name || '');
  const desc = String(p.shortDescription || p.description || name).slice(0, 160);
  const gallery = (p.gallery || []).filter(Boolean).map((u) =>
    String(u).replace(/^https?:\/\/www\.lottemart\.vn\//i, 'https://cdn.lottemart.vn/')
  );
  const abs = (u) => {
    const s = String(u || '').replace(/^https?:\/\/www\.lottemart\.vn\//i, 'https://cdn.lottemart.vn/');
    return /^https?:/i.test(s) ? s : new URL(s || '/assets/promo-hero.jpg', url.origin).href;
  };
  const img = abs(gallery[0] || p.img || '/assets/promo-hero.jpg');
  const price = Number(p.price) || 0;
  const list = Number(p.list) || price;
  const title = `${name} — ${vnd(price)} | LOTTE Mart Việt Nam`;

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name,
    sku: String(p.sku || ''),
    image: gallery.length ? gallery.map(abs) : [img],
    description: desc,
    brand: { '@type': 'Brand', name: String(p.brand || 'LOTTE Mart') },
    offers: {
      '@type': 'Offer',
      price: String(price),
      priceCurrency: 'VND',
      availability: p.inStock === false ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
      url: url.href,
    },
  };
  if (p.rating) {
    ld.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: String(p.rating),
      reviewCount: String(p.reviews || 1),
    };
  }

  /* 首屏兜底：JS 未执行/超时时，爬虫也能读到真实商品信息 */
  const ssrBlock = `<div class="container lm-ssr"><h1>${esc(name)}</h1>
<p class="lm-ssr-price"><strong>${vnd(price)}</strong>${
    list > price ? ` <del>${vnd(list)}</del> <span class="off">-${Math.round((1 - price / list) * 100)}%</span>` : ''
  }</p>
${gallery.length ? `<img src="${esc(img)}" alt="${esc(name)}" width="300" height="300">` : ''}
<p class="lm-ssr-desc">${esc(desc)}</p>
<p>${esc(String(p.brand || ''))}${p.origin ? ' · ' + esc(String(p.origin)) : ''}${
    p.inStock === false ? ' · Hết hàng' : ' · Còn hàng'
  }</p></div>`;

  html = html
    .replace(/<title>.*?<\/title>/is, `<title>${esc(title)}</title>`)
    .replace(
      '</head>',
      `  <meta name="description" content="${esc(desc)}">
  <meta property="og:type" content="product">
  <meta property="og:title" content="${esc(name)}">
  <meta property="og:description" content="${esc(desc)}">
  <meta property="og:image" content="${esc(img)}">
  <meta property="og:url" content="${esc(url.href)}">
  <meta property="og:site_name" content="LOTTE Mart Việt Nam">
  <meta property="product:price:amount" content="${esc(price)}">
  <meta property="product:price:currency" content="VND">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${esc(img)}">
  <link rel="canonical" href="${esc(url.href)}">
  <script type="application/ld+json">${JSON.stringify(ld)}</script>
</head>`
    )
    .replace('<main class="lm-main"></main>', `<main class="lm-main">${ssrBlock}</main>`);

  return new Response(html, { status: 200, headers: baseHeaders });
}
