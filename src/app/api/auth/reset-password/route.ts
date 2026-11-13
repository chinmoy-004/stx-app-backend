export const dynamic = "force-dynamic";

/**
 * POST /api/auth/reset-password
 * Body: { email, otp, newPassword }
 * Verifies OTP, hashes new password, clears OTP fields.
 */

import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import { signToken } from "@/lib/auth";
import { rateLimit, getIp } from "@/lib/ratelimit";

const schema = z.object({
  email:       z.string().email().toLowerCase().trim(),
  otp:         z.string().length(6),
  newPassword: z.string().min(8).max(100),
});

export async function POST(req: NextRequest) {
  if (!rateLimit(getIp(req), 10, 60_000)) {
    return Response.json({ error: "Too many requests" }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: parsed.error.errors[0]?.message ?? "Invalid input" }, { status: 400 });
  }

  const { email, otp, newPassword } = parsed.data;
  await connectDB();

  const user = await User.findOne({ email });
  if (!user || !user.resetOtp || !user.resetOtpExpiry) {
    return Response.json({ error: "Invalid or expired OTP" }, { status: 400 });
  }

  if (new Date() > user.resetOtpExpiry) {
    return Response.json({ error: "OTP has expired. Please request a new one." }, { status: 400 });
  }

  const otpMatch = await bcrypt.compare(otp, user.resetOtp);
  if (!otpMatch) {
    return Response.json({ error: "Incorrect OTP" }, { status: 400 });
  }

  // Set new password, clear OTP
  user.passwordHash   = await bcrypt.hash(newPassword, 12);
  user.resetOtp       = "";
  user.resetOtpExpiry = null;
  await user.save();

  const token = await signToken({
    id:      user._id.toString(),
    email:   user.email,
    isAdmin: user.isAdmin,
  });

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
  });
}
