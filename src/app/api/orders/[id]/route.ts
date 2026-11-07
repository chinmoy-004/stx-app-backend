import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Order } from "@/models/Order";
import { getAuthUser, requireAuth } from "@/lib/auth";

const CANCELLABLE = ["placed", "confirmed", "processing"];

function serializeOrder(o: Record<string, unknown>) {
  return {
    id: (o._id as { toString(): string }).toString(),
    userId: (o.userId as { toString(): string }).toString(),
    items: o.items, subtotal: o.subtotal, discount: o.discount,
    shippingFee: o.shippingFee, total: o.total, couponCode: o.couponCode,
    paymentMethod: o.paymentMethod, status: o.status,
    shippingName: o.shippingName, shippingPhone: o.shippingPhone,
    shippingAddress: o.shippingAddress, note: o.note, history: o.history,
    createdAt: o.createdAt, updatedAt: o.updatedAt,
  };
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  await connectDB();
  const order = await Order.findById(params.id).lean().catch(() => null);
  if (!order) return Response.json({ error: "Order not found" }, { status: 404 });
  // BOLA: only owner or admin
  if (order.userId.toString() !== auth!.id && !auth!.isAdmin) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  return Response.json({ order: serializeOrder(order as Record<string, unknown>) });
}

const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel") }),
  z.object({ action: z.literal("return") }),
  z.object({ action: z.literal("status"), status: z.string() }),
]);

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  const body = await req.json().catch(() => ({}));
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  await connectDB();
  const order = await Order.findById(params.id).catch(() => null);
  if (!order) return Response.json({ error: "Order not found" }, { status: 404 });
  if (order.userId.toString() !== auth!.id && !auth!.isAdmin) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }

  let newStatus: string | null = null;

  if (parsed.data.action === "cancel") {
    if (!CANCELLABLE.includes(order.status)) {
      return Response.json({ error: "Order cannot be cancelled at this stage" }, { status: 400 });
    }
    newStatus = "cancelled";
  } else if (parsed.data.action === "return") {
    if (order.status !== "delivered") {
      return Response.json({ error: "Only delivered orders can be returned" }, { status: 400 });
    }
    newStatus = "return_requested";
  } else if (parsed.data.action === "status") {
    if (!auth!.isAdmin) return Response.json({ error: "Forbidden" }, { status: 403 });
    newStatus = parsed.data.status;
  }

  if (newStatus) {
    order.status = newStatus as typeof order.status;
    order.history.push({ status: newStatus, at: new Date() });
    await order.save();
  }

  return Response.json({ order: serializeOrder(order.toObject()) });
}
