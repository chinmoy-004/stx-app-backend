export const dynamic = "force-dynamic";

/**
 * POST /api/auth/register
 * Body: { name, email, phone, password, otp }
 * OTP is mandatory — user must have called /api/auth/verify-email first.
 */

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
  otp:      z.string().length(6, "OTP must be exactly 6 digits"),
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

  const { name, email, phone, password, otp } = parsed.data;

  // Disposable email check
  const domainErr = validateEmailDomain(email);
  if (domainErr) return Response.json({ error: domainErr }, { status: 400 });

  await connectDB();

  const pending = await User.findOne({ email });

  // Must have requested OTP first
  if (!pending || !pending.resetOtp || !pending.resetOtpExpiry) {
    return Response.json({ error: "Please request an OTP first by clicking 'Send OTP'." }, { status: 400 });
  }

  // Check expiry
  if (new Date() > pending.resetOtpExpiry) {
    return Response.json({ error: "OTP has expired. Please request a new one." }, { status: 400 });
  }

  // Verify OTP
  const otpMatch = await bcrypt.compare(otp, pending.resetOtp);
  if (!otpMatch) {
    return Response.json({ error: "Incorrect OTP. Please check your email." }, { status: 400 });
  }

  // Check if already a full account
  if (pending.passwordHash && pending.passwordHash.length > 10) {
    return Response.json({ error: "Email already registered. Please sign in." }, { status: 409 });
  }

  // Complete the registration
  pending.name           = name;
  pending.phone          = phone;
  pending.passwordHash   = await bcrypt.hash(password, 12);
  pending.resetOtp       = "";
  pending.resetOtpExpiry = null;
  await pending.save();

  const token = await signToken({
    id:      pending._id.toString(),
    email:   pending.email,
    isAdmin: pending.isAdmin,
  });

  return Response.json({
    token,
    user: {
      id:      pending._id.toString(),
      name:    pending.name,
      email:   pending.email,
      phone:   pending.phone,
      address: pending.address,
      isAdmin: pending.isAdmin,
    },
  }, { status: 201 });
}
