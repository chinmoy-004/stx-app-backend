export const dynamic = "force-dynamic";

import { connectDB } from "@/lib/db";
import { Product } from "@/models/Product";

// GET /api/products/brands — distinct brand list for filter chips
export async function GET() {
  await connectDB();
  const brands = await Product.distinct("brand", { active: { $ne: false }, brand: { $ne: "" } });
  return Response.json({ brands: brands.sort() });
}
