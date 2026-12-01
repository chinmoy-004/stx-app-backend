export const dynamic = "force-dynamic";
import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Category } from "@/models/Category";
import { getAuthUser, requireAdmin } from "@/lib/auth";
import { syncCategoryToWebsite, slugify } from "@/lib/syncToWebsite";
function serialize(c: Record<string, any>) {
  return {
    id: (c._id as { toString(): string }).toString(),
    name: c.name, icon: c.icon,
    image: c.image ?? null,
    description: c.description ?? "",
    parentId: c.parentId ? (c.parentId as { toString(): string }).toString() : null,
    slug: c.slug,
  };
}
const schema = z.object({
  name: z.string().min(1).max(80).trim().optional(),
  icon: z.string().max(10).optional(),
  image: z.string().nullable().optional(),
  description: z.string().max(2000).optional(),
  active: z.boolean().optional(),
  order: z.number().int().optional(),
});
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  await connectDB();
  const cat = await Category.findByIdAndUpdate(params.id, { $set: parsed.data }, { new: true }).lean().catch(() => null);
  if (!cat) return Response.json({ error: "Category not found" }, { status: 404 });
  const c = cat as Record<string, any>;
  // Ensure a slug exists (legacy docs may have none) — persist before syncing
  let slug = c.slug as string | undefined;
  if (!slug) {
    const base = slugify(String(c.name ?? "")) || "category";
    slug = `${base}-${String(c._id).slice(-6)}`;
    await Category.updateOne({ _id: c._id }, { $set: { slug } }).exec();
    c.slug = slug;
  }
  // Sync to website
  if (req.headers.get("x-sync-source") !== "website") {
    syncCategoryToWebsite({
      name: c.name,
      slug,
      description: c.description ?? "",
      image: c.image ?? "",
    }).catch(console.error);
  }
  return Response.json({ category: serialize(c) });
}
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  await connectDB();
  const cat = await Category.findByIdAndDelete(params.id).catch(() => null);
  if (!cat) return Response.json({ error: "Category not found" }, { status: 404 });
  return Response.json({ ok: true });
}
