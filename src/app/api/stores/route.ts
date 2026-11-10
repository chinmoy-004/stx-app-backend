export const dynamic = "force-dynamic";

import { connectDB } from "@/lib/db";
import { Store } from "@/models/Store";

export async function GET() {
  await connectDB();
  const stores = await Store.find({ active: true }).sort({ order: 1, createdAt: 1 }).lean();
  if (stores.length === 0) {
    return Response.json({
      stores: [
        { id: "1", name: "STX Main Store", address: "Shop #12, Tech Plaza, Main Boulevard, Dhaka", phone: "+880-1700-000000", hours: "Mon–Sat: 10am – 9pm", mapUrl: "https://maps.google.com/?q=Dhaka", website: "" },
        { id: "2", name: "STX Chittagong Branch", address: "Unit 5, Digital Mall, GEC Circle, Chattogram", phone: "+880-1700-111111", hours: "Mon–Sat: 11am – 9pm", mapUrl: "https://maps.google.com/?q=Chattogram", website: "" },
      ],
    });
  }
  return Response.json({
    stores: stores.map((s) => ({
      id: s._id.toString(), name: s.name, phone: s.phone,
      address: s.address, hours: s.hours, website: s.website, mapUrl: s.mapUrl,
    })),
  });
}
