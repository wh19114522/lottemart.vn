/**
 * /img/<path> —— 图片兜底代理（同源，绕开源站 WAF 的 IP/地区封锁）
 *
 * 背景：2026-12-13 起 www.lottemart.vn 挂上 Imperva Incapsula，非越南出口 IP 直接
 *       403 "Request unsuccessful"，全站商品图/横幅全挂。
 *       同一路径在 cdn.lottemart.vn 仍返回 200。
 *
 * 策略：图片默认直连 cdn.lottemart.vn（快、零成本）；
 *       前端 <img> 的 error 事件会把它切到 /img/<path>，由这里在边缘代取并长缓存。
 *
 *   /img/media/catalog/product/cache/300x300/4/9/xxx.webp
 *     → https://cdn.lottemart.vn/media/catalog/product/cache/300x300/4/9/xxx.webp
 *     → 失败再试 https://www.lottemart.vn/...（有的图只在主站有）
 */
const HOSTS = ['https://cdn.lottemart.vn', 'https://www.lottemart.vn'];

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/* 1x1 透明 WebP：源站两份都取不到时返回它，避免页面出现破图图标 */
const BLANK = Uint8Array.from([
  0x52, 0x49, 0x46, 0x46, 0x1a, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x4c, 0x0d, 0x00, 0x00,
  0x00, 0x2f, 0x00, 0x00, 0x00, 0x10, 0x07, 0x10, 0x11, 0x11, 0x88, 0x88, 0xfe, 0x07, 0x00,
]);

export async function onRequest(context) {
  const { request } = context;
  const url = new URL(request.url);
  const rest = decodeURIComponent(url.pathname.replace(/^\/img\/?/, ''));

  if (!rest || /^https?:/i.test(rest)) {
    return new Response('bad request', { status: 400 });
  }
  /* 只允许图片路径，避免被当成通用代理 */
  if (!/^media\/|^assets\//i.test(rest) && !/\.(jpe?g|png|webp|gif|svg|avif)$/i.test(rest)) {
    return new Response('forbidden', { status: 403 });
  }

  for (const host of HOSTS) {
    try {
      const r = await fetch(`${host}/${rest}`, {
        headers: { 'User-Agent': UA, Accept: 'image/avif,image/webp,image/*,*/*;q=0.8' },
        cf: { cacheEverything: true, cacheTtl: 604800, cacheKey: `${host}/${rest}` },
      });
      const type = r.headers.get('content-type') || '';
      if (r.ok && /^image\//i.test(type)) {
        return new Response(r.body, {
          status: 200,
          headers: {
            'Content-Type': type,
            'Cache-Control': 'public, max-age=31536000, immutable',
            'X-Img-Source': new URL(host).host,
            'Access-Control-Allow-Origin': '*',
          },
        });
      }
    } catch (e) {
      /* 换下一档 */
    }
  }

  return new Response(BLANK, {
    status: 200,
    headers: {
      'Content-Type': 'image/webp',
      'Cache-Control': 'public, max-age=300',
      'X-Img-Source': 'blank',
    },
  });
}
