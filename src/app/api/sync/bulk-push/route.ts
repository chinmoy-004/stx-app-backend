export const dynamic = "force-dynamic";

/**
 * POST /api/sync/bulk-push
 * One-time: pulls all products & categories from the WEBSITE backend
 * and upserts them into the APP database.
 * Protected by x-sync-secret header.
 */

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Product } from "@/models/Product";
import { Category } from "@/models/Category";

const SYNC_SECRET = process.env.SYNC_SECRET ?? "";
const WEBSITE_URL = process.env.WEBSITE_BACKEND_URL ?? "https://smarttech-stb-backend.vercel.app";

export async function POST(req: NextRequest) {
  if (req.headers.get("x-sync-secret") !== SYNC_SECRET) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();

  let catOk = 0, catFail = 0, prodOk = 0, prodFail = 0;

  // 1. Fetch categories from website
  try {
    const r = await fetch(`${WEBSITE_URL}/api/categories`, { signal: AbortSignal.timeout(15000) });
    const categories = await r.json() as { name: string; slug: string; description?: string; image?: string }[];

    for (const cat of categories) {
      try {
        await Category.findOneAndUpdate(
          { slug: cat.slug },
          { name: cat.name, slug: cat.slug, icon: "📦", image: cat.image ?? null, active: true },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );
        catOk++;
      } catch { catFail++; }
    }
  } catch (err) {
    console.error("[SYNC bulk-push] categories fetch failed:", (err as Error).message);
  }

  // 2. Fetch products from website
  try {
    const r = await fetch(`${WEBSITE_URL}/api/products`, { signal: AbortSignal.timeout(30000) });
    const products = await r.json() as Record<string, unknown>[];

    for (const p of products) {
      try {
        const catSlug = (p.category as { slug?: string } | null)?.slug ?? null;
        let categoryId = null;
        if (catSlug) {
          const cat = await Category.findOne({ slug: catSlug }).lean();
          if (cat) categoryId = (cat._id as { toString(): string }).toString();
        }

        const specs = p.specs instanceof Object
          ? Object.fromEntries(Object.entries(p.specs as Record<string, string>))
          : {};

        await Product.findOneAndUpdate(
          { slug: p.slug as string },
          {
            name:            p.name,
            slug:            p.slug,
            brand:           p.brand ?? "",
            description:     p.description ?? "",
            thumbnail:       p.image ?? "",
            images:          p.images ?? [],
            youtubeUrl:      p.videoLink ?? "",
            price:           Number(p.price) || 0,
            salePrice:       null,
            stock:           Number(p.countInStock) || 0,
            specifications:  specs,
            hasVariants:     p.hasDisplayOptions ?? false,
            variants:        ((p.displayOptions ?? []) as { size: string; price: number }[]).map(d => ({
              name: d.size, price: d.price, stock: 0, sku: "",
            })),
            trending:  p.featuredInHero ?? false,
            featured:  p.featuredInHero ?? false,
            active:    true,
            tags:      p.badges ?? [],
            ...(categoryId ? { categoryId } : {}),
          },
          { upsert: true, new: true, setDefaultsOnInsert: true }
        );
        prodOk++;
      } catch { prodFail++; }
    }
  } catch (err) {
    console.error("[SYNC bulk-push] products fetch failed:", (err as Error).message);
  }

  return Response.json({
    ok: true,
    categories: { imported: catOk, failed: catFail },
    products:   { imported: prodOk, failed: prodFail },
  });
}
