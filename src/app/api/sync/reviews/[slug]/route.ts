export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";

const WEBSITE_URL = process.env.WEBSITE_BACKEND_URL ?? "https://smarttech-stb-backend.vercel.app";
const SYNC_SECRET = process.env.SYNC_SECRET ?? "";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  if (!slug) return Response.json({ reviews: [] });
  const url = WEBSITE_URL + "/api/sync/reviews/" + encodeURIComponent(slug);
  try {
    const r = await fetch(url, {
      headers: { "x-sync-secret": SYNC_SECRET },
      signal: AbortSignal.timeout(10000),
    });
    if (!r.ok) return Response.json({ reviews: [] });
    const data = await r.json() as { reviews?: unknown[] };
    return Response.json({ reviews: data.reviews ?? [] });
  } catch {
    return Response.json({ reviews: [] });
  }
}