export const SHIPPING_THRESHOLD = 5000;
export const SHIPPING_FEE = 200;

export type CartLine = {
  productId: string;
  name: string;
  variant: string;
  qty: number;
  unitPrice: number;
  image: string;
};

export type Quote = {
  lines: CartLine[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  couponCode: string | null;
  couponMessage: string | null;
};

export type CouponDoc = {
  code: string;
  type: "percent" | "fixed" | "bogo";
  value: number;
  minOrder: number;
  maxDiscount: number | null;
  expiresAt: Date | null;
  active: boolean;
};

export function computeQuote(lines: CartLine[], coupon: CouponDoc | null): Quote {
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.qty, 0);
  let discount = 0;
  let couponMessage: string | null = null;

  if (coupon && coupon.active) {
    const expired = coupon.expiresAt && new Date(coupon.expiresAt) < new Date();
    const underMin = subtotal < coupon.minOrder;
    if (!expired && !underMin) {
      if (coupon.type === "percent") {
        discount = Math.round((subtotal * coupon.value) / 100);
        if (coupon.maxDiscount) discount = Math.min(discount, coupon.maxDiscount);
        couponMessage = `${coupon.value}% off`;
      } else if (coupon.type === "fixed") {
        discount = Math.min(coupon.value, subtotal);
        couponMessage = `Rs ${coupon.value} off`;
      } else if (coupon.type === "bogo") {
        // cheapest item free
        const cheapest = Math.min(...lines.map((l) => l.unitPrice));
        discount = Math.round(cheapest);
        couponMessage = "Cheapest item free!";
      }
    }
  }

  const afterDiscount = subtotal - discount;
  const shippingFee = afterDiscount >= SHIPPING_THRESHOLD ? 0 : SHIPPING_FEE;
  const total = afterDiscount + shippingFee;

  return {
    lines,
    subtotal,
    discount,
    shippingFee,
    total,
    couponCode: coupon ? coupon.code : null,
    couponMessage,
  };
}
