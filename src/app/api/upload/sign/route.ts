export const dynamic = "force-dynamic";

import { NextRequest } from "next/server";
import { v2 as cloudinary } from "cloudinary";
import { getAuthUser, requireAdmin } from "@/lib/auth";

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export async function POST(req: NextRequest) {
  const auth = await getAuthUser(req);
  const err = requireAdmin(auth);
  if (err) return err;

  const timestamp = Math.round(Date.now() / 1000);
  const folder = "stx-products";
  const paramsToSign = { timestamp, folder };
  const signature = cloudinary.utils.api_sign_request(paramsToSign, process.env.CLOUDINARY_API_SECRET!);

  return Response.json({
    signature,
    timestamp,
    folder,
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
  });
}
