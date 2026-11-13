import mongoose, { Document, Model, Schema } from "mongoose";

export interface IUser extends Document {
  name: string;
  email: string;
  phone: string;
  address: string;
  passwordHash: string;
  googleId: string;
  isAdmin: boolean;
  // password reset OTP
  resetOtp: string;
  resetOtpExpiry: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

const UserSchema = new Schema<IUser>(
  {
    name:          { type: String, required: true, trim: true, maxlength: 80 },
    email:         { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone:         { type: String, default: "", maxlength: 30 },
    address:       { type: String, default: "", maxlength: 300 },
    passwordHash:  { type: String, default: "" },      // empty for Google-only accounts
    googleId:      { type: String, default: "" },
    isAdmin:       { type: Boolean, default: false },
    resetOtp:      { type: String, default: "" },
    resetOtpExpiry:{ type: Date, default: null },
  },
  { timestamps: true }
);

export const User: Model<IUser> =
  (mongoose.models.User as Model<IUser>) ?? mongoose.model<IUser>("User", UserSchema);
