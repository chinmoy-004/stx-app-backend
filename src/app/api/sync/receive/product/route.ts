export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Product } from "@/models/Product";
import { Category } from "@/models/Category";

const SYNC_SECRET = process.env.SYNC_SECRET ?? "";

export async function POST(req: NextRequest) {
  if (req.headers.get("x-sync-secret") !== SYNC_SECRET) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  // Loop prevention
  if (req.headers.get("x-sync-source") === "app") {
    return Response.json({ ok: true, skipped: true });
  }

  const data = await req.json().catch(() => ({}));
  if (!data.slug || !data.name) {
    return Response.json({ error: "slug and name required" }, { status: 400 });
  }

  await connectDB();

  // Last-write-wins
  const existing = await Product.findOne({ slug: data.slug }).lean();
  if (existing && data.updatedAt) {
    const incomingTime = new Date(data.updatedAt).getTime();
    const existingTime = new Date((existing as { updatedAt?: Date }).updatedAt ?? 0).getTime();
    if (existingTime >= incomingTime) {
      return Response.json({ ok: true, skipped: "existing is newer" });
    }
  }

  // Resolve category by slug
  let categoryId = null;
  if (data.categorySlug) {
    const cat = await Category.findOne({ slug: data.categorySlug }).lean();
    if (cat) categoryId = (cat._id as { toString(): string }).toString();
  }

  const update = {
    name:            data.name,
    slug:            data.slug,
    brand:           data.brand ?? "",
    description:     data.description ?? "",
    // website.image → app.thumbnail (separate field)
    thumbnail:       data.thumbnail ?? data.image ?? "",
    images:          data.images ?? [],
    youtubeUrl:      data.youtubeUrl ?? data.videoLink ?? "",
    price:           Number(data.price) || 0,
    salePrice:       data.salePrice ?? null,
    stock:           Number(data.countInStock ?? data.stock) || 0,
    specifications:  data.specifications ?? data.specs ?? {},
    hasVariants:     data.hasVariants ?? data.hasDisplayOptions ?? false,
    variants:        (data.variants ?? data.displayOptions ?? []).map(
      (v: { name?: string; size?: string; price?: number; stock?: number }) => ({
        name:  v.name ?? v.size ?? "",
        price: v.price ?? 0,
        stock: v.stock ?? 0,
        sku:   "",
      })
    ),
    trending:  data.trending ?? data.featuredInHero ?? false,
    featured:  data.featured ?? data.featuredInHero ?? false,
    active:    data.active ?? true,
    tags:      data.badges ?? data.tags ?? [],
    ...(categoryId ? { categoryId } : {}),
  };

  await Product.findOneAndUpdate(
    { slug: data.slug },
    update,
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  return Response.json({ ok: true });
}

// DELETE — receive product deletion from website
export async function DELETE(req: NextRequest) {
  if (req.headers.get("x-sync-secret") !== SYNC_SECRET) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (req.headers.get("x-sync-source") === "app") {
    return Response.json({ ok: true, skipped: true });
  }
  const { slug } = await req.json().catch(() => ({}));
  if (!slug) return Response.json({ error: "slug required" }, { status: 400 });
  await connectDB();
  await Product.findOneAndDelete({ slug });
  return Response.json({ ok: true });
}
