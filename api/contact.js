import multer from 'multer';
import nodemailer from 'nodemailer';
import { applyCors, cleanHeader, clip, escapeHtml, isEmail, rateLimited } from './_lib/security.js';

// Vercel itself rejects request bodies over ~4.5 MB, so cap the file just below that.
const MAX_FILE_BYTES = 4 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1, fields: 20 },
});

export const config = {
  api: {
    bodyParser: false,
  },
};

// Photos, videos, PDFs, and the zip our own form makes from several photos.
const ALLOWED_FILE = /\.(jpe?g|png|webp|gif|heic|heif|avif|mp4|mov|pdf|zip)$/i;

const INQUIRY_TYPES = ['general', 'return', 'exchange'];

export default async function handler(req, res) {
  if (applyCors(req, res)) return;

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (rateLimited(req, res, 'contact', 8, 10 * 60 * 1000)) return;

  try {
    await new Promise((resolve, reject) => {
      upload.single('Attachment')(req, res, (err) => {
        if (err) return reject(err);
        resolve();
      });
    });
  } catch (err) {
    if (err && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Attachment is too large (max 4 MB).' });
    }
    console.error('Contact upload error:', err);
    return res.status(400).json({ error: 'File upload failed' });
  }

  const body = req.body || {};
  const name = clip(body.Name, 100);
  const email = clip(body.Email, 200);
  const message = clip(body.Message, 5000);
  const inquiryType = INQUIRY_TYPES.includes(body.InquiryType) ? body.InquiryType : 'general';
  const orderId = clip(body.OrderID, 20).replace(/\D/g, '');
  const file = req.file;

  // Hidden field people never see. Bots fill it: pretend it worked, send nothing.
  if (clip(body.website, 100)) {
    return res.status(200).json({ success: true, message: 'Message sent successfully.' });
  }

  if (file && !ALLOWED_FILE.test(file.originalname || '')) {
    return res.status(415).json({ error: 'Only photos, videos, PDF or ZIP files are allowed.' });
  }

  if (!name || !email || !message) {
    return res.status(400).json({ error: 'Missing required fields' });
  }
  if (!isEmail(email)) {
    return res.status(400).json({ error: 'Invalid email address' });
  }

  try {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: 'hazed.co.hr@gmail.com',
        pass: process.env.EMAIL_APP_PASSWORD
      }
    });

    const inquiryLabel = inquiryType.charAt(0).toUpperCase() + inquiryType.slice(1);
    const safeName = escapeHtml(name);
    const safeEmail = escapeHtml(email);
    const orderIdHtml = orderId ? `<p style="margin: 8px 0; font-size: 14px;"><strong style="color: #9a8878; text-transform: uppercase; letter-spacing: 0.1em; font-size: 11px;">Order ID:</strong> <br/>${escapeHtml(orderId)}</p>` : '';

    const mailOptions = {
      from: { name: cleanHeader(name) || 'Website Contact', address: 'hazed.co.hr@gmail.com' },
      to: 'hazed.co.hr@gmail.com',
      subject: cleanHeader(`New ${inquiryLabel} Inquiry from ${name}`, 150),
      html: `
        <div style="font-family: 'Montserrat', sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid rgba(192, 127, 69, 0.2); border-radius: 8px; background-color: #faf6f0; color: #1a1208;">
          <h2 style="font-family: 'Cormorant Garamond', serif; font-size: 28px; font-weight: 300; margin-top: 0; margin-bottom: 24px; color: #1a1208; border-bottom: 1px solid rgba(192, 127, 69, 0.2); padding-bottom: 12px;">
            New ${inquiryLabel} Inquiry
          </h2>
          <div style="margin-bottom: 24px;">
            <p style="margin: 8px 0; font-size: 14px;"><strong style="color: #9a8878; text-transform: uppercase; letter-spacing: 0.1em; font-size: 11px;">Inquiry Type:</strong> <br/>${inquiryLabel}</p>
            ${orderIdHtml}
            <p style="margin: 8px 0; font-size: 14px;"><strong style="color: #9a8878; text-transform: uppercase; letter-spacing: 0.1em; font-size: 11px;">Name:</strong> <br/>${safeName}</p>
            <p style="margin: 8px 0; font-size: 14px;"><strong style="color: #9a8878; text-transform: uppercase; letter-spacing: 0.1em; font-size: 11px;">Email:</strong> <br/><a href="mailto:${safeEmail}" style="color: #C07F45; text-decoration: none;">${safeEmail}</a></p>
          </div>
          <div style="background-color: #f2ebe0; border-left: 3px solid #C07F45; padding: 16px; border-radius: 4px;">
            <strong style="color: #9a8878; text-transform: uppercase; letter-spacing: 0.1em; font-size: 11px; display: block; margin-bottom: 8px;">Message:</strong>
            <p style="margin: 0; font-size: 14px; line-height: 1.6; white-space: pre-wrap;">${escapeHtml(message)}</p>
          </div>
        </div>
      `,
      replyTo: email
    };

    if (file) {
      mailOptions.attachments = [
        {
          filename: cleanHeader(file.originalname, 120) || 'attachment',
          content: file.buffer
        }
      ];
    }

    await transporter.sendMail(mailOptions);
    return res.status(200).json({ success: true, message: 'Message sent successfully.' });
  } catch (err) {
    console.error('Contact email error:', err);
    return res.status(500).json({ error: 'Failed to send message.' });
  }
}
