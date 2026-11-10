export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { connectDB } from "@/lib/db";
import { Wishlist } from "@/models/Wishlist";
import { Product } from "@/models/Product";
import { getAuthUser, requireAuth } from "@/lib/auth";

export async function GET(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  await connectDB();
  const items = await Wishlist.find({ userId: auth!.id }).lean();
  const productIds = items.map((i) => i.productId);
  const products = await Product.find({ _id: { $in: productIds } }).lean();
  const productMap = Object.fromEntries(products.map((p) => [p._id.toString(), p]));
  const result = items.map((i) => ({
    id: i._id.toString(),
    productId: i.productId.toString(),
    product: productMap[i.productId.toString()] ?? null,
  }));
  return Response.json({ wishlist: result });
}

export async function POST(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  const { productId } = await req.json().catch(() => ({}));
  if (!productId) return Response.json({ error: "productId required" }, { status: 400 });
  await connectDB();
  const existing = await Wishlist.findOne({ userId: auth!.id, productId });
  if (existing) {
    await existing.deleteOne();
    return Response.json({ added: false, message: "Removed from wishlist" });
  }
  await Wishlist.create({ userId: auth!.id, productId });
  return Response.json({ added: true, message: "Added to wishlist" }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAuth(auth);
  if (err) return err;
  const { productId } = await req.json().catch(() => ({}));
  await connectDB();
  await Wishlist.deleteOne({ userId: auth!.id, productId });
  return Response.json({ ok: true });
}
