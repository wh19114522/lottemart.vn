/* =============================================================================
 * 全站配置（改这里就够了）
 * ========================================================================== */
window.LM_CONFIG = {
  /* ---- Facebook Pixel ----
   * 填上 Pixel ID 才会注入 fbq；留空 = 完全不打点（页面行为不受影响）
   * 当前：1514641773877894（全站唯一来源：只在这里改，pixel.js 不再留兜底值）
   */
  fbPixelId: '1157959110314361',

  /* 逐项开关（true/省略 = 开） */
  pixelEvents: {
    pageView: true,
    viewContent: true,
    addToCart: true,
    initiateCheckout: true,
    purchase: true,
  },

  /* Purchase 去重窗口（小时） */
  purchaseDedupeHours: 24,

  /* 面板挂了、验证屏永远不弹时的兜底（默认关） */
  pixelFireOnSubmitFallback: false,

  /* ---- 站点 ---- */
  siteName: 'LOTTE Mart Việt Nam',
  currency: 'VND',
  locale: 'vi',
  /* 价格口径：售价 = 原价 × discountRate（再取整到 100₫）
   * 当前 1 = 全站按源站标价卖；只有首页「5折专区」里那批精选商品是 3 折（由 scripts/discount-deals.mjs 单独写进数据） */
  discountRate: 1,
  discountLabel: '',
  /* 运费：全站免运费（freeShipThreshold = 0 表示不设门槛，运费恒为 0）
   * 要恢复「满额免运费」：把 freeShipThreshold 改成门槛、shippingFee 改成费用即可，代码无需改动 */
  freeShipThreshold: 0,
  shippingFee: 0,

  /* ---- 进站弹窗（高 CTR 促销页）---- */
  promoModal: {
    enabled: true,
    pages: ['home', 'category', 'product', 'search'],
    delayMs: 800,
    ttlHours: 6,

    /* 文案（与首页唯一专区口径一致：5折专区 = 付 50% = 减 50%，指向 #deals-50） */
    badge: 'Ưu Đãi Lớn Nhất Năm',
    headline: 'DEAL 5 CHẤM — GIẢM 50%',
    heroTitle: '50%',
    heroTitleSub: 'OFF',
    ribbon: 'Giá chỉ còn 50% — Săn ngay!',
    script: 'Tuyển chọn mỗi ngày · số lượng có hạn',
    brand: 'LOTTE MART',
    countdownLabel: 'Ưu đãi kết thúc sau',
    cta: 'Săn ưu đãi ngay',
    ctaHref: '/#deals-50',
    dismiss: 'Để sau',

    /* 卖点（CTR：正品 + Grab 当日达 + 全站免运费 + 快速送达） */
    sellPoints: [
      { icon: 'shield', text: 'Hàng chính hãng' },
      { icon: 'truck', text: 'Grab giao trong ngày' },
      { icon: 'tag', text: 'Miễn phí vận chuyển' },
      { icon: 'star', text: 'Giao nhanh 2 giờ' },
    ],
    subPoints: 'Miễn phí vận chuyển toàn quốc · Nội thành TP.HCM & Hà Nội',

    /* 倒计时：1 小时，同一次会话内不重置 */
    countdown: {
      enabled: true,
      durationMs: 3600000,
      persist: 'session',
      onExpire: 'keep',
    },

    /* 右侧商品拼贴：填 1–3 个商品 id 就固定；留空 = 自动取首页促销商品 */
    productIds: [],
  },

  /* 页脚 / 公司信息（与原站一致） */
  company: {
    name: 'CÔNG TY CỔ PHẦN TRUNG TÂM THƯƠNG MẠI LOTTE VIỆT NAM',
    address: '469 Nguyễn Hữu Thọ, Phường Tân Hưng, TP.Hồ Chí Minh, Việt Nam',
    hours: '8:00 - 21:00',
    phone: '0901 057 057',
    email: 'info@lottemart.vn',
    ceo: 'SHIN JUBACK – Chức danh: Tổng giám đốc',
    license: 'Giấy chứng nhận Đăng ký kinh doanh số 0304741634 do Sở Kế hoạch và Đầu tư Thành phố Hồ Chí Minh cấp ngày 24/10/2006',
    copyright: '© 2023 - Bản quyền của Công ty Cổ phần Trung Tâm Thương Mại LOTTE Việt Nam',
  },
};
