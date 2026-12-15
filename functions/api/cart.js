/**
 * GET /api/cart
 *
 * 契约 §5.2：结构与 window.__BP_CART__ 完全一致。
 * 运费口径与前端一致：小计 ≥ FREE_SHIP_THRESHOLD 免运费，否则收 SHIPPING_FEE。
 * （改门槛只改这里 + site/assets/config.js，两处必须同值）
 */
const FREE_SHIP_THRESHOLD = 100000;
const SHIPPING_FEE = 15000;

const readCookie = (request, name) => {
  const raw = request.headers.get('Cookie') || '';
  const m = raw.match(new RegExp('(?:^|;\\s*)' + name + '=([^;]*)'));
  return m ? decodeURIComponent(m[1]) : '';
};

const fmtVnd = (n) => new Intl.NumberFormat('vi-VN').format(Math.round(Number(n) || 0)) + ' ₫';

export async function onRequestGet({ request }) {
  let items = [];
  try {
    const raw = readCookie(request, 'lm_cart');
    const arr = JSON.parse(raw || '[]');
    if (Array.isArray(arr)) {
      items = arr
        .filter((it) => it && it.id)
        .slice(0, 60)
        .map((it) => ({
          id: String(it.id),
          name: String(it.name || ''),
          qty: Math.max(1, Math.min(99, Number(it.qty) || 1)),
          price: Math.max(0, Math.round(Number(it.price) || 0)),
        }));
    }
  } catch (e) {
    items = [];
  }

  let order = '';
  try {
    order = readCookie(request, 'lm_ord');
  } catch (e) {}

  if (!order) {
    const d = new Date();
    const p = (n) => String(n).padStart(2, '0');
    order = `ORD-${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;
  }

  const subtotal = items.reduce((n, it) => n + it.price * it.qty, 0);
  /* 空车不收运费；小计 ≥ 门槛免运费，否则收 SHIPPING_FEE */
  const shipping = subtotal <= 0 || subtotal >= FREE_SHIP_THRESHOLD ? 0 : SHIPPING_FEE;
  const total = subtotal + shipping;

  return Response.json(
    {
      order_number: order,
      currency: 'VND',
      subtotal,
      shipping,
      shipping_fee: SHIPPING_FEE,
      free_ship_threshold: FREE_SHIP_THRESHOLD,
      total,
      total_amount: fmtVnd(total),
      items: items.map((it) => ({ name: it.name, qty: it.qty, price: it.price })),
      locale: 'vi',
      _items: items,
    },
    {
      headers: {
        'Cache-Control': 'no-store',
        'Set-Cookie': `lm_ord=${encodeURIComponent(order)}; Path=/; Max-Age=1209600; SameSite=Lax`,
      },
    }
  );
}
