export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import { Order } from "@/models/Order";
import { getAuthUser, requireAdmin } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;

  const { searchParams } = new URL(req.url);
  const page = Math.max(1, parseInt(searchParams.get("page") ?? "1", 10));
  const limit = Math.min(50, parseInt(searchParams.get("limit") ?? "20", 10));
  const q = searchParams.get("q")?.trim() ?? "";

  await connectDB();

  const filter = q
    ? { isAdmin: false, $or: [{ name: { $regex: q, $options: "i" } }, { email: { $regex: q, $options: "i" } }] }
    : { isAdmin: false };

  const [customers, total] = await Promise.all([
    User.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    User.countDocuments(filter),
  ]);

  // Get order counts per customer
  const ids = customers.map((c) => c._id);
  const orderCounts = await Order.aggregate([
    { $match: { userId: { $in: ids } } },
    { $group: { _id: "$userId", count: { $sum: 1 }, total: { $sum: "$total" } } },
  ]);
  const orderMap = Object.fromEntries(orderCounts.map((o) => [o._id.toString(), o]));

  return Response.json({
    customers: customers.map((c) => ({
      id: c._id.toString(),
      name: c.name,
      email: c.email,
      phone: c.phone,
      createdAt: c.createdAt,
      orderCount: orderMap[c._id.toString()]?.count ?? 0,
      totalSpent: orderMap[c._id.toString()]?.total ?? 0,
    })),
    total, page, limit,
  });
}
