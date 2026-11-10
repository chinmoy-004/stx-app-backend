export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import { signToken } from "@/lib/auth";
import { rateLimit, getIp } from "@/lib/ratelimit";

const schema = z.object({
  email: z.string().email().toLowerCase().trim(),
  password: z.string().min(1).max(100),
});

export async function POST(req: NextRequest) {
  if (!rateLimit(getIp(req), 10, 60_000)) {
    return Response.json({ error: "Too many requests" }, { status: 429 });
  }
  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid email or password" }, { status: 400 });
  }
  const { email, password } = parsed.data;
  await connectDB();
  const user = await User.findOne({ email });
  if (!user) return Response.json({ error: "Invalid email or password" }, { status: 401 });
  const ok = await bcrypt.compare(password, user.passwordHash);
  if (!ok) return Response.json({ error: "Invalid email or password" }, { status: 401 });
  const token = await signToken({ id: user._id.toString(), email: user.email, isAdmin: user.isAdmin });
  return Response.json({
    token,
    user: { id: user._id.toString(), name: user.name, email: user.email, phone: user.phone, address: user.address, isAdmin: user.isAdmin },
  });
}
