/**
 * syncToWebsite.ts
 * Fire-and-forget helpers to push changes from the App backend → Website backend.
 * Always sets x-sync-source: app to prevent infinite loops.
 */

import { Product } from "@/models/Product";

const WEBSITE_URL = process.env.WEBSITE_BACKEND_URL ?? "https://smarttech-stb-backend.vercel.app";
const SYNC_SECRET = process.env.SYNC_SECRET ?? "";

async function post(path: string, body: Record<string, unknown>, method = "POST") {
  if (!SYNC_SECRET) return;
  try {
    await fetch(`${WEBSITE_URL}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        "x-sync-secret": SYNC_SECRET,
        "x-sync-source": "app", // loop prevention
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    console.error("[SYNC→WEBSITE]", (err as Error).message);
  }
}

export async function syncProductToWebsite(product: Record<string, unknown>) {
  await post("/api/sync/receive/product", product);
}

export async function syncProductDeleteToWebsite(slug: string) {
  await post("/api/sync/receive/product", { slug }, "DELETE");
}

export async function syncCategoryToWebsite(category: Record<string, unknown>) {
  await post("/api/sync/receive/category", category);
}

/** Slugify a name: lowercase, non-alphanumerics → "-", trim leading/trailing dashes. */
export function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

/**
 * Return the product's slug, generating AND persisting one when missing
 * (legacy docs created before the slug column existed). Format:
 * slugify(name) + "-" + last 6 chars of _id.
 */
export async function ensureProductSlug(p: Record<string, any>): Promise<string> {
  if (p?.slug) return String(p.slug);
  const base = slugify(String(p?.name ?? "")) || "product";
  const slug = `${base}-${String(p?._id).slice(-6)}`;
  try {
    await Product.updateOne({ _id: p._id }, { $set: { slug } }).exec();
  } catch (err) {
    console.error("[SYNC→WEBSITE] failed to persist slug", (err as Error).message);
  }
  return slug;
}

/**
 * Build the exact payload the website's /api/sync/receive/product expects.
 * `category` is the populated category doc (or null). Ensures a non-empty
 * slug (generating + persisting if needed) so the website never rejects
 * with "slug and name required".
 */
export async function buildWebsiteProductPayload(
  p: Record<string, any>,
  category: Record<string, any> | null
): Promise<Record<string, any>> {
  const slug = await ensureProductSlug(p);
  const specifications =
    p.specifications instanceof Map
      ? Object.fromEntries(p.specifications as Map<string, string>)
      : p.specifications ?? {};

  return {
    name: p.name,
    slug,
    thumbnail: p.thumbnail ?? "",
    images: p.images ?? [],
    youtubeUrl: p.youtubeUrl ?? "",
    brand: p.brand ?? "",
    sku: p.sku ?? "",
    description: p.description ?? "",
    specifications,
    price: p.price,
    salePrice: p.salePrice ?? null,
    stock: p.stock ?? 0,
    badges: p.tags ?? [],
    hasVariants: p.hasVariants ?? false,
    variants: (p.variants ?? []).map((v: Record<string, any>) => ({
      name: v.name,
      price: v.price,
      stock: v.stock,
    })),
    trending: p.trending ?? false,
    featured: p.featured ?? false,
    active: p.active ?? true,
    categorySlug: category?.slug ?? null,
    reviewCount: p.reviewCount ?? 0,
    avgRating: p.averageRating ?? 0,
    updatedAt: p.updatedAt ?? new Date().toISOString(),
  };
}
