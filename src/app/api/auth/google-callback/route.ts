export const dynamic = "force-dynamic";

/**
 * GET /api/auth/google-callback
 * Google redirects here after user approves.
 * We exchange the code for tokens, get user info, upsert user,
 * create a JWT, then deep-link back to the app: stx://auth?token=xxx
 */

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import { signToken } from "@/lib/auth";
import { validateEmailDomain } from "@/lib/emailValidation";

const CLIENT_ID     = process.env.GOOGLE_CLIENT_ID!;
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET!;
const REDIRECT_URI  = process.env.GOOGLE_REDIRECT_URI!;
const APP_SCHEME    = "stx"; // must match app.json scheme

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const code  = searchParams.get("code");
  const error = searchParams.get("error");

  // User denied or error
  if (error || !code) {
    const reason = encodeURIComponent(error ?? "access_denied");
    return Response.redirect(`${APP_SCHEME}://auth?error=${reason}`, 302);
  }

  try {
    // 1. Exchange code for tokens
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id:     CLIENT_ID,
        client_secret: CLIENT_SECRET,
        redirect_uri:  REDIRECT_URI,
        grant_type:    "authorization_code",
      }),
    });
    const tokenData = await tokenRes.json() as {
      access_token?: string; id_token?: string; error?: string;
    };
    if (!tokenRes.ok || tokenData.error) {
      throw new Error(tokenData.error ?? "Token exchange failed");
    }

    // 2. Get user info
    const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const userInfo = await userInfoRes.json() as {
      sub: string; email: string; name?: string; email_verified?: boolean;
    };
    if (!userInfo.email) throw new Error("No email from Google");

    // 3. Disposable email check
    const domainErr = validateEmailDomain(userInfo.email);
    if (domainErr) {
      return Response.redirect(
        `${APP_SCHEME}://auth?error=${encodeURIComponent(domainErr)}`,
        302
      );
    }

    // 4. Upsert user
    await connectDB();
    let user = await User.findOne({
      $or: [{ googleId: userInfo.sub }, { email: userInfo.email }],
    });
    if (user) {
      if (!user.googleId) { user.googleId = userInfo.sub; await user.save(); }
    } else {
      user = await User.create({
        name:         userInfo.name ?? userInfo.email.split("@")[0],
        email:        userInfo.email,
        googleId:     userInfo.sub,
        passwordHash: "",
        phone:        "",
        address:      "",
      });
    }

    // 5. Create JWT
    const jwt = await signToken({
      id:      user._id.toString(),
      email:   user.email,
      isAdmin: user.isAdmin,
    });

    // 6. Deep-link back to app with token
    // App handles stx://auth?token=xxx&name=xxx&email=xxx
    const params = new URLSearchParams({
      token: jwt,
      name:  user.name,
      email: user.email,
      id:    user._id.toString(),
      isAdmin: String(user.isAdmin),
    });
    return Response.redirect(`${APP_SCHEME}://auth?${params}`, 302);

  } catch (e) {
    const msg = encodeURIComponent((e as Error).message ?? "auth_failed");
    return Response.redirect(`${APP_SCHEME}://auth?error=${msg}`, 302);
  }
}
