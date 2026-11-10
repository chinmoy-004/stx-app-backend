export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Product } from "@/models/Product";
import { getAuthUser, requireAdmin } from "@/lib/auth";
import { rateLimit, getIp } from "@/lib/ratelimit";

function serialize(p: Record<string, unknown>) {
  return {
    id: (p._id as { toString(): string }).toString(),
    name: p.name, brand: p.brand, description: p.description,
    categoryId: p.categoryId ? (p.categoryId as { toString(): string }).toString() : null,
    price: p.price, salePrice: p.salePrice, images: p.images,
    youtubeUrl: p.youtubeUrl, hasVariants: p.hasVariants, variants: p.variants,
    stock: p.stock, trending: p.trending, createdAt: p.createdAt, updatedAt: p.updatedAt,
  };
}

const createSchema = z.object({
  name: z.string().min(1).max(200).trim(),
  brand: z.string().max(80).default(""),
  description: z.string().max(5000).default(""),
  categoryId: z.string().nullable().optional(),
  price: z.number().min(0),
  salePrice: z.number().min(0).nullable().optional(),
  images: z.array(z.string().url()).max(20).default([]),
  youtubeUrl: z.string().max(200).default(""),
  hasVariants: z.boolean().default(false),
  variants: z.array(z.object({ name: z.string().max(100), price: z.number().min(0) })).max(25).default([]),
  stock: z.number().int().min(0).default(0),
  trending: z.boolean().default(false),
});

export async function GET(req: NextRequest) {
  if (!rateLimit(getIp(req), 60, 60_000)) {
    return Response.json({ error: "Too many requests" }, { status: 429 });
  }
  const { searchParams } = new URL(req.url);
  const q = searchParams.get("q")?.trim() ?? "";
  const category = searchParams.get("category");
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const limit = Math.min(40, Math.max(1, parseInt(searchParams.get("limit") ?? "20", 10)));
  const skip = (page - 1) * limit;

  await connectDB();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const filter: Record<string, any> = {};
  if (q) filter.$text = { $search: q };
  if (category && /^[a-f\d]{24}$/i.test(category)) filter.categoryId = category;

  const [products, total] = await Promise.all([
    Product.find(filter).sort(q ? { score: { $meta: "textScore" } } : { createdAt: -1 }).skip(skip).limit(limit).lean(),
    Product.countDocuments(filter),
  ]);

  return Response.json({ products: products.map(serialize), total, page, limit });
}

export async function POST(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  const body = await req.json().catch(() => ({}));
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  await connectDB();
  const product = await Product.create(parsed.data);
  return Response.json({ product: serialize(product.toObject()) }, { status: 201 });
}
