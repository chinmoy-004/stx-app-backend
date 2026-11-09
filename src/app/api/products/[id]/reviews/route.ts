import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Review } from "@/models/Review";

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  await connectDB();
  const reviews = await Review.find({ productId: params.id })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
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
  });
}
