export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Review } from "@/models/Review";
import { Product } from "@/models/Product";
import { getAuthUser, requireAuth } from "@/lib/auth";

const schema = z.object({
  productId: z.string(),
  rating: z.number().int().min(1).max(5),
  title: z.string().max(100).default(""),
  body: z.string().max(2000).default(""),
});

export async function POST(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  await connectDB();

  // Upsert review (one per user per product)
  const existing = await Review.findOne({ userId: auth!.id, productId: parsed.data.productId });
  let review;
  if (existing) {
    existing.rating = parsed.data.rating;
    existing.title = parsed.data.title;
    existing.body = parsed.data.body;
    review = await existing.save();
  } else {
    review = await Review.create({ ...parsed.data, userId: auth!.id, userName: auth!.email.split("@")[0] });
  }

  // Recalculate product average rating
  const agg = await Review.aggregate([
    { $match: { productId: review.productId } },
    { $group: { _id: null, avg: { $avg: "$rating" }, count: { $sum: 1 } } },
  ]);
  if (agg[0]) {
    await Product.findByIdAndUpdate(parsed.data.productId, {
      averageRating: Math.round(agg[0].avg * 10) / 10,
      reviewCount: agg[0].count,
    });
  }

  return Response.json({ review }, { status: 201 });
}
