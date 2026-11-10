export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Address } from "@/models/Address";
import { getAuthUser, requireAuth } from "@/lib/auth";

const schema = z.object({
  label: z.string().max(30).default("Home"),
  name: z.string().min(2).max(80).trim(),
  phone: z.string().min(5).max(20).trim(),
  address: z.string().min(5).max(300).trim(),
  city: z.string().min(2).max(60).trim(),
  postcode: z.string().max(10).default(""),
  isDefault: z.boolean().default(false),
});

export async function GET(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  await connectDB();
  const addresses = await Address.find({ userId: auth!.id }).sort({ isDefault: -1, createdAt: -1 }).lean();
  return Response.json({
    addresses: addresses.map((a) => ({
      id: a._id.toString(), label: a.label, name: a.name,
      phone: a.phone, address: a.address, city: a.city,
      postcode: a.postcode, isDefault: a.isDefault,
    })),
  });
}

export async function POST(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  await connectDB();
  if (parsed.data.isDefault) {
    await Address.updateMany({ userId: auth!.id }, { $set: { isDefault: false } });
  }
  const addr = await Address.create({ ...parsed.data, userId: auth!.id });
  return Response.json({ address: addr }, { status: 201 });
}
