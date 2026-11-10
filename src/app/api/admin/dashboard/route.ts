export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Order } from "@/models/Order";
import { Product } from "@/models/Product";
import { User } from "@/models/User";
import { getAuthUser, requireAdmin } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;

  await connectDB();
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const startOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);

  const [
    totalOrders,
    pendingOrders,
    monthOrders,
    lastMonthOrders,
    totalProducts,
    totalCustomers,
    revenueAgg,
    monthRevenueAgg,
    recentOrders,
    topProducts,
  ] = await Promise.all([
    Order.countDocuments(),
    Order.countDocuments({ status: { $in: ["placed", "confirmed", "processing"] } }),
    Order.countDocuments({ createdAt: { $gte: startOfMonth } }),
    Order.countDocuments({ createdAt: { $gte: startOfLastMonth, $lt: startOfMonth } }),
    Product.countDocuments({ active: true }),
    User.countDocuments({ isAdmin: false }),
    Order.aggregate([
      { $match: { status: { $nin: ["cancelled"] } } },
      { $group: { _id: null, total: { $sum: "$total" } } },
    ]),
    Order.aggregate([
      { $match: { createdAt: { $gte: startOfMonth }, status: { $nin: ["cancelled"] } } },
      { $group: { _id: null, total: { $sum: "$total" } } },
    ]),
    Order.find().sort({ createdAt: -1 }).limit(5).lean(),
    Order.aggregate([
      { $unwind: "$items" },
      { $group: { _id: "$items.productId", name: { $first: "$items.name" }, totalQty: { $sum: "$items.qty" }, revenue: { $sum: { $multiply: ["$items.qty", "$items.unitPrice"] } } } },
      { $sort: { totalQty: -1 } },
      { $limit: 5 },
    ]),
  ]);

  // Last 7 days daily revenue
  const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const dailyRevenue = await Order.aggregate([
    { $match: { createdAt: { $gte: sevenDaysAgo }, status: { $nin: ["cancelled"] } } },
    { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } }, revenue: { $sum: "$total" }, orders: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);

  return Response.json({
    stats: {
      totalOrders,
      pendingOrders,
      monthOrders,
      lastMonthOrders,
      totalProducts,
      totalCustomers,
      totalRevenue: revenueAgg[0]?.total ?? 0,
      monthRevenue: monthRevenueAgg[0]?.total ?? 0,
    },
    recentOrders: recentOrders.map((o) => ({
      id: o._id.toString(),
      status: o.status,
      total: o.total,
      shippingName: o.shippingName,
      createdAt: o.createdAt,
    })),
    topProducts,
    dailyRevenue,
  });
}
