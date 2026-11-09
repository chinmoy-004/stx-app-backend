import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Banner } from "@/models/Banner";
import { getAuthUser, requireAdmin } from "@/lib/auth";

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  const body = await req.json().catch(() => ({}));
  await connectDB();
  const banner = await Banner.findByIdAndUpdate(params.id, { $set: body }, { new: true }).lean();
  if (!banner) return Response.json({ error: "Banner not found" }, { status: 404 });
  return Response.json({ banner });
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;
  await connectDB();
  await Banner.findByIdAndDelete(params.id);
  return Response.json({ ok: true });
}
