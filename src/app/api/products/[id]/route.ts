export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Product } from "@/models/Product";
import { Category } from "@/models/Category"; // ensure Category schema is registered for populate("categoryId")
import { getAuthUser, requireAdmin } from "@/lib/auth";
import {
  syncProductToWebsite,
  syncProductDeleteToWebsite,
  buildWebsiteProductPayload,
  ensureProductSlug,
} from "@/lib/syncToWebsite";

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
  return {
    id:             (p._id as { toString(): string }).toString(),
    name:           p.name,
    brand:          p.brand,
    description:    p.description,
    categoryId,
    thumbnail:      p.thumbnail ?? "",
    price:          p.price,
    salePrice:      p.salePrice,
    images:         p.images,
    youtubeUrl:     p.youtubeUrl,
    hasVariants:    p.hasVariants,
    variants:       p.variants,
    stock:          p.stock,
    trending:       p.trending,
    featured:       p.featured ?? false,
    active:         p.active ?? true,
    specifications: p.specifications ?? {},
    sku:            p.sku ?? "",
    averageRating:  p.averageRating ?? 0,
    reviewCount:    p.reviewCount ?? 0,
    slug:           p.slug ?? null,
    categorySlug,
    tags:           p.tags ?? [],
    createdAt:      p.createdAt,
    updatedAt:      p.updatedAt,
  };
}
const updateSchema = z.object({
  name:           z.string().min(1).max(200).trim().optional(),
  brand:          z.string().max(80).optional(),
  description:    z.string().max(10000).optional(),
  categoryId:     z.string().nullable().optional(),
  thumbnail:      z.string().optional(),
  price:          z.number().min(0).optional(),
  salePrice:      z.number().min(0).nullable().optional(),
  images:         z.array(z.string()).max(20).optional(),
  youtubeUrl:     z.string().max(200).optional(),
  hasVariants:    z.boolean().optional(),
  variants:       z.array(z.object({
    name:  z.string(),
    price: z.number().min(0),
    stock: z.number().int().min(0).default(0),
    sku:   z.string().default(""),
  })).max(25).optional(),
  stock:          z.number().int().min(0).optional(),
  trending:       z.boolean().optional(),
  isHeroProduct:  z.boolean().optional(),
  featured:       z.boolean().optional(),
  active:         z.boolean().optional(),
  specifications: z.record(z.string()).optional(),
  sku:            z.string().max(60).optional(),
  tags:           z.array(z.string()).optional(),
});
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  await connectDB();
  const product = await Product.findById(params.id).populate("categoryId").lean().catch(() => null);
  if (!product) return Response.json({ error: "Product not found" }, { status: 404 });
  return Response.json({ product: serialize(product as Record<string, unknown>) });
}
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  const body = await req.json().catch(() => ({}));
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.message }, { status: 400 });
  await connectDB();
  const updated = await Product.findByIdAndUpdate(
    params.id, { $set: parsed.data }, { new: true }
  ).catch(() => null);
  if (!updated) return Response.json({ error: "Product not found" }, { status: 404 });
  // Re-fetch with the category populated so the payload can carry categorySlug
  const product = await Product.findById(params.id).populate("categoryId").lean();
  if (!product) return Response.json({ error: "Product not found" }, { status: 404 });
  // Sync to website (non-blocking, skip if came from website)
  if (req.headers.get("x-sync-source") !== "website") {
    buildWebsiteProductPayload(
      product as Record<string, any>,
      (product as Record<string, any>).categoryId ?? null
    )
      .then((payload) => syncProductToWebsite(payload))
      .catch(console.error);
  }
  return Response.json({ product: serialize(product as Record<string, unknown>) });
}
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  await connectDB();
  const product = await Product.findById(params.id).lean().catch(() => null);
  if (!product) return Response.json({ error: "Product not found" }, { status: 404 });
  // Ensure the doc has a slug BEFORE deleting, so the website delete targets
  // the right slug (legacy docs may have none). ensureProductSlug persists it.
  const slug = await ensureProductSlug(product as Record<string, any>);
  await Product.findByIdAndDelete(params.id);
  // Sync delete to website
  if (req.headers.get("x-sync-source") !== "website") {
    syncProductDeleteToWebsite(slug).catch(console.error);
  }
  return Response.json({ ok: true });
}
