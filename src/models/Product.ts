import mongoose, { Document, Model, Schema, Types } from "mongoose";

export interface IVariant {
  name: string;
  price: number;
}

export interface IProduct extends Document {
  name: string;
  brand: string;
  description: string;
  categoryId: Types.ObjectId | null;
  price: number;
  salePrice: number | null;
  images: string[];
  youtubeUrl: string;
  hasVariants: boolean;
  variants: IVariant[];
  stock: number;
  trending: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const VariantSchema = new Schema<IVariant>({ name: String, price: Number }, { _id: false });

const ProductSchema = new Schema<IProduct>(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    brand: { type: String, default: "", maxlength: 80 },
    description: { type: String, default: "", maxlength: 5000 },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", default: null },
    price: { type: Number, required: true, min: 0 },
    salePrice: { type: Number, default: null },
    images: [{ type: String }],
    youtubeUrl: { type: String, default: "" },
    hasVariants: { type: Boolean, default: false },
    variants: [VariantSchema],
    stock: { type: Number, default: 0, min: 0 },
    trending: { type: Boolean, default: false },
  },
  { timestamps: true }
);

ProductSchema.index({ name: "text", brand: "text", description: "text" });

export const Product: Model<IProduct> =
  (mongoose.models.Product as Model<IProduct>) ?? mongoose.model<IProduct>("Product", ProductSchema);
