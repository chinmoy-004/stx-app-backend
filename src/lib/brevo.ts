/**
 * Brevo (Sendinblue) REST API email sender.
 * Uses fetch — no SMTP, no nodemailer, works on Vercel serverless.
 */

const BREVO_API_KEY = process.env.BREVO_API_KEY!;
const FROM_EMAIL    = process.env.BREVO_FROM_EMAIL ?? "stb4500@gmail.com";
const FROM_NAME     = process.env.BREVO_FROM_NAME  ?? "STX Store";

interface EmailRecipient { email: string; name?: string }

interface SendEmailParams {
  to: EmailRecipient[];
  subject: string;
  htmlContent: string;
  textContent?: string;
}

export async function sendEmail(params: SendEmailParams): Promise<void> {
  const res = await fetch("https://api.brevo.com/v3/smtp/email", {
    method: "POST",
    headers: {
      "accept":       "application/json",
      "content-type": "application/json",
      "api-key":      BREVO_API_KEY,
    },
    body: JSON.stringify({
      sender:      { name: FROM_NAME, email: FROM_EMAIL },
      to:          params.to,
      subject:     params.subject,
      htmlContent: params.htmlContent,
      textContent: params.textContent,
    }),
  });

  if (!res.ok) {
    const err = await res.text().catch(() => res.statusText);
    console.error("[Brevo] send failed:", err);
    throw new Error(`Email send failed: ${res.status}`);
  }
}

/* ── OTP Email ─────────────────────────────────────────────────────────── */
export async function sendOtpEmail(to: string, name: string, otp: string): Promise<void> {
  await sendEmail({
    to: [{ email: to, name }],
    subject: "STX Password Reset OTP",
    htmlContent: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;background:#111;color:#f4f4f4;border-radius:12px;padding:32px;">
        <h2 style="color:#FFC400;margin:0 0 8px;">STX Password Reset</h2>
        <p style="margin:0 0 24px;color:#aaa;">Hi ${name}, here is your one-time password reset code:</p>
        <div style="background:#222;border-radius:10px;padding:20px;text-align:center;letter-spacing:10px;font-size:36px;font-weight:900;color:#FFC400;">${otp}</div>
        <p style="margin:24px 0 0;color:#aaa;font-size:13px;">This code expires in <strong style="color:#f4f4f4;">15 minutes</strong>. If you did not request this, ignore this email.</p>
      </div>`,
    textContent: `STX Password Reset OTP: ${otp}\nExpires in 15 minutes.`,
  });
}

/* ── Order Confirmation Email ───────────────────────────────────────────── */
export async function sendOrderConfirmationEmail(params: {
  to: string;
  name: string;
  orderId: string;
  items: { name: string; variant?: string; qty: number; unitPrice: number }[];
  subtotal: number;
  discount: number;
  shippingFee: number;
  total: number;
  shippingAddress: string;
  paymentMethod: string;
}): Promise<void> {
  const money = (n: number) => `৳${Math.round(n).toLocaleString("en-BD")}`;

  const itemRows = params.items.map((i) => `
    <tr>
      <td style="padding:8px;border-bottom:1px solid #333;">${i.qty}× ${i.name}${i.variant ? ` <span style="color:#aaa">(${i.variant})</span>` : ""}</td>
      <td style="padding:8px;border-bottom:1px solid #333;text-align:right;font-weight:600;">${money(i.unitPrice * i.qty)}</td>
    </tr>`).join("");

  await sendEmail({
    to: [{ email: params.to, name: params.name }],
    subject: `STX Order Confirmed — #${params.orderId.slice(-8).toUpperCase()}`,
    htmlContent: `
      <div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;background:#111;color:#f4f4f4;border-radius:12px;padding:32px;">
        <h2 style="color:#FFC400;margin:0 0 4px;">Order Confirmed ✅</h2>
        <p style="margin:0 0 24px;color:#aaa;">Hi ${params.name}, thank you for your order!</p>
        <p style="color:#777;font-size:12px;margin:0 0 16px;">Order ID: <strong style="color:#f4f4f4;">#${params.orderId.slice(-8).toUpperCase()}</strong></p>
        <table style="width:100%;border-collapse:collapse;">
          <thead><tr style="background:#222;">
            <th style="padding:10px;text-align:left;color:#aaa;font-size:12px;">ITEM</th>
            <th style="padding:10px;text-align:right;color:#aaa;font-size:12px;">PRICE</th>
          </tr></thead>
          <tbody>${itemRows}</tbody>
        </table>
        <div style="margin-top:16px;border-top:1px solid #333;padding-top:16px;">
          ${params.discount > 0 ? `<div style="display:flex;justify-content:space-between;margin-bottom:6px;"><span style="color:#aaa;">Discount</span><span style="color:#4caf50;">−${money(params.discount)}</span></div>` : ""}
          ${params.shippingFee > 0 ? `<div style="display:flex;justify-content:space-between;margin-bottom:6px;"><span style="color:#aaa;">Shipping</span><span>${money(params.shippingFee)}</span></div>` : ""}
          <div style="display:flex;justify-content:space-between;margin-top:8px;font-size:18px;font-weight:900;">
            <span>Total</span><span style="color:#FFC400;">${money(params.total)}</span>
          </div>
        </div>
        <div style="margin-top:20px;background:#222;border-radius:10px;padding:14px;">
          <p style="margin:0 0 4px;color:#aaa;font-size:12px;">DELIVERY ADDRESS</p>
          <p style="margin:0;font-size:14px;">${params.shippingAddress}</p>
        </div>
        <div style="margin-top:12px;background:#222;border-radius:10px;padding:14px;">
          <p style="margin:0 0 4px;color:#aaa;font-size:12px;">PAYMENT</p>
          <p style="margin:0;font-size:14px;">${params.paymentMethod === "COD" ? "Cash on Delivery" : params.paymentMethod}</p>
        </div>
        <p style="margin-top:24px;color:#555;font-size:12px;text-align:center;">STX — Drive Different. Ride Different.</p>
      </div>`,
    textContent: `Order confirmed! #${params.orderId.slice(-8).toUpperCase()}\nTotal: ${money(params.total)}\nAddress: ${params.shippingAddress}`,
  });
}
