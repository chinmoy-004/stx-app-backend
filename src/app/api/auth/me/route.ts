export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import { getAuthUser, requireAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  await connectDB();
  const user = await User.findById(auth!.id).lean();
  if (!user) return Response.json({ error: "User not found" }, { status: 404 });
  return Response.json({
    user: { id: user._id.toString(), name: user.name, email: user.email, phone: user.phone, address: user.address, isAdmin: user.isAdmin },
  });
}
