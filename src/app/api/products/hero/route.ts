export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Product } from "@/models/Product";

function serialize(p: Record<string, unknown>) {
  return {
    id:             (p._id as { toString(): string }).toString(),
    name:           p.name,
    slug:           p.slug,
    brand:          p.brand,
    description:    p.description,
    categoryId:     p.categoryId ? (p.categoryId as { toString(): string }).toString() : null,
    thumbnail:      (p as Record<string, unknown>).thumbnail ?? "",
    price:          p.price,
    salePrice:      p.salePrice,
    images:         p.images,
    youtubeUrl:     p.youtubeUrl,
    hasVariants:    p.hasVariants,
    variants:       p.variants,
    stock:          p.stock,
    trending:       p.trending,
    isHeroProduct:  p.isHeroProduct,
    featured:       (p as Record<string, unknown>).featured ?? false,
    active:         (p as Record<string, unknown>).active ?? true,
    specifications: p.specifications ?? {},
    sku:            p.sku ?? "",
    averageRating:  p.averageRating ?? 0,
    reviewCount:    p.reviewCount ?? 0,
    createdAt:      p.createdAt,
    updatedAt:      p.updatedAt,
  };
}

// GET /api/products/hero — fetch all products marked as hero products for slider
export async function GET(req: NextRequest) {
  try {
    await connectDB();
    const products = await Product.find({ isHeroProduct: true, active: true })
      .sort({ createdAt: -1 })
      .lean();

    return Response.json({
      products: products.map(p => serialize(p as Record<string, unknown>)),
    });
  } catch (err) {
    console.error("[HERO PRODUCTS]", (err as Error).message);
    return Response.json({ error: "Failed to fetch hero products" }, { status: 500 });
  }
}
