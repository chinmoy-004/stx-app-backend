import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Address } from "@/models/Address";
import { getAuthUser, requireAuth } from "@/lib/auth";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  const body = await req.json().catch(() => ({}));
  await connectDB();
  const addr = await Address.findOne({ _id: params.id, userId: auth!.id });
  if (!addr) return Response.json({ error: "Address not found" }, { status: 404 });
  if (body.isDefault) {
    await Address.updateMany({ userId: auth!.id }, { $set: { isDefault: false } });
  }
  Object.assign(addr, body);
  await addr.save();
  return Response.json({ address: addr });
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  await connectDB();
  await Address.deleteOne({ _id: params.id, userId: auth!.id });
  return Response.json({ ok: true });
}
