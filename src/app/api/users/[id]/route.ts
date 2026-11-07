import { NextRequest } from "next/server";
import { z } from "zod";
import { connectDB } from "@/lib/db";
import { User } from "@/models/User";
import { getAuthUser, requireAuth } from "@/lib/auth";

const schema = z.object({
  name: z.string().min(2).max(80).trim().optional(),
  phone: z.string().max(30).optional(),
  address: z.string().max(300).optional(),
});

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  // IDOR: only own profile (or admin)
  if (params.id !== auth!.id && !auth!.isAdmin) {
    return Response.json({ error: "Forbidden" }, { status: 403 });
  }
  const body = await req.json().catch(() => ({}));
  const parsed = schema.safeParse(body);
  if (!parsed.success) return Response.json({ error: parsed.error.errors[0]?.message }, { status: 400 });
  await connectDB();
  const user = await User.findByIdAndUpdate(params.id, { $set: parsed.data }, { new: true }).lean().catch(() => null);
  if (!user) return Response.json({ error: "User not found" }, { status: 404 });
  return Response.json({
    user: { id: user._id.toString(), name: user.name, email: user.email, phone: user.phone, address: user.address, isAdmin: user.isAdmin },
  });
}
