export const dynamic = "force-dynamic";

import { connectDB } from "@/lib/db";
import { Coupon } from "@/models/Coupon";

export async function GET() {
  await connectDB();
  const now = new Date();
  const coupons = await Coupon.find({
    active: true,
    $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    description: { $ne: "" },
  }).select("code description").limit(10).lean();
  return Response.json({ offers: coupons.map((c) => ({ code: c.code, description: c.description })) });
}
