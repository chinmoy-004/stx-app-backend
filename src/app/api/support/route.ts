export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { SupportTicket } from "@/models/SupportTicket";
import { getAuthUser, requireAuth } from "@/lib/auth";

const createSchema = z.object({
  subject: z.string().min(5).max(200).trim(),
  message: z.string().min(10).max(2000).trim(),
  orderId: z.string().optional(),
});

export async function GET(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  await connectDB();
  const filter = auth!.isAdmin ? {} : { userId: auth!.id };
  const tickets = await SupportTicket.find(filter).sort({ updatedAt: -1 }).lean();
  return Response.json({ tickets });
}

export async function POST(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  const body = await req.json().catch(() => ({}));
  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  await connectDB();
  const ticket = await SupportTicket.create({
    userId: auth!.id,
    subject: parsed.data.subject,
    orderId: parsed.data.orderId ?? null,
    messages: [{ from: "customer", message: parsed.data.message, at: new Date() }],
  });
  return Response.json({ ticket }, { status: 201 });
}
