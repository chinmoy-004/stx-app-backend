export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Review } from "@/models/Review";
import { Product } from "@/models/Product";
import { Order } from "@/models/Order";
import { getAuthUser, requireAuth } from "@/lib/auth";

const schema = z.object({
  productId: z.string(),
  rating: z.number().int().min(1).max(5),
  title: z.string().max(100).default(""),
  body: z.string().max(2000).default(""),
});

import mongoose from "mongoose";

// GET /api/reviews?productId=xxx&limit=10&skip=0
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const productId = searchParams.get("productId");
  if (!productId) return Response.json({ reviews: [], total: 0 });

  const limit = Math.min(50, parseInt(searchParams.get("limit") ?? "5", 10));
  const skip  = parseInt(searchParams.get("skip") ?? "0", 10);

  await connectDB();

  // Use ObjectId for aggregation so it matches the stored BSON type
  let productOid: mongoose.Types.ObjectId | null = null;
  try { productOid = new mongoose.Types.ObjectId(productId); } catch { /* not a valid OID, fall back to string */ }

  const matchClause = productOid
    ? { $or: [{ productId: productOid }, { productId }] }
    : { productId };

  const [reviews, total, dist] = await Promise.all([
    Review.find({ productId }).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Review.countDocuments({ productId }),
    Review.aggregate([
      { $match: matchClause },
      { $group: { _id: "$rating", count: { $sum: 1 } } },
    ]),
  ]);

  const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  dist.forEach((d: { _id: number; count: number }) => { distribution[d._id] = d.count; });

  return Response.json({
    reviews: reviews.map((r) => ({
      id: r._id.toString(),
      userId: r.userId.toString(),
      userName: r.userName,
      rating: r.rating,
      title: r.title,
      body: r.body,
      verified: r.verified,
      createdAt: r.createdAt,
    })),
    total,
    distribution,
  });
}

export async function POST(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  await connectDB();

  // Check verified purchaser
  const hasBought = await Order.exists({
    userId: auth!.id,
    "items.productId": parsed.data.productId,
    status: { $in: ["delivered", "shipped", "out_for_delivery", "placed", "confirmed"] },
  });

  // Upsert review (one per user per product)
  const existing = await Review.findOne({ userId: auth!.id, productId: parsed.data.productId });
  let review;
  if (existing) {
    existing.rating = parsed.data.rating;
    existing.title = parsed.data.title;
    existing.body = parsed.data.body;
    existing.verified = !!hasBought;
    review = await existing.save();
  } else {
    review = await Review.create({ ...parsed.data, userId: auth!.id, userName: auth!.email.split("@")[0], verified: !!hasBought });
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
