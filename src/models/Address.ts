import mongoose, { Document, Model, Schema, Types } from "mongoose";

export interface IAddress extends Document {
  userId: Types.ObjectId;
  label: string;
  name: string;
  phone: string;
  address: string;
  city: string;
  postcode: string;
  isDefault: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const AddressSchema = new Schema<IAddress>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    label: { type: String, default: "Home", maxlength: 30 },
    name: { type: String, required: true, maxlength: 80 },
    phone: { type: String, required: true, maxlength: 20 },
    address: { type: String, required: true, maxlength: 300 },
    city: { type: String, required: true, maxlength: 60 },
    postcode: { type: String, default: "", maxlength: 10 },
    isDefault: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Address: Model<IAddress> =
  (mongoose.models.Address as Model<IAddress>) ?? mongoose.model<IAddress>("Address", AddressSchema);
