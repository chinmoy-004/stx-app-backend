export const dynamic = "force-dynamic";

/**
 * GET /api/auth/google-oauth
 * Redirects the user to Google's OAuth consent screen.
 * The redirect_uri points back to our own HTTPS backend callback.
 * This solves the "custom URI scheme not allowed" error completely.
 */

import { NextRequest } from "next/server";

const CLIENT_ID     = process.env.GOOGLE_CLIENT_ID!;
const REDIRECT_URI  = process.env.GOOGLE_REDIRECT_URI!; // https://stx-app-backend-gamma.vercel.app/api/auth/google-callback

export function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const state = searchParams.get("state") ?? ""; // pass-through for CSRF

  const params = new URLSearchParams({
    client_id:     CLIENT_ID,
    redirect_uri:  REDIRECT_URI,
    response_type: "code",
    scope:         "openid email profile",
    access_type:   "online",
    state,
    prompt:        "select_account",
  });

  return Response.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params}`,
    302
  );
}
