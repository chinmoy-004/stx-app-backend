import mongoose, { Document, Model, Schema } from "mongoose";

export interface IStore extends Document {
  name: string;
  phone: string;
  address: string;
  hours: string;
  website: string;
  mapUrl: string;
  active: boolean;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

const StoreSchema = new Schema<IStore>(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    address: { type: String, default: "", maxlength: 300 },
    hours: { type: String, default: "", maxlength: 100 },
    website: { type: String, default: "", maxlength: 200 },
    mapUrl: { type: String, default: "", maxlength: 500 },
    active: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

export const Store: Model<IStore> =
  (mongoose.models.Store as Model<IStore>) ?? mongoose.model<IStore>("Store", StoreSchema);
