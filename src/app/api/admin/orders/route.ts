export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Order } from "@/models/Order";
import { User } from "@/models/User";
import { getAuthUser, requireAdmin } from "@/lib/auth";
import { Types } from "mongoose";

type LeanOrder = {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  items: unknown[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  couponCode: string | null;
  paymentMethod: string;
  status: string;
  shippingName: string;
  shippingPhone: string;
  shippingAddress: string;
  note: string;
  history: unknown[];
  createdAt: Date;
};

type LeanUser = {
  _id: Types.ObjectId;
  name: string;
  email: string;
};

export async function GET(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;

  const { searchParams } = new URL(req.url);
  const status = searchParams.get("status");
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const limit = Math.min(50, parseInt(searchParams.get("limit") ?? "20", 10));
  const skip = (page - 1) * limit;

  await connectDB();

  const filter: Record<string, string> = {};
  if (status) filter.status = status;

  const [orders, total] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean() as Promise<LeanOrder[]>,
    Order.countDocuments(filter),
  ]);

  const userIds = [...new Set(orders.map((o) => o.userId.toString()))];
  const users = await User.find({ _id: { $in: userIds } }).select("name email").lean() as LeanUser[];
  const userMap = Object.fromEntries(users.map((u) => [u._id.toString(), { name: u.name, email: u.email }]));

  const serialized = orders.map((o) => ({
    id: o._id.toString(),
    userId: o.userId.toString(),
    customerName: userMap[o.userId.toString()]?.name ?? "",
    customerEmail: userMap[o.userId.toString()]?.email ?? "",
    items: o.items,
    subtotal: o.subtotal,
    discount: o.discount,
    shippingFee: o.shippingFee,
    total: o.total,
    couponCode: o.couponCode,
    paymentMethod: o.paymentMethod,
    status: o.status,
    shippingName: o.shippingName,
    shippingPhone: o.shippingPhone,
    shippingAddress: o.shippingAddress,
    note: o.note,
    history: o.history,
    createdAt: o.createdAt,
  }));

  return Response.json({ orders: serialized, total, page, limit });
}

const statusSchema = z.object({
  orderId: z.string(),
  status: z.enum([
    "placed", "confirmed", "processing", "shipped",
    "out_for_delivery", "delivered", "cancelled", "return_requested", "returned",
  ]),
});

export async function PATCH(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;

  const body = await req.json().catch(() => ({}));
  const parsed = statusSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });

  await connectDB();
  const order = await Order.findById(parsed.data.orderId).catch(() => null);
  if (!order) return Response.json({ error: "Order not found" }, { status: 404 });

  order.status = parsed.data.status;
  order.history.push({ status: parsed.data.status, at: new Date() });
  await order.save();

  return Response.json({ ok: true, status: order.status });
}
