import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Brand } from "@/models/Brand";
import { getAuthUser, requireAdmin } from "@/lib/auth";

const schema = z.object({
  name: z.string().min(1).max(100).trim().optional(),
  slug: z.string().min(1).max(100).toLowerCase().trim().optional(),
  logo: z.string().nullable().optional(),
  description: z.string().max(500).optional(),
  active: z.boolean().optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  await connectDB();
  const brand = await Brand.findByIdAndUpdate(params.id, { $set: parsed.data }, { new: true }).lean();
  if (!brand) return Response.json({ error: "Brand not found" }, { status: 404 });
  return Response.json({ brand });
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  await connectDB();
  await Brand.findByIdAndDelete(params.id);
  return Response.json({ ok: true });
}
