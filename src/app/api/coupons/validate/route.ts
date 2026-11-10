export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Coupon } from "@/models/Coupon";
import { Product } from "@/models/Product";
import { getAuthUser, requireAuth } from "@/lib/auth";
import { computeQuote, type CartLine } from "@/lib/pricing";

const schema = z.object({
  items: z.array(z.object({
    productId: z.string(),
    variant: z.string().default(""),
    qty: z.number().int().min(1).max(20),
  })).min(1),
  couponCode: z.string().max(30).optional(),
});

export async function POST(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;

  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });

  const { items, couponCode } = parsed.data;
  await connectDB();

  // Build lines with live prices
  const lines: CartLine[] = [];
  for (const item of items) {
    const product = await Product.findById(item.productId).lean().catch(() => null);
    if (!product) return Response.json({ error: `Product not found: ${item.productId}` }, { status: 400 });
    let unitPrice = product.price;
    if (product.hasVariants && item.variant) {
      const v = product.variants.find((x: { name: string; price: number }) => x.name === item.variant);
      if (v) unitPrice = v.price;
    } else if (!product.hasVariants && product.salePrice != null && product.salePrice < product.price) {
      unitPrice = product.salePrice;
    }
    lines.push({
      productId: (product._id as { toString(): string }).toString(),
      name: product.name,
      variant: item.variant,
      qty: item.qty,
      unitPrice,
      image: product.images[0] ?? "",
    });
  }

  let coupon = null;
  if (couponCode) {
    coupon = await Coupon.findOne({ code: couponCode.toUpperCase() }).lean().catch(() => null);
    if (!coupon) return Response.json({ error: "Invalid coupon code" }, { status: 400 });
    if (!coupon.active) return Response.json({ error: "Coupon is no longer active" }, { status: 400 });
    if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) {
      return Response.json({ error: "Coupon has expired" }, { status: 400 });
    }
  }

  const quote = computeQuote(lines, coupon as Parameters<typeof computeQuote>[1]);
  return Response.json({ quote });
}
