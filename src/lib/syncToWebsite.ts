/**
 * syncToWebsite.ts
 * Fire-and-forget helpers to push changes from the App backend → Website backend.
 * Always sets x-sync-source: app to prevent infinite loops.
 */

const WEBSITE_URL = process.env.WEBSITE_BACKEND_URL ?? "https://smarttech-stb-backend.vercel.app";
const SYNC_SECRET = process.env.SYNC_SECRET ?? "";

async function post(path: string, body: Record<string, unknown>, method = "POST") {
  if (!SYNC_SECRET) return;
  try {
    await fetch(`${WEBSITE_URL}${path}`, {
      method,
      headers: {
        "Content-Type": "application/json",
        "x-sync-secret": SYNC_SECRET,
        "x-sync-source": "app", // loop prevention
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    console.error("[SYNC→WEBSITE]", (err as Error).message);
  }
}

export async function syncProductToWebsite(product: Record<string, unknown>) {
  await post("/api/sync/receive/product", product);
}

export async function syncProductDeleteToWebsite(slug: string) {
  await post("/api/sync/receive/product", { slug }, "DELETE");
}

export async function syncCategoryToWebsite(category: Record<string, unknown>) {
  await post("/api/sync/receive/category", category);
}
