export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { Banner } from "@/models/Banner";
import { getAuthUser, requireAdmin } from "@/lib/auth";

const schema = z.object({
  title: z.string().max(100).default(""),
  subtitle: z.string().max(200).default(""),
  image: z.string().min(1),
  linkType: z.enum(["product", "category", "url"]).default("url"),
  linkValue: z.string().default(""),
  active: z.boolean().default(true),
  order: z.number().int().default(0),
});

export async function GET() {
  await connectDB();
  const banners = await Banner.find({ active: true }).sort({ order: 1 }).lean();
  return Response.json({
    banners: banners.map((b) => ({
      id: b._id.toString(),
      title: b.title, subtitle: b.subtitle, image: b.image,
      linkType: b.linkType, linkValue: b.linkValue, order: b.order,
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
  const banner = await Banner.create(parsed.data);
  return Response.json({ banner }, { status: 201 });
}
