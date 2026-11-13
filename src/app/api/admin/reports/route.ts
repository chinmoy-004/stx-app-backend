export const dynamic = "force-dynamic";

/**
 * GET /api/admin/reports
 *
 * Query params:
 *   period = "day" | "month" | "year" | "custom"
 *   date   = "YYYY-MM-DD"          (for period=day)
 *   month  = "YYYY-MM"             (for period=month)
 *   year   = "YYYY"                (for period=year)
 *   from   = "YYYY-MM-DD"          (for period=custom)
 *   to     = "YYYY-MM-DD"          (for period=custom)
 *
 * Returns:
 *   summary   — total orders, revenue, avg order value, cancelled count
 *   byStatus  — breakdown per status
 *   byDay     — daily revenue + order count within the period
 *   topProducts — top 10 products by qty sold in the period
 *   orders    — full order list (max 200) for the period
 */

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Order } from "@/models/Order";
import { getAuthUser, requireAdmin } from "@/lib/auth";

function parseRange(params: URLSearchParams): { from: Date; to: Date; label: string } {
  const period = params.get("period") ?? "month";

  if (period === "day") {
    const d = params.get("date") ?? new Date().toISOString().slice(0, 10);
    const from = new Date(d + "T00:00:00.000Z");
    const to   = new Date(d + "T23:59:59.999Z");
    return { from, to, label: d };
  }

  if (period === "month") {
    const m = params.get("month") ?? new Date().toISOString().slice(0, 7);
    const [y, mo] = m.split("-").map(Number);
    const from = new Date(y, mo - 1, 1);
    const to   = new Date(y, mo, 0, 23, 59, 59, 999);
    return { from, to, label: m };
  }

  if (period === "year") {
    const yr = parseInt(params.get("year") ?? String(new Date().getFullYear()), 10);
    const from = new Date(yr, 0, 1);
    const to   = new Date(yr, 11, 31, 23, 59, 59, 999);
    return { from, to, label: String(yr) };
  }

  // custom
  const fromStr = params.get("from") ?? new Date().toISOString().slice(0, 10);
  const toStr   = params.get("to")   ?? new Date().toISOString().slice(0, 10);
  return {
    from: new Date(fromStr + "T00:00:00.000Z"),
    to:   new Date(toStr   + "T23:59:59.999Z"),
    label: `${fromStr} → ${toStr}`,
  };
}

export async function GET(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err  = requireAdmin(auth);
  if (err) return err;

  const { searchParams } = new URL(req.url);
  const { from, to, label } = parseRange(searchParams);

  await connectDB();

  const dateMatch = { createdAt: { $gte: from, $lte: to } };

  const [
    allOrders,
    byStatus,
    byDay,
    topProducts,
  ] = await Promise.all([

    // Full order list (max 200)
    Order.find(dateMatch)
      .sort({ createdAt: -1 })
      .limit(200)
      .select("shippingName shippingPhone status total couponCode paymentMethod createdAt items")
      .lean(),

    // Count + revenue by status
    Order.aggregate([
      { $match: dateMatch },
      { $group: { _id: "$status", count: { $sum: 1 }, revenue: { $sum: "$total" } } },
      { $sort: { count: -1 } },
    ]),

    // Daily breakdown
    Order.aggregate([
      { $match: dateMatch },
      {
        $group: {
          _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
          orders: { $sum: 1 },
          revenue: { $sum: "$total" },
          cancelled: { $sum: { $cond: [{ $eq: ["$status", "cancelled"] }, 1, 0] } },
        },
      },
      { $sort: { _id: 1 } },
    ]),

    // Top products by qty
    Order.aggregate([
      { $match: { ...dateMatch, status: { $nin: ["cancelled"] } } },
      { $unwind: "$items" },
      {
        $group: {
          _id: "$items.productId",
          name: { $first: "$items.name" },
          totalQty: { $sum: "$items.qty" },
          revenue: { $sum: { $multiply: ["$items.qty", "$items.unitPrice"] } },
        },
      },
      { $sort: { totalQty: -1 } },
      { $limit: 10 },
    ]),
  ]);

  // Summary
  const totalOrders   = allOrders.length;
  const totalRevenue  = allOrders.filter((o) => o.status !== "cancelled").reduce((s, o) => s + o.total, 0);
  const cancelledCount = allOrders.filter((o) => o.status === "cancelled").length;
  const deliveredCount = allOrders.filter((o) => o.status === "delivered").length;
  const avgOrderValue = totalOrders > 0 ? Math.round(totalRevenue / (totalOrders - cancelledCount || 1)) : 0;

  return Response.json({
    label,
    period: searchParams.get("period") ?? "month",
    from: from.toISOString(),
    to:   to.toISOString(),
    summary: {
      totalOrders,
      totalRevenue,
      avgOrderValue,
      cancelledCount,
      deliveredCount,
    },
    byStatus: byStatus.map((s: { _id: string; count: number; revenue: number }) => ({
      status: s._id,
      count: s.count,
      revenue: s.revenue,
    })),
    byDay: byDay.map((d: { _id: string; orders: number; revenue: number; cancelled: number }) => ({
      date: d._id,
      orders: d.orders,
      revenue: d.revenue,
      cancelled: d.cancelled,
    })),
    topProducts: topProducts.map((p: { _id: string; name: string; totalQty: number; revenue: number }) => ({
      productId: p._id?.toString(),
      name: p.name,
      totalQty: p.totalQty,
      revenue: p.revenue,
    })),
    orders: allOrders.map((o) => ({
      id: o._id.toString(),
      shippingName: o.shippingName,
      shippingPhone: o.shippingPhone,
      status: o.status,
      total: o.total,
      itemCount: (o.items as unknown[]).length,
      couponCode: o.couponCode,
      paymentMethod: o.paymentMethod,
      createdAt: o.createdAt,
    })),
  });
}
