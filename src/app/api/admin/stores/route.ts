export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Store } from "@/models/Store";
import { getAuthUser, requireAdmin } from "@/lib/auth";

const schema = z.object({
  name: z.string().min(1).max(100).trim(),
  phone: z.string().min(5).max(30).trim(),
  address: z.string().max(300).default(""),
  hours: z.string().max(100).default(""),
  website: z.string().max(200).default(""),
  mapUrl: z.string().max(500).default(""),
  active: z.boolean().default(true),
  order: z.number().int().default(0),
});

export async function GET(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  await connectDB();
  const stores = await Store.find().sort({ order: 1, createdAt: 1 }).lean();
  return Response.json({ stores: stores.map((s) => ({ id: s._id.toString(), name: s.name, phone: s.phone, address: s.address, hours: s.hours, website: s.website, mapUrl: s.mapUrl, active: s.active })) });
}

export async function POST(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  await connectDB();
  const store = await Store.create(parsed.data);
  return Response.json({ store: { id: store._id.toString(), ...parsed.data } }, { status: 201 });
}
