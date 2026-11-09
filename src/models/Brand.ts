import mongoose, { Document, Model, Schema } from "mongoose";

export interface IBrand extends Document {
  name: string;
  slug: string;
  logo: string | null;
  description: string;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const BrandSchema = new Schema<IBrand>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    logo: { type: String, default: null },
    description: { type: String, default: "", maxlength: 500 },
    active: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const Brand: Model<IBrand> =
  (mongoose.models.Brand as Model<IBrand>) ?? mongoose.model<IBrand>("Brand", BrandSchema);
