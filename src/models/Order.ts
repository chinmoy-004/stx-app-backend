import mongoose, { Document, Model, Schema, Types } from "mongoose";

export interface IOrderItem {
  productId: Types.ObjectId;
  name: string;
  variant: string;
  unitPrice: number;
  qty: number;
  image: string;
}

export interface IOrderHistory {
  status: string;
  at: Date;
}

export type OrderStatus =
  | "placed" | "confirmed" | "processing" | "shipped"
  | "out_for_delivery" | "delivered" | "cancelled"
  | "return_requested" | "returned";

export interface IOrder extends Document {
  userId: Types.ObjectId;
  items: IOrderItem[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  couponCode: string | null;
  paymentMethod: string;
  status: OrderStatus;
  shippingName: string;
  shippingPhone: string;
  shippingPhone2: string;
  shippingAddress: string;
  note: string;
  history: IOrderHistory[];
  createdAt: Date;
  updatedAt: Date;
}

const OrderItemSchema = new Schema<IOrderItem>(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    name: String,
    variant: { type: String, default: "" },
    unitPrice: Number,
    qty: Number,
    image: { type: String, default: "" },
  },
  { _id: false }
);

const OrderHistorySchema = new Schema<IOrderHistory>(
  { status: String, at: { type: Date, default: Date.now } },
  { _id: false }
);

const ORDER_STATUSES = [
  "placed","confirmed","processing","shipped",
  "out_for_delivery","delivered","cancelled","return_requested","returned",
];

const OrderSchema = new Schema<IOrder>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    items: [OrderItemSchema],
    subtotal: Number,
    discount: { type: Number, default: 0 },
    shippingFee: { type: Number, default: 0 },
    total: Number,
    couponCode: { type: String, default: null },
    paymentMethod: { type: String, default: "COD" },
    status: { type: String, enum: ORDER_STATUSES, default: "placed" },
    shippingName: String,
    shippingPhone: String,
    shippingPhone2: { type: String, default: "" },
    shippingAddress: String,
    note: { type: String, default: "" },
    history: [OrderHistorySchema],
  },
  { timestamps: true }
);

export const Order: Model<IOrder> =
  (mongoose.models.Order as Model<IOrder>) ?? mongoose.model<IOrder>("Order", OrderSchema);
