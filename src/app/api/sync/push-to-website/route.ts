export const dynamic = "force-dynamic";

/**
 * POST /api/sync/push-to-website
 * Pushes ALL app products & categories to the Website backend.
 * Protected by x-sync-secret. Uses direct awaited fetch with real error tracking.
 */

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Product } from "@/models/Product";
import { Category } from "@/models/Category";

const SYNC_SECRET = process.env.SYNC_SECRET ?? "";
const WEBSITE_URL = process.env.WEBSITE_BACKEND_URL ?? "https://smarttech-stb-backend.vercel.app";

async function postToWebsite(path: string, body: Record<string, unknown>, method = "POST"): Promise<boolean> {
  try {
    const r = await fetch(`${WEBSITE_URL}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        "x-sync-secret": SYNC_SECRET,
        "x-sync-source": "app",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15000),
    });
    if (!r.ok) {
      const err = await r.text().catch(() => "");
      console.error(`[PUSH] ${method} ${path} failed ${r.status}: ${err}`);
      return false;
    }
    return true;
  } catch (err) {
    console.error(`[PUSH] ${method} ${path} exception:`, (err as Error).message);
    return false;
  }
}

export async function POST(req: NextRequest) {
  if (req.headers.get("x-sync-secret") !== SYNC_SECRET) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  await connectDB();

  let catOk = 0, catFail = 0, prodOk = 0, prodFail = 0;
  const errors: string[] = [];

  // 1. Push all active categories to website
  const categories = await Category.find({ active: true }).lean() as unknown as Array<Record<string, unknown>>;
  for (const cat of categories) {
    const catName = cat.name as string;
    const catSlug = (cat.slug as string) || catName.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const ok = await postToWebsite("/api/sync/receive/category", {
      name:        catName,
      slug:        catSlug,
      description: (cat.description as string) ?? "",
      image:       (cat.image as string) ?? "",
    });
    if (ok) catOk++; else { catFail++; errors.push(`cat:${catSlug}`); }
  }

  // 2. Push all active products to website
  const products = await Product.find({ active: { $ne: false } })
    .populate("categoryId")
    .lean() as unknown as Array<Record<string, unknown>>;

  for (const p of products) {
    const catObj = p.categoryId as Record<string, unknown> | null;
    const catSlugForProd = (catObj?.slug as string) ?? null;

    const rawSpecs = p.specifications;
    const specs: Record<string, string> = rawSpecs instanceof Map
      ? Object.fromEntries(rawSpecs as Map<string, string>)
      : (rawSpecs as Record<string, string> ?? {});

    const variants = (p.variants as Array<{ name: string; price: number; stock: number }> ?? [])
      .map((v) => ({ size: v.name, price: v.price, stock: v.stock }));

    const rawSlug = ((p.slug as string) ?? "").trim();
    const productName = p.name as string;
    const slug = rawSlug || (
      productName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") +
      "-" + (p._id as { toString(): string }).toString().slice(-6)
    );

    const ok = await postToWebsite("/api/sync/receive/product", {
      name:           productName,
      slug,
      thumbnail:      (p.thumbnail as string) ?? "",
      images:         (p.images as string[]) ?? [],
      youtubeUrl:     (p.youtubeUrl as string) ?? "",
      brand:          (p.brand as string) ?? "",
      sku:            (p.sku as string) ?? "",
      description:    (p.description as string) ?? "",
      specifications: specs,
      price:          p.price as number,
      salePrice:      (p.salePrice as number | null) ?? null,
      stock:          (p.stock as number) ?? 0,
      badges:         (p.tags as string[]) ?? [],
      hasVariants:    (p.hasVariants as boolean) ?? false,
      variants,
      trending:       (p.trending as boolean) ?? false,
      featured:       (p.featured as boolean) ?? false,
      active:         true,
      categorySlug:   catSlugForProd,
      reviewCount:    (p.reviewCount as number) ?? 0,
      avgRating:      (p.averageRating as number) ?? 0,
      updatedAt:      new Date().toISOString(),
    });
    if (ok) prodOk++; else { prodFail++; errors.push(`prod:${slug}`); }
  }

  return Response.json({
    ok: true,
    categories: { pushed: catOk, failed: catFail },
    products:   { pushed: prodOk, failed: prodFail },
    ...(errors.length ? { errors } : {}),
  });
}