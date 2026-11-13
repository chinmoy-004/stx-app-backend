export const dynamic = "force-dynamic";

/**
 * POST /api/auth/verify-email
 * Step 1 of registration: send OTP to the email before creating the account.
 * Body: { email: string }
 * Stores OTP temporarily on any existing pending record or in a temp field.
 * We reuse the User model's resetOtp/resetOtpExpiry fields for this purpose —
 * if no user exists yet, we store a "pending" user with no password.
 */

import { NextRequest } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import { sendOtpEmail } from "@/lib/brevo";
import { rateLimit, getIp } from "@/lib/ratelimit";
import { validateEmailDomain } from "@/lib/emailValidation";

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
  if (!parsed.success) return Response.json({ error: "Invalid email" }, { status: 400 });

  const { email } = parsed.data;

  // Disposable email check
  const domainErr = validateEmailDomain(email);
  if (domainErr) return Response.json({ error: domainErr }, { status: 400 });

  await connectDB();

  // Check if already a full account
  const existing = await User.findOne({ email });
  if (existing && existing.passwordHash && existing.passwordHash.length > 10) {
    return Response.json({ error: "Email already registered. Please sign in." }, { status: 409 });
  }

  const otp = generateOtp();
  const otpHash = await bcrypt.hash(otp, 10);
  const expiry = new Date(Date.now() + 15 * 60 * 1000); // 15 min

  if (existing) {
    // Update pending record
    existing.resetOtp = otpHash;
    existing.resetOtpExpiry = expiry;
    await existing.save();
  } else {
    // Create a minimal pending record to hold the OTP
    await User.create({
      name:            "pending",
      email,
      passwordHash:    "",   // empty = pending, not yet registered
      resetOtp:        otpHash,
      resetOtpExpiry:  expiry,
    });
  }

  try {
    await sendOtpEmail(email, email.split("@")[0], otp);
  } catch (e) {
    console.error("[verify-email] send failed:", e);
    return Response.json({ error: "Failed to send OTP email. Please try again." }, { status: 500 });
  }

  return Response.json({ ok: true, message: "OTP sent to your email. Enter it to complete registration." });
}
