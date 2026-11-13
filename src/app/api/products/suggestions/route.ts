export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Product } from "@/models/Product";
import { rateLimit, getIp } from "@/lib/ratelimit";

// GET /api/products/suggestions?q=fog
// Returns top 8 matching products for autocomplete
export async function GET(req: NextRequest) {
  if (!rateLimit(getIp(req), 60, 60_000)) {
    return Response.json({ suggestions: [] });
  }

  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() ?? "";

  if (!q || q.length < 2) return Response.json({ suggestions: [] });

  await connectDB();

  // Regex search on name + brand (fast prefix match for autocomplete)
  const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

  const products = await Product.find(
    {
      active: { $ne: false },
      $or: [{ name: regex }, { brand: regex }, { tags: regex }],
    },
    { name: 1, brand: 1, thumbnail: 1, images: 1, price: 1, salePrice: 1 }
  )
    .sort({ salesCount: -1, averageRating: -1 })
    .limit(8)
    .lean();

  const suggestions = products.map((p) => ({
    id: p._id.toString(),
    name: p.name,
    brand: p.brand,
    thumbnail: (p as Record<string, unknown>).thumbnail || (p.images as string[])?.[0] || "",
    price: p.price,
    salePrice: p.salePrice,
  }));

  return Response.json({ suggestions });
}
