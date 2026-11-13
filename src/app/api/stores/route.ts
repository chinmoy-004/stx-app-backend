export const dynamic = "force-dynamic";

import { connectDB } from "@/lib/db";
import { Store } from "@/models/Store";

export async function GET() {
  await connectDB();
  const stores = await Store.find({ active: true }).sort({ order: 1, createdAt: 1 }).lean();
  return Response.json({
    stores: stores.map((s) => ({
      id: s._id.toString(),
      name: s.name,
      phone: s.phone,
      address: s.address,
      hours: s.hours,
      website: s.website,
      mapUrl: s.mapUrl,
    })),
  });
}
