import { SignJWT, jwtVerify } from "jose";
import { NextRequest } from "next/server";

const secret = new TextEncoder().encode(process.env.JWT_SECRET!);

export interface JWTPayload {
  id: string;
  email: string;
  isAdmin: boolean;
}

export async function signToken(payload: JWTPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(secret);
}

export async function verifyToken(token: string): Promise<JWTPayload> {
  const { payload } = await jwtVerify(token, secret);
  return payload as unknown as JWTPayload;
}

export async function getAuthUser(req: NextRequest): Promise<JWTPayload | null> {
  const header = req.headers.get("authorization");
  if (!header?.startsWith("Bearer ")) return null;
  const token = header.slice(7);
  try {
    return await verifyToken(token);
  } catch {
    return null;
  }
}

export function requireAuth(user: JWTPayload | null): Response | null {
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  return null;
}

export function requireAdmin(user: JWTPayload | null): Response | null {
  if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
  if (!user.isAdmin) return Response.json({ error: "Forbidden" }, { status: 403 });
  return null;
}
