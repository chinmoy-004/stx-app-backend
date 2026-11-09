import mongoose, { Document, Model, Schema } from "mongoose";

export interface IBanner extends Document {
  title: string;
  subtitle: string;
  image: string;
  linkType: "product" | "category" | "url";
  linkValue: string;
  active: boolean;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

const BannerSchema = new Schema<IBanner>(
  {
    title: { type: String, default: "", maxlength: 100 },
    subtitle: { type: String, default: "", maxlength: 200 },
    image: { type: String, required: true },
    linkType: { type: String, enum: ["product", "category", "url"], default: "url" },
    linkValue: { type: String, default: "" },
    active: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const Banner: Model<IBanner> =
  (mongoose.models.Banner as Model<IBanner>) ?? mongoose.model<IBanner>("Banner", BannerSchema);
