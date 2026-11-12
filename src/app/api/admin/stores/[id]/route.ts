export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Store } from "@/models/Store";
import { getAuthUser, requireAdmin } from "@/lib/auth";

const schema = z.object({
  name: z.string().min(1).max(100).trim().optional(),
  phone: z.string().min(5).max(30).trim().optional(),
  address: z.string().max(300).optional(),
  hours: z.string().max(100).optional(),
  website: z.string().max(200).optional(),
  mapUrl: z.string().max(500).optional(),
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
  const store = await Store.findByIdAndUpdate(params.id, { $set: parsed.data }, { new: true }).lean();
  if (!store) return Response.json({ error: "Store not found" }, { status: 404 });
  return Response.json({ store });
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  await connectDB();
  await Store.findByIdAndDelete(params.id);
  return Response.json({ ok: true });
}
