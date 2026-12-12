#!/usr/bin/env node
/**
 * 从已抓取的源站数据里整理「浏览量最多」的商品表格
 *
 *   node scripts/top-viewed.mjs [数量，默认 100]
 *
 * 数据来源：data/p/*.json（每个商品的详情分片，字段 viewed 来自源站 ext_viewed）
 * 输出：
 *   reports/top-viewed.md    Markdown 表格（可直接贴文档）
 *   reports/top-viewed.csv   CSV（UTF-8 BOM，Excel 直接打开不乱码）
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');
const DATA = path.join(ROOT, 'data');
const OUT = path.join(ROOT, 'reports');
const N = Number(process.argv[2] || 100);

const SOURCE = 'https://www.lottemart.vn';
const SITE = 'https://lottemartvn.pages.dev';

const readJson = (f, fb) => {
  try {
    return JSON.parse(fs.readFileSync(f, 'utf8'));
  } catch (e) {
    return fb;
  }
};

/* ---- 1. 汇总所有商品 ---- */
const items = [];
for (const f of fs.readdirSync(path.join(DATA, 'p'))) {
  if (!f.endsWith('.json')) continue;
  const shard = readJson(path.join(DATA, 'p', f), {});
  for (const k of Object.keys(shard)) {
    const p = shard[k];
    if (!p || !p.id) continue;
    items.push({
      id: String(p.id),
      name: String(p.name || '').trim(),
      url: String(p.url || ''),
      list: Number(p.list) || 0,
      price: Number(p.price) || 0,
      viewed: Number(p.viewed) || 0,
      sold: Number(p.sold) || 0,
      rating: Number(p.rating) || 0,
      reviews: Number(p.reviews) || 0,
      brand: String(p.brand || '').trim(),
      cat: String(p.catName || '').trim(),
    });
  }
}

/* ---- 2. 70% 专区商品 id ---- */
const deals = new Set((readJson(path.join(DATA, 'deals70.json'), { items: [] }).items || []).map((x) => String(x.i)));

/* ---- 3. 按浏览量排序 ---- */
const seen = new Set();
const top = items
  .filter((x) => (seen.has(x.id) ? false : seen.add(x.id)))
  .filter((x) => x.viewed > 0)
  .sort((a, b) => b.viewed - a.viewed || b.sold - a.sold)
  .slice(0, N);

/* ---- 4. 输出 ---- */
const vnd = (n) => new Intl.NumberFormat('vi-VN').format(Math.round(n || 0)) + ' ₫';

const rows = top.map((x, i) => ({
  rank: i + 1,
  name: x.name,
  list: vnd(x.list),
  price: vnd(x.price),
  off: x.list > x.price ? `-${Math.round((1 - x.price / x.list) * 100)}%` : '',
  viewed: x.viewed,
  sold: x.sold,
  rating: x.rating ? `${x.rating.toFixed(1)} (${x.reviews})` : '',
  cat: x.cat,
  brand: x.brand,
  deal: deals.has(x.id) ? '是' : '',
  src: SOURCE + x.url,
  site: SITE + x.url,
}));

fs.mkdirSync(OUT, { recursive: true });

const esc = (s) => String(s).replace(/\|/g, '\\|');
const md = [
  `# 源站浏览量最多的商品（Top ${rows.length}）`,
  '',
  `- 数据源：原站商品详情接口 \`ext_viewed\` 字段（抓取快照：data/p/*.json）`,
  `- 站内商品总数：${items.length.toLocaleString('zh-CN')}，其中有浏览量的：${items.filter((x) => x.viewed > 0).length.toLocaleString('zh-CN')}`,
  `- 标价 = 源站标价；现价 = 本站售价（3 折专区商品为标价 ×0.3，其余等于标价）`,
  '',
  '| # | 商品名称 | 标价 | 现价 | 折扣 | 浏览量 | 已售 | 评分 | 类目 | 3折 | 源站链接 |',
  '|---|---|---|---|---|---|---|---|---|---|---|',
  ...rows.map(
    (r) =>
      `| ${r.rank} | ${esc(r.name)} | ${r.list} | ${r.price} | ${r.off} | **${r.viewed.toLocaleString('vi-VN')}** | ${r.sold} | ${r.rating} | ${esc(r.cat)} | ${r.deal} | [打开](${r.src}) |`
  ),
  '',
].join('\n');
fs.writeFileSync(path.join(OUT, 'top-viewed.md'), md, 'utf8');

const csvEsc = (s) => `"${String(s == null ? '' : s).replace(/"/g, '""')}"`;
const csv = [
  ['排名', '商品名称', '标价', '现价', '折扣', '浏览量', '已售', '评分', '评价数', '类目', '品牌', '3折专区', '商品ID', '源站链接', '本站链接'].map(csvEsc).join(','),
  ...top.map((x, i) =>
    [
      i + 1,
      x.name,
      x.list,
      x.price,
      x.list > x.price ? `-${Math.round((1 - x.price / x.list) * 100)}%` : '',
      x.viewed,
      x.sold,
      x.rating,
      x.reviews,
      x.cat,
      x.brand,
      deals.has(x.id) ? '是' : '',
      x.id,
      SOURCE + x.url,
      SITE + x.url,
    ].map(csvEsc).join(',')
  ),
].join('\r\n');
fs.writeFileSync(path.join(OUT, 'top-viewed.csv'), '\uFEFF' + csv, 'utf8');

/* ---- 5. 控制台预览 ---- */
console.log(`[top-viewed] 商品 ${items.length} 个（有浏览量 ${items.filter((x) => x.viewed > 0).length}），输出 Top ${rows.length}`);
console.log('reports/top-viewed.md  ·  reports/top-viewed.csv\n');
for (const r of rows.slice(0, 20)) {
  console.log(String(r.rank).padStart(3) + '  ' + String(r.viewed).padStart(6) + ' 次  ' + r.list.padEnd(12) + '  ' + r.name.slice(0, 52));
}
