export const dynamic = "force-dynamic";

// ONE-TIME setup route — promotes a user to admin by secret key
// Delete or disable this after first use

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";

const SETUP_SECRET = process.env.JWT_SECRET ?? "";

export async function POST(req: NextRequest) {
  const { email, secret } = await req.json().catch(() => ({}));

  // Verify secret matches JWT_SECRET (repurposed as setup key)
  if (!secret || secret !== SETUP_SECRET) {
    return Response.json({ error: "Invalid secret" }, { status: 403 });
  }

  await connectDB();
  const user = await User.findOneAndUpdate(
    { email },
    { $set: { isAdmin: true } },
    { new: true }
  );

  if (!user) return Response.json({ error: "User not found" }, { status: 404 });

  return Response.json({
    ok: true,
    message: `${user.email} is now an admin`,
    user: { id: user._id.toString(), email: user.email, isAdmin: user.isAdmin },
  });
}
