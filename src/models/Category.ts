import mongoose, { Document, Schema } from "mongoose";

export interface ICategory extends Document {
  name: string;
  icon: string;
  createdAt: Date;
  updatedAt: Date;
}

const CategorySchema = new Schema<ICategory>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    icon: { type: String, default: "📦" },
  },
  { timestamps: true }
);

export const Category = mongoose.models.Category ?? mongoose.model<ICategory>("Category", CategorySchema);
