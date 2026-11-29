import nodemailer from 'nodemailer';
import { claimJob, cleanHeader, clip, escapeHtml, isEmail, rateLimited, releaseJob, verifyRecentOrder } from './_lib/security.js';
import { savedOrderTotal } from './_lib/pricing.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (rateLimited(req, res, 'purchase-email', 40, 10 * 60 * 1000)) return;

  const body = req.body || {};
  const orderId = body.Order_ID;
  const customerName = clip(body.Customer_Name, 100);
  const customerEmail = clip(body.Customer_Email, 200);
  const phone = clip(body.Phone, 30);
  const governorate = clip(body.Governorate, 60);
  const address = clip(body.Address, 500);
  const products = clip(body.Products, 1000);
  const sizes = clip(body.Sizes, 300);
  const colors = clip(body.Colors, 300);
  let total = clip(body.Total, 40);
  const paymentMethod = clip(body.Payment_Method, 30);

  if (!customerName || !products) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  // Only email about orders that really exist (stops inbox spam / fake orders).
  const check = await verifyRecentOrder(orderId, phone);
  if (!check.ok) {
    return res.status(check.status).json({ error: check.error });
  }

  // Show the real total; if it can't be worked out the email still goes out.
  try {
    const saved = await savedOrderTotal(orderId, body.Coupon);
    if (saved !== null) {
      total = parseFloat(total) === saved ? `${saved} EGP` : `${saved} EGP (website showed: ${total || '-'})`;
    }
  } catch (err) {
    console.error(`Could not price order ${Number(orderId)} for the email:`, err);
    total = `${total} (not verified)`;
  }

  // One email per order, even if the request is repeated.
  const job = Number(orderId) > 0 ? `email:${Number(orderId)}` : null;
  if (job && !claimJob(job)) {
    return res.status(200).json({ success: true, duplicate: true });
  }

  try {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: 'hazed.co.hr@gmail.com',
        pass: process.env.EMAIL_APP_PASSWORD
      }
    });

    const e = escapeHtml;
    const label = 'color: #9a8878; text-transform: uppercase; letter-spacing: 0.1em; font-size: 11px;';

    const mailOptions = {
      from: { name: cleanHeader(customerName) || 'Website Order', address: 'hazed.co.hr@gmail.com' },
      to: 'hazed.co.hr@gmail.com',
      subject: cleanHeader(`${paymentMethod === 'InstaPay' ? '[CHECK INSTAPAY] ' : ''}New Purchase Order #${orderId || 'New'} from ${customerName}`, 150),
      html: `
        <div style="font-family: 'Montserrat', sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid rgba(192, 127, 69, 0.2); border-radius: 8px; background-color: #faf6f0; color: #1a1208;">
          <h2 style="font-family: 'Cormorant Garamond', serif; font-size: 28px; font-weight: 300; margin-top: 0; margin-bottom: 24px; color: #1a1208; border-bottom: 1px solid rgba(192, 127, 69, 0.2); padding-bottom: 12px;">
            New Purchase Order #${e(orderId || '')}
          </h2>
          ${paymentMethod === 'InstaPay' ? `<div style="background-color: #fdecea; border-left: 4px solid #c0392b; padding: 14px 16px; border-radius: 4px; margin-bottom: 20px; font-size: 14px; line-height: 1.6;"><strong>InstaPay: no shipment was created.</strong><br/>Check that ${e(total)} arrived, then create the shipment in Flottex yourself (nothing to collect).</div>` : ''}
          <div style="background-color: #f2ebe0; padding: 16px; border-radius: 4px; margin-bottom: 20px;">
            <p style="margin: 4px 0; font-size: 14px;"><strong style="${label}">Customer Name:</strong> ${e(customerName)}</p>
            <p style="margin: 4px 0; font-size: 14px;"><strong style="${label}">Email:</strong> ${e(customerEmail || '-')}</p>
            <p style="margin: 4px 0; font-size: 14px;"><strong style="${label}">Phone:</strong> ${e(phone)}</p>
            <p style="margin: 4px 0; font-size: 14px;"><strong style="${label}">Governorate:</strong> ${e(governorate)}</p>
            <p style="margin: 4px 0; font-size: 14px;"><strong style="${label}">Address:</strong> ${e(address)}</p>
          </div>
          <h3 style="font-family: 'Cormorant Garamond', serif; font-size: 20px; font-weight: 300; color: #C07F45; margin-bottom: 12px;">Order Details</h3>
          <div style="border-left: 3px solid #C07F45; padding-left: 12px; margin-bottom: 24px;">
            <p style="margin: 4px 0; font-size: 14px;"><strong style="${label}">Products:</strong> ${e(products)}</p>
            <p style="margin: 4px 0; font-size: 14px;"><strong style="${label}">Sizes:</strong> ${e(sizes)}</p>
            <p style="margin: 4px 0; font-size: 14px;"><strong style="${label}">Colors:</strong> ${e(colors)}</p>
          </div>
          <div style="border-top: 1px solid rgba(192, 127, 69, 0.2); padding-top: 16px; display: flex; justify-content: space-between; align-items: center;">
            <div>
              <strong style="${label} display: block;">Payment Method:</strong>
              <span style="font-size: 14px; font-weight: 600;">${e(paymentMethod)}</span>
            </div>
            <div style="text-align: right;">
              <strong style="color: #C07F45; text-transform: uppercase; letter-spacing: 0.1em; font-size: 11px; display: block;">Total Amount:</strong>
              <span style="font-family: 'Times New Roman', Times, serif; font-size: 24px; color: #1a1208; font-weight: bold;">${e(total)}</span>
            </div>
          </div>
        </div>
      `,
    };

    if (isEmail(customerEmail)) {
      mailOptions.replyTo = customerEmail;
    }

    await transporter.sendMail(mailOptions);
    return res.status(200).json({ success: true, message: 'Purchase email sent successfully.' });
  } catch (err) {
    if (job) releaseJob(job);
    console.error('Purchase email error:', err);
    return res.status(500).json({ error: 'Failed to send purchase email.' });
  }
}
