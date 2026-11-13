// STX delivers FREE all over Bangladesh.
// Product price = total price. No hidden charges.
// If customer refuses delivery, they pay the courier's return fee directly to the delivery man.

export const SHIPPING_FEE = 0; // Always free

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
        couponMessage = `৳${coupon.value} off`;
      } else if (coupon.type === "bogo") {
        const cheapest = Math.min(...lines.map((l) => l.unitPrice));
        discount = Math.round(cheapest);
        couponMessage = "Cheapest item free!";
      }
    }
  }

  const afterDiscount = subtotal - discount;
  const total = afterDiscount; // shippingFee always 0

  return {
    lines,
    subtotal,
    discount,
    shippingFee: 0,
    total,
    couponCode: coupon ? coupon.code : null,
    couponMessage,
  };
}
