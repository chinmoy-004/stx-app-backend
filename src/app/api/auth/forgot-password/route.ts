export const dynamic = "force-dynamic";

/**
 * POST /api/auth/forgot-password
 * Body: { email: string }
 * Generates a 6-digit OTP, stores it (hashed) on the user, sends via Brevo.
 * Always returns 200 so we don't leak whether an email exists.
 */

import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import { sendOtpEmail } from "@/lib/brevo";
import { rateLimit, getIp } from "@/lib/ratelimit";

const schema = z.object({
  email: z.string().email().toLowerCase().trim(),
});

function generateOtp(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

export async function POST(req: NextRequest) {
  if (!rateLimit(getIp(req), 5, 60_000)) {
    return Response.json({ error: "Too many requests. Please wait a minute." }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Invalid email" }, { status: 400 });
  }

  await connectDB();
  const user = await User.findOne({ email: parsed.data.email });

  // Always return success — don't reveal if email exists
  if (!user) {
    return Response.json({ ok: true, message: "If that email is registered, an OTP has been sent." });
  }

  const otp = generateOtp();
  const otpHash = await bcrypt.hash(otp, 10);
  const expiry = new Date(Date.now() + 15 * 60 * 1000); // 15 minutes

  user.resetOtp = otpHash;
  user.resetOtpExpiry = expiry;
  await user.save();

  try {
    await sendOtpEmail(user.email, user.name, otp);
  } catch (e) {
    console.error("[forgot-password] email failed:", e);
    // Still return ok — user can retry, don't expose internal errors
  }

  return Response.json({ ok: true, message: "If that email is registered, an OTP has been sent." });
}
