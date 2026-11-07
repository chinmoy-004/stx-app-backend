import mongoose, { Document, Model, Schema } from "mongoose";

export interface ICoupon extends Document {
  code: string;
  type: "percent" | "fixed" | "bogo";
  value: number;
  minOrder: number;
  maxDiscount: number | null;
  expiresAt: Date | null;
  active: boolean;
  description: string;
  createdAt: Date;
  updatedAt: Date;
}

const CouponSchema = new Schema<ICoupon>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true, maxlength: 30 },
    type: { type: String, enum: ["percent", "fixed", "bogo"], required: true },
    value: { type: Number, required: true, min: 0 },
    minOrder: { type: Number, default: 0 },
    maxDiscount: { type: Number, default: null },
    expiresAt: { type: Date, default: null },
    active: { type: Boolean, default: true },
    description: { type: String, default: "", maxlength: 200 },
  },
  { timestamps: true }
);

export const Coupon: Model<ICoupon> =
  (mongoose.models.Coupon as Model<ICoupon>) ?? mongoose.model<ICoupon>("Coupon", CouponSchema);
