export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Category } from "@/models/Category";
import { getAuthUser, requireAdmin } from "@/lib/auth";
import { syncCategoryToWebsite } from "@/lib/syncToWebsite";

const schema = z.object({
  name: z.string().min(1).max(80).trim(),
  slug: z.string().min(1).max(80).toLowerCase().trim().optional(),
  icon: z.string().max(10).default("📦"),
  image: z.string().nullable().optional(),
  description: z.string().max(2000).default(""),
  parentId: z.string().nullable().optional(),
  active: z.boolean().default(true),
  order: z.number().int().default(0),
});

export async function GET() {
  await connectDB();
  const categories = await Category.find({ active: true }).sort({ order: 1, name: 1 }).lean();
  return Response.json({
    categories: categories.map((c) => ({
      id: (c._id as { toString(): string }).toString(),
      name: c.name,
      icon: c.icon,
      image: c.image ?? null,
      description: c.description ?? "",
      parentId: c.parentId ? c.parentId.toString() : null,
      slug: c.slug,
    })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  await connectDB();
  const slug = parsed.data.slug ?? parsed.data.name.toLowerCase().replace(/[^a-z0-9]+/g, "-") + "-" + Date.now();
  const cat = await Category.create({ ...parsed.data, slug });
  // Sync to website
  if (req.headers.get("x-sync-source") !== "website") {
    syncCategoryToWebsite({
      name: cat.name,
      slug: cat.slug,
      description: cat.description ?? "",
      image: cat.image ?? "",
    }).catch(console.error);
  }
  return Response.json({
    category: {
      id: cat._id.toString(), name: cat.name, icon: cat.icon,
      image: cat.image ?? null, description: cat.description ?? "",
      parentId: cat.parentId ? cat.parentId.toString() : null, slug: cat.slug,
    },
  }, { status: 201 });
}
