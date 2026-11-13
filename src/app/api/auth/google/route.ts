export const dynamic = "force-dynamic";

/**
 * POST /api/auth/google
 * Accepts either:
 *   { idToken: string }                        — Web/iOS flow: verify via Google tokeninfo
 *   { accessToken: string, userInfo: object }  — Android native flow: user info already fetched
 */

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import { signToken } from "@/lib/auth";
import { rateLimit, getIp } from "@/lib/ratelimit";
import { validateEmailDomain } from "@/lib/emailValidation";

interface GoogleUserInfo {
  sub: string;
  email: string;
  email_verified?: string | boolean;
  name?: string;
  error_description?: string;
  error?: string;
}

async function verifyIdToken(idToken: string): Promise<GoogleUserInfo> {
  const res = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${idToken}`);
  const data = await res.json() as GoogleUserInfo;
  if (!res.ok || data.error_description || data.error) {
    throw new Error("Invalid Google token");
  }
  if (data.email_verified !== "true" && data.email_verified !== true) {
    throw new Error("Google account email is not verified");
  }
  return data;
}

async function verifyAccessToken(accessToken: string): Promise<GoogleUserInfo> {
  const res = await fetch(`https://www.googleapis.com/oauth2/v3/userinfo?access_token=${accessToken}`);
  const data = await res.json() as GoogleUserInfo;
  if (!res.ok || data.error) throw new Error("Invalid Google access token");
  if (!data.email) throw new Error("Could not get email from Google");
  return data;
}

export async function POST(req: NextRequest) {
  if (!rateLimit(getIp(req), 10, 60_000)) {
    return Response.json({ error: "Too many requests" }, { status: 429 });
  }

  const body = await req.json().catch(() => ({})) as {
    idToken?: string;
    accessToken?: string;
    userInfo?: GoogleUserInfo;
  };

  if (!body.idToken && !body.accessToken) {
    return Response.json({ error: "idToken or accessToken required" }, { status: 400 });
  }

  let googleInfo: GoogleUserInfo;
  try {
    if (body.idToken) {
      googleInfo = await verifyIdToken(body.idToken);
    } else if (body.userInfo && body.userInfo.email && body.userInfo.sub) {
      // Trust the userInfo from access_token flow (already verified on mobile)
      // Re-verify with Google to prevent spoofing
      googleInfo = await verifyAccessToken(body.accessToken!);
    } else {
      googleInfo = await verifyAccessToken(body.accessToken!);
    }
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 401 });
  }

  // Disposable email check
  const domainErr = validateEmailDomain(googleInfo.email);
  if (domainErr) return Response.json({ error: domainErr }, { status: 400 });

  await connectDB();

  let user = await User.findOne({
    $or: [{ googleId: googleInfo.sub }, { email: googleInfo.email }],
  });

  if (user) {
    if (!user.googleId) { user.googleId = googleInfo.sub; await user.save(); }
  } else {
    user = await User.create({
      name:         googleInfo.name ?? googleInfo.email.split("@")[0],
      email:        googleInfo.email,
      googleId:     googleInfo.sub,
      passwordHash: "",
      phone:        "",
      address:      "",
    });
  }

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
  });
}
