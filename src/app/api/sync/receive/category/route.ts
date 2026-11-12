export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Category } from "@/models/Category";

const SYNC_SECRET = process.env.SYNC_SECRET ?? "";

export async function POST(req: NextRequest) {
  // Verify secret
  if (req.headers.get("x-sync-secret") !== SYNC_SECRET) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  // Loop prevention
  if (req.headers.get("x-sync-source") === "app") {
    return Response.json({ ok: true, skipped: true });
  }

  const data = await req.json().catch(() => ({}));
  if (!data.name || !data.slug) {
    return Response.json({ error: "name and slug required" }, { status: 400 });
  }

  await connectDB();

  await Category.findOneAndUpdate(
    { slug: data.slug },
    {
      name:   data.name,
      slug:   data.slug,
      icon:   data.icon ?? "📦",
      image:  data.image ?? null,
      active: true,
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );

  return Response.json({ ok: true });
}
