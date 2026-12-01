export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Coupon } from "@/models/Coupon";
import { getAuthUser, requireAdmin } from "@/lib/auth";

function serialize(c: Record<string, unknown>) {
  return {
    id: (c._id as { toString(): string }).toString(),
    code: c.code, type: c.type, value: c.value,
    minOrder: c.minOrder, maxDiscount: c.maxDiscount,
    expiresAt: c.expiresAt, active: c.active, description: c.description,
  };
}

const schema = z.object({
  code: z.string().min(2).max(30).toUpperCase().trim(),
  type: z.enum(["percent", "fixed", "bogo"]),
  value: z.number().min(0),
  minOrder: z.number().min(0).default(0),
  maxDiscount: z.number().min(0).nullable().optional(),
  expiresAt: z.string().datetime().nullable().optional(),
  active: z.boolean().default(true),
  description: z.string().max(200).default(""),
});

export async function GET(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  await connectDB();
  const coupons = await Coupon.find().sort({ createdAt: -1 }).lean();
  return Response.json({ coupons: coupons.map(serialize) });
}

export async function POST(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  await connectDB();
  const coupon = await Coupon.create(parsed.data);
  return Response.json({ coupon: serialize(coupon.toObject() as Record<string, any>) }, { status: 201 });
}
