export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Order } from "@/models/Order";
import { Product } from "@/models/Product";
import { Coupon } from "@/models/Coupon";
import { getAuthUser, requireAuth } from "@/lib/auth";
import { computeQuote, type CartLine } from "@/lib/pricing";
import { sendOrderConfirmationEmail } from "@/lib/brevo";
import { User } from "@/models/User";

function serializeOrder(o: Record<string, unknown>) {
  return {
    id: (o._id as { toString(): string }).toString(),
    userId: (o.userId as { toString(): string }).toString(),
    items: o.items, subtotal: o.subtotal, discount: o.discount,
    shippingFee: o.shippingFee, total: o.total, couponCode: o.couponCode,
    paymentMethod: o.paymentMethod, status: o.status,
    shippingName: o.shippingName, shippingPhone: o.shippingPhone,
    shippingPhone2: (o as Record<string, unknown>).shippingPhone2 ?? "",
    shippingAddress: o.shippingAddress, note: o.note, history: o.history,
    createdAt: o.createdAt, updatedAt: o.updatedAt,
  };
}

const placeSchema = z.object({
  items: z.array(z.object({
    productId: z.string(),
    variant: z.string().default(""),
    qty: z.number().int().min(1).max(20),
  })).min(1),
  couponCode: z.string().max(30).nullable().optional(),
  shippingName: z.string().min(2).max(80).trim(),
  shippingPhone: z.string().min(7).max(30).trim(),         // primary phone — required
  shippingPhone2: z.string().max(30).trim().optional().default(""), // second phone — optional
  shippingAddress: z.string().min(8).max(300).trim(),
  note: z.string().max(300).default(""),
  paymentMethod: z.literal("COD").default("COD"),
});

export async function GET(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  await connectDB();
  const filter = auth!.isAdmin ? {} : { userId: auth!.id };
  const orders = await Order.find(filter).sort({ createdAt: -1 }).lean();
  return Response.json({ orders: orders.map(serializeOrder) });
}

export async function POST(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;

  const body = await req.json().catch(() => ({}));
  const parsed = placeSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });

  const { items, couponCode, shippingName, shippingPhone, shippingPhone2, shippingAddress, note } = parsed.data;
  await connectDB();

  // Build lines
  const lines: CartLine[] = [];
  for (const item of items) {
    const product = await Product.findById(item.productId).lean().catch(() => null);
    if (!product) return Response.json({ error: `Product not found: ${item.productId}` }, { status: 400 });
    if (product.stock < item.qty) return Response.json({ error: `Insufficient stock for ${product.name}` }, { status: 400 });
    let unitPrice = product.price;
    if (product.hasVariants && item.variant) {
      const v = product.variants.find((x: { name: string; price: number }) => x.name === item.variant);
      if (v) unitPrice = v.price;
    } else if (!product.hasVariants && product.salePrice != null && product.salePrice < product.price) {
      unitPrice = product.salePrice;
    }
    lines.push({
      productId: (product._id as { toString(): string }).toString(),
      name: product.name, variant: item.variant, qty: item.qty,
      unitPrice, image: product.images[0] ?? "",
    });
  }

  let coupon = null;
  if (couponCode) {
    coupon = await Coupon.findOne({ code: couponCode.toUpperCase() }).lean().catch(() => null);
  }

  const quote = computeQuote(lines, coupon as Parameters<typeof computeQuote>[1]);

  // Decrement stock, increment salesCount
  for (const item of items) {
    await Product.findByIdAndUpdate(item.productId, {
      $inc: { stock: -item.qty, salesCount: item.qty },
    });
  }

  const order = await Order.create({
    userId: auth!.id,
    items: lines.map((l) => ({ productId: l.productId, name: l.name, variant: l.variant, unitPrice: l.unitPrice, qty: l.qty, image: l.image })),
    subtotal: quote.subtotal, discount: quote.discount,
    shippingFee: quote.shippingFee, total: quote.total,
    couponCode: quote.couponCode, paymentMethod: "COD",
    status: "placed",
    shippingName, shippingPhone, shippingPhone2: shippingPhone2 ?? "", shippingAddress, note,
    history: [{ status: "placed", at: new Date() }],
  });

  // Fire order confirmation email non-blocking (don't await — serverless safe)
  fireOrderEmail(order._id.toString(), auth!.id, lines, quote, shippingAddress);

  return Response.json({ order: serializeOrder(order.toObject() as Record<string, any>) }, { status: 201 });
}

// send confirmation email non-blocking
async function fireOrderEmail(orderId: string, userId: string, items: CartLine[], quote: ReturnType<typeof computeQuote>, shippingAddress: string): Promise<void> {
  try {
    const user = await User.findById(userId).lean();
    if (!user) return;
    await sendOrderConfirmationEmail({
      to:              user.email,
      name:            user.name,
      orderId,
      items,
      subtotal:        quote.subtotal,
      discount:        quote.discount,
      shippingFee:     quote.shippingFee,
      total:           quote.total,
      shippingAddress,
      paymentMethod:   "COD",
    });
  } catch (e) {
    console.error("[order email]", e);
  }
}
