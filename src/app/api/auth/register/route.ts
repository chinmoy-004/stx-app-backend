export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import { signToken } from "@/lib/auth";
import { rateLimit, getIp } from "@/lib/ratelimit";
import { validateEmailDomain } from "@/lib/emailValidation";

const schema = z.object({
  name:     z.string().min(2).max(80).trim(),
  email:    z.string().email().toLowerCase().trim(),
  phone:    z.string().max(30).optional().default(""),
  password: z.string().min(8).max(100),
});

export async function POST(req: NextRequest) {
  if (!rateLimit(getIp(req), 5, 60_000)) {
    return Response.json({ error: "Too many requests" }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.errors[0]?.message ?? "Invalid input" }, { status: 400 });
  }

  const { name, email, phone, password } = parsed.data;

  // Disposable email check
  const domainErr = validateEmailDomain(email);
  if (domainErr) return Response.json({ error: domainErr }, { status: 400 });

  await connectDB();
  const existing = await User.findOne({ email }).lean();
  if (existing) return Response.json({ error: "Email already registered" }, { status: 409 });

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await User.create({ name, email, phone, passwordHash });
  const token = await signToken({ id: user._id.toString(), email: user.email, isAdmin: user.isAdmin });

  return Response.json({
    token,
    user: {
      id:      user._id.toString(),
      name:    user.name,
      email:   user.email,
      phone:   user.phone,
      address: user.address,
      isAdmin: user.isAdmin,
    },
  }, { status: 201 });
}
