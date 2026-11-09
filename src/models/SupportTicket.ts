import mongoose, { Document, Model, Schema, Types } from "mongoose";

export interface ITicketMessage {
  from: "customer" | "admin";
  message: string;
  at: Date;
}

export interface ISupportTicket extends Document {
  userId: Types.ObjectId;
  subject: string;
  status: "open" | "in_progress" | "resolved" | "closed";
  messages: ITicketMessage[];
  orderId: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

const MessageSchema = new Schema<ITicketMessage>(
  { from: { type: String, enum: ["customer", "admin"] }, message: String, at: { type: Date, default: Date.now } },
  { _id: false }
);

const SupportTicketSchema = new Schema<ISupportTicket>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    subject: { type: String, required: true, maxlength: 200 },
    status: { type: String, enum: ["open", "in_progress", "resolved", "closed"], default: "open" },
    messages: [MessageSchema],
    orderId: { type: Schema.Types.ObjectId, ref: "Order", default: null },
  },
  { timestamps: true }
);

export const SupportTicket: Model<ISupportTicket> =
  (mongoose.models.SupportTicket as Model<ISupportTicket>) ??
  mongoose.model<ISupportTicket>("SupportTicket", SupportTicketSchema);
