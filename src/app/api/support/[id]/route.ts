import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { SupportTicket } from "@/models/SupportTicket";
import { getAuthUser, requireAuth } from "@/lib/auth";

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  await connectDB();
  const ticket = await SupportTicket.findById(params.id).lean();
  if (!ticket) return Response.json({ error: "Ticket not found" }, { status: 404 });
  return Response.json({ ticket });
}

// Reply to ticket
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  const { message } = await req.json().catch(() => ({}));
  if (!message) return Response.json({ error: "Message required" }, { status: 400 });
  await connectDB();
  const ticket = await SupportTicket.findById(params.id);
  if (!ticket) return Response.json({ error: "Ticket not found" }, { status: 404 });
  ticket.messages.push({ from: auth!.isAdmin ? "admin" : "customer", message, at: new Date() });
  if (auth!.isAdmin) ticket.status = "in_progress";
  await ticket.save();
  return Response.json({ ticket });
}
