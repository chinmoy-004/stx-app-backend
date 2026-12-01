export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Product } from "@/models/Product";
import { Category } from "@/models/Category"; // ensure Category schema is registered for populate("categoryId")
import { getAuthUser, requireAdmin } from "@/lib/auth";
import { rateLimit, getIp } from "@/lib/ratelimit";
import { syncProductToWebsite, buildWebsiteProductPayload } from "@/lib/syncToWebsite";

// categoryId may be a raw ObjectId (unpopulated) or a populated category doc.
function categoryRef(p: Record<string, any>): { categoryId: string | null; categorySlug: string | null } {
  const c = p.categoryId;
  if (!c) return { categoryId: null, categorySlug: null };
  if (typeof c === "object") {
    return {
      categoryId: c._id ? c._id.toString() : null,
      categorySlug: c.slug ?? null,
    };
  }
  return { categoryId: c.toString(), categorySlug: null };
}

function serialize(p: Record<string, any>) {
  const { categoryId, categorySlug } = categoryRef(p);
  // Handle specifications - convert Map to plain object if needed
  const specifications = p.specifications instanceof Map
    ? Object.fromEntries(p.specifications as Map<string, string>)
    : (p.specifications ?? {});
  
  return {
    id: (p._id as { toString(): string }).toString(),
    name: p.name, brand: p.brand, description: p.description,
    categoryId,
    thumbnail: p.thumbnail ?? "",
    price: p.price, salePrice: p.salePrice, images: p.images,
    youtubeUrl: p.youtubeUrl, hasVariants: p.hasVariants, variants: p.variants,
    stock: p.stock, trending: p.trending,
    isHeroProduct: p.isHeroProduct ?? false,
    featured: p.featured ?? false,
    active: p.active ?? true,
    specifications,
    sku: p.sku ?? "",
    averageRating: p.averageRating ?? 0,
    reviewCount: p.reviewCount ?? 0,
    salesCount: p.salesCount ?? 0,
    slug: p.slug ?? null,
    categorySlug,
    tags: p.tags ?? [],
    createdAt: p.createdAt, updatedAt: p.updatedAt,
  };
}

const createSchema = z.object({
  name: z.string().min(1).max(200).trim(),
  slug: z.string().optional(),
  sku: z.string().max(60).default(""),
  brand: z.string().max(80).default(""),
  description: z.string().max(10000).default(""),
  categoryId: z.string().nullable().optional(),
  price: z.number().min(0),
  salePrice: z.number().min(0).nullable().optional(),
  // Accept any strings as images (not just URLs — Cloudinary URLs are valid but internal URIs during upload aren't)
  images: z.array(z.string()).max(20).default([]),
  thumbnail: z.string().default(""),
  youtubeUrl: z.string().max(200).default(""),
  hasVariants: z.boolean().default(false),
  variants: z.array(z.object({
    name: z.string().max(100),
    price: z.number().min(0),
    stock: z.number().int().min(0).default(0),
    sku: z.string().default(""),
  })).max(25).default([]),
  stock: z.number().int().min(0).default(0),
  trending: z.boolean().default(false),
  isHeroProduct: z.boolean().default(false),
  featured: z.boolean().default(false),
  active: z.boolean().default(true),
  specifications: z.record(z.string()).default({}),
  tags: z.array(z.string()).default([]),
});

export async function GET(req: NextRequest) {
  if (!rateLimit(getIp(req), 60, 60_000)) {
    return Response.json({ error: "Too many requests" }, { status: 429 });
  }
  const { searchParams } = new URL(req.url);
  const q        = searchParams.get("q")?.trim() ?? "";
  const category = searchParams.get("category");
  const brand    = searchParams.get("brand")?.trim();
  const minPrice = parseFloat(searchParams.get("minPrice") ?? "");
  const maxPrice = parseFloat(searchParams.get("maxPrice") ?? "");
  const inStock  = searchParams.get("inStock");
  const hasDiscount = searchParams.get("hasDiscount");
  const sort     = searchParams.get("sort") ?? "newest";
  const page     = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const limit    = Math.min(40, Math.max(1, parseInt(searchParams.get("limit") ?? "20", 10)));
  const skip     = (page - 1) * limit;

  await connectDB();

  const filter: Record<string, any> = { active: { $ne: false } };
  if (q) filter.$text = { $search: q };
  if (category && /^[a-f\d]{24}$/i.test(category)) filter.categoryId = category;
  if (brand) filter.brand = { $regex: brand, $options: "i" };
  if (!isNaN(minPrice) || !isNaN(maxPrice)) {
    filter.price = {
      ...(!isNaN(minPrice) ? { $gte: minPrice } : {}),
      ...(!isNaN(maxPrice) ? { $lte: maxPrice } : {}),
    };
  }
  if (inStock === "true") filter.stock = { $gt: 0 };
  if (hasDiscount === "true") filter.salePrice = { $ne: null, $gt: 0 };

  // Sort
  let sortObj: Record<string, 1 | -1 | { $meta: "textScore" }> = { createdAt: -1 };
  if (q) sortObj = { score: { $meta: "textScore" }, createdAt: -1 };
  else if (sort === "newest") sortObj = { createdAt: -1 };
  else if (sort === "price_asc") sortObj = { price: 1 };
  else if (sort === "price_desc") sortObj = { price: -1 };
  else if (sort === "rating") sortObj = { averageRating: -1, reviewCount: -1 };
  else if (sort === "trending") sortObj = { trending: -1, createdAt: -1 };
  else if (sort === "featured") sortObj = { featured: -1, createdAt: -1 };
  else if (sort === "best_selling") sortObj = { salesCount: -1, createdAt: -1 };

  const [products, total] = await Promise.all([
    Product.find(filter)
      .sort(sortObj)
      .skip(skip).limit(limit)
      .populate("categoryId")
      .lean(),
    Product.countDocuments(filter),
  ]);

  return Response.json({ products: products.map(p => serialize(p as Record<string, unknown>)), total, page, limit });
}

export async function POST(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;

  const body = await req.json().catch(() => ({}));
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.errors[0]?.message ?? "Invalid input" }, { status: 400 });
  }

  await connectDB();

  // Auto-generate slug if not provided
  const slug = parsed.data.slug?.trim() ||
    parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now();

  const doSync = async (productId: any) => {
    // Re-fetch with the category populated so the payload can carry categorySlug
    const populated = await Product.findById(productId).populate("categoryId").lean();
    if (!populated) return;
    const payload = await buildWebsiteProductPayload(
      populated as Record<string, any>,
      (populated as Record<string, any>).categoryId ?? null
    );
    await syncProductToWebsite(payload);
  };

  try {
    const product = await Product.create({ ...parsed.data, slug });
    const populated = await Product.findById(product._id).populate("categoryId").lean();
    // Sync to website (fire-and-forget, non-blocking, skip if came from website)
    if (req.headers.get("x-sync-source") !== "website") {
      doSync(product._id).catch(console.error);
    }
    return Response.json(
      { product: serialize((populated ?? product.toObject()) as Record<string, any>) },
      { status: 201 }
    );
  } catch (e: unknown) {
    const msg = (e as Error).message ?? "Failed to create product";
    // Handle duplicate slug
    if (msg.includes("duplicate") || msg.includes("E11000")) {
      const product = await Product.create({
        ...parsed.data,
        slug: slug + "-" + Math.random().toString(36).slice(2, 6),
      });
      if (req.headers.get("x-sync-source") !== "website") {
        doSync(product._id).catch(console.error);
      }
      const populated = await Product.findById(product._id).populate("categoryId").lean();
      return Response.json(
        { product: serialize((populated ?? product.toObject()) as Record<string, any>) },
        { status: 201 }
      );
    }
    return Response.json({ error: msg }, { status: 500 });
  }
}
