export const dynamic = "force-dynamic";

/**
 * POST /api/auth/google
 * Receives a Google ID token from the mobile app (expo-auth-session / Google Sign-In),
 * verifies it via Google's tokeninfo endpoint, upserts the user, returns a JWT.
 */

import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import { signToken } from "@/lib/auth";
import { rateLimit, getIp } from "@/lib/ratelimit";
import { validateEmailDomain } from "@/lib/emailValidation";

const schema = z.object({
  idToken: z.string().min(10),
});

interface GoogleTokenInfo {
  sub: string;       // Google user ID
  email: string;
  email_verified: string;
  name: string;
  picture?: string;
  error_description?: string;
}

async function verifyGoogleIdToken(idToken: string): Promise<GoogleTokenInfo> {
  // Verify via Google's tokeninfo endpoint (no library needed, works on serverless)
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${idToken}`);
  const data: GoogleTokenInfo = await res.json();
  if (!res.ok || data.error_description) {
    throw new Error("Invalid Google token");
  }
  if (data.email_verified !== "true") {
    throw new Error("Google account email is not verified");
  }
  return data;
}

export async function POST(req: NextRequest) {
  if (!rateLimit(getIp(req), 10, 60_000)) {
    return Response.json({ error: "Too many requests" }, { status: 429 });
  }

  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return Response.json({ error: "Missing idToken" }, { status: 400 });
  }

  let googleInfo: GoogleTokenInfo;
  try {
    googleInfo = await verifyGoogleIdToken(parsed.data.idToken);
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 401 });
  }

  // Disposable email check
  const domainErr = validateEmailDomain(googleInfo.email);
  if (domainErr) {
    return Response.json({ error: domainErr }, { status: 400 });
  }

  await connectDB();

  // Upsert: find by googleId or email, update or create
  let user = await User.findOne({
    $or: [{ googleId: googleInfo.sub }, { email: googleInfo.email }],
  });

  if (user) {
    // Update Google ID if missing
    if (!user.googleId) user.googleId = googleInfo.sub;
    if (!user.name && googleInfo.name) user.name = googleInfo.name;
    await user.save();
  } else {
    user = await User.create({
      name:         googleInfo.name || googleInfo.email.split("@")[0],
      email:        googleInfo.email,
      googleId:     googleInfo.sub,
      passwordHash: "",   // Google-only account has no password
      phone:        "",
      address:      "",
    });
  }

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
