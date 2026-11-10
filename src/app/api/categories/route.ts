export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { ICategory } from "@/models/Category";
import { Types } from "mongoose";
import { getAuthUser, requireAdmin } from "@/lib/auth";

function serialize(c: ICategory & { _id: Types.ObjectId }) {
  return { id: c._id.toString(), name: c.name, icon: c.icon };
}

const schema = z.object({
  name: z.string().min(1).max(80).trim(),
  icon: z.string().max(10).default("📦"),
});

export async function GET() {
  await connectDB();
  const categories = await Category.find().sort({ name: 1 }).lean();
  return Response.json({ categories: categories.map(serialize) });
}

export async function POST(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  await connectDB();
  const cat = await Category.create(parsed.data);
  return Response.json({ category: serialize(cat.toObject()) }, { status: 201 });
}
