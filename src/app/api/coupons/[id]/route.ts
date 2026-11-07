import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Coupon } from "@/models/Coupon";
import { getAuthUser, requireAdmin } from "@/lib/auth";

const schema = z.object({
  code: z.string().min(2).max(30).toUpperCase().trim().optional(),
  type: z.enum(["percent", "fixed", "bogo"]).optional(),
  value: z.number().min(0).optional(),
  minOrder: z.number().min(0).optional(),
  maxDiscount: z.number().min(0).nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  active: z.boolean().optional(),
  description: z.string().max(200).optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  await connectDB();
  const coupon = await Coupon.findByIdAndUpdate(params.id, { $set: parsed.data }, { new: true }).lean().catch(() => null);
  if (!coupon) return Response.json({ error: "Coupon not found" }, { status: 404 });
  return Response.json({ coupon: coupon });
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  await connectDB();
  const coupon = await Coupon.findByIdAndDelete(params.id).catch(() => null);
  if (!coupon) return Response.json({ error: "Coupon not found" }, { status: 404 });
  return Response.json({ ok: true });
}
