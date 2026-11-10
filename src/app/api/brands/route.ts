export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Brand } from "@/models/Brand";
import { getAuthUser, requireAdmin } from "@/lib/auth";

const schema = z.object({
  name: z.string().min(1).max(100).trim(),
  slug: z.string().min(1).max(100).toLowerCase().trim(),
  logo: z.string().nullable().optional(),
  description: z.string().max(500).optional().default(""),
  active: z.boolean().optional().default(true),
});

export async function GET() {
  await connectDB();
  const brands = await Brand.find({ active: true }).sort({ name: 1 }).lean();
  return Response.json({ brands: brands.map((b) => ({ id: b._id.toString(), name: b.name, slug: b.slug, logo: b.logo, description: b.description })) });
}

export async function POST(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  await connectDB();
  const brand = await Brand.create(parsed.data);
  return Response.json({ brand: { id: brand._id.toString(), ...parsed.data } }, { status: 201 });
}
