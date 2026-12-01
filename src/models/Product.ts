import mongoose, { Document, Model, Schema, Types } from "mongoose";

export interface IVariant {
  name: string;
  price: number;
  stock: number;
  sku: string;
}

export interface IVehicleCompatibility {
  vehicleType: string;
  brands: string[];
  models: string[];
  years: string[];
  notes: string;
}

export interface IProduct extends Document {
  name: string;
  slug: string;
  sku: string;
  brand: string;
  brandId: Types.ObjectId | null;
  description: string;
  categoryId: Types.ObjectId | null;
  thumbnail: string;
  price: number;
  salePrice: number | null;
  images: string[];
  youtubeUrl: string;
  hasVariants: boolean;
  variants: IVariant[];
  stock: number;
  trending: boolean;
  isHeroProduct: boolean;
  featured: boolean;
  active: boolean;
  salesCount: number;
  specifications: Map<string, string>;
  vehicleCompatibility: IVehicleCompatibility | null;
  averageRating: number;
  reviewCount: number;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

const VariantSchema = new Schema<IVariant>(
  { name: String, price: Number, stock: { type: Number, default: 0 }, sku: { type: String, default: "" } },
  { _id: false }
);

const VehicleCompatSchema = new Schema<IVehicleCompatibility>(
  {
    vehicleType: { type: String, default: "" },
    brands: [String],
    models: [String],
    years: [String],
    notes: { type: String, default: "" },
  },
  { _id: false }
);

const ProductSchema = new Schema<IProduct>(
  {
    name: { type: String, required: true, trim: true, maxlength: 200 },
    // sparse: legacy docs created before slugs existed (null) must not collide on the unique index
    slug: { type: String, index: true, unique: true, sparse: true, lowercase: true, trim: true },
    sku: { type: String, default: "", maxlength: 60 },
    brand: { type: String, default: "", maxlength: 80 },
    brandId: { type: Schema.Types.ObjectId, ref: "Brand", default: null },
    description: { type: String, default: "", maxlength: 10000 },
    categoryId: { type: Schema.Types.ObjectId, ref: "Category", default: null },
    // thumbnail = main product image (maps to website's `image` field)
    thumbnail: { type: String, default: "" },
    price: { type: Number, required: true, min: 0 },
    salePrice: { type: Number, default: null },
    images: [{ type: String }],
    youtubeUrl: { type: String, default: "" },
    hasVariants: { type: Boolean, default: false },
    variants: [VariantSchema],
    stock: { type: Number, default: 0, min: 0 },
    trending: { type: Boolean, default: false },
    isHeroProduct: { type: Boolean, default: false },
    featured: { type: Boolean, default: false },
    active: { type: Boolean, default: true },
    salesCount: { type: Number, default: 0 },
    specifications: { type: Map, of: String, default: {} },
    vehicleCompatibility: { type: VehicleCompatSchema, default: null },
    averageRating: { type: Number, default: 0 },
    reviewCount: { type: Number, default: 0 },
    tags: [{ type: String }],
  },
  { timestamps: true }
);

ProductSchema.index({ name: "text", brand: "text", description: "text", tags: "text" });
ProductSchema.index({ categoryId: 1 });
ProductSchema.index({ brandId: 1 });
ProductSchema.index({ trending: 1 });
ProductSchema.index({ featured: 1 });

// Auto-generate a slug when missing (legacy docs / new docs without explicit slug).
// Only runs when _id exists (it always does at save time for persisted docs).
ProductSchema.pre("save", function (next) {
  if (!this.slug && this._id) {
    const base =
      (this.name ?? "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/(^-|-$)/g, "") || "product";
    this.slug = `${base}-${this._id.toString().slice(-6)}`;
  }
  next();
});

export const Product: Model<IProduct> =
  (mongoose.models.Product as Model<IProduct>) ?? mongoose.model<IProduct>("Product", ProductSchema);
