import mongoose, { Document, Model, Schema, Types } from "mongoose";

export interface ICategory extends Document {
  name: string;
  slug: string;
  icon: string;
  image: string | null;
  description: string;
  parentId: Types.ObjectId | null;
  active: boolean;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

const CategorySchema = new Schema<ICategory>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    icon: { type: String, default: "📦" },
    image: { type: String, default: null },
    description: { type: String, default: "", maxlength: 2000 },
    parentId: { type: Schema.Types.ObjectId, ref: "Category", default: null },
    active: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const Category: Model<ICategory> =
  (mongoose.models.Category as Model<ICategory>) ?? mongoose.model<ICategory>("Category", CategorySchema);
