export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Product } from "@/models/Product";
import { getAuthUser, requireAdmin } from "@/lib/auth";
import { syncProductToWebsite, syncProductDeleteToWebsite } from "@/lib/syncToWebsite";

function serialize(p: Record<string, unknown>) {
  return {
    id:             (p._id as { toString(): string }).toString(),
    name:           p.name,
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
  const product = await Product.findById(params.id).lean().catch(() => null);
  if (!product) return Response.json({ error: "Product not found" }, { status: 404 });
  return Response.json({ product: serialize(product as Record<string, unknown>) });
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;

  const body = await req.json().catch(() => ({}));
  const parsed = updateSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });

  await connectDB();
  const product = await Product.findByIdAndUpdate(
    params.id, { $set: parsed.data }, { new: true }
  ).lean().catch(() => null);
  if (!product) return Response.json({ error: "Product not found" }, { status: 404 });

  // Sync to website (non-blocking, skip if came from website)
  if (req.headers.get("x-sync-source") !== "website") {
    syncProductToWebsite(serialize(product as Record<string, unknown>)).catch(console.error);
  }

  return Response.json({ product: serialize(product as Record<string, unknown>) });
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;

  await connectDB();
  const product = await Product.findByIdAndDelete(params.id).lean().catch(() => null);
  if (!product) return Response.json({ error: "Product not found" }, { status: 404 });

  // Sync delete to website
  if (req.headers.get("x-sync-source") !== "website") {
    const slug = (product as Record<string, unknown>).slug as string;
    if (slug) syncProductDeleteToWebsite(slug).catch(console.error);
  }

  return Response.json({ ok: true });
}
