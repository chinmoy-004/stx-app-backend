export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Notification } from "@/models/Notification";
import { getAuthUser, requireAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  await connectDB();
  const notifications = await Notification.find({ userId: auth!.id })
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  const unreadCount = await Notification.countDocuments({ userId: auth!.id, read: false });
  return Response.json({
    notifications: notifications.map((n) => ({
      id: n._id.toString(), title: n.title, body: n.body,
      type: n.type, read: n.read, createdAt: n.createdAt,
    })),
    unreadCount,
  });
}

// Mark all as read
export async function PATCH(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  await connectDB();
  await Notification.updateMany({ userId: auth!.id, read: false }, { $set: { read: true } });
  return Response.json({ ok: true });
}
