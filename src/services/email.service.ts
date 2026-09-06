import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host: process.env.SMTP_HOST || 'mail.mepegresados.com.ar',
  port: Number(process.env.SMTP_PORT) || 465,
  secure: true, // SSL
  auth: {
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
  },
  tls: { rejectUnauthorized: false }, // Ferozo usa cert de *.ferozo.com
});

const FROM = process.env.SMTP_FROM || 'MEP Design <noreply@mepegresados.com.ar>';

export function generateVerificationCode(): string {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

export async function sendVerificationEmail(to: string, code: string, name: string): Promise<void> {
  await transporter.sendMail({
    from: FROM,
    to,
    subject: `Tu codigo de verificacion: ${code}`,
    html: `
<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,sans-serif;">
  <div style="max-width:480px;margin:40px auto;background:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.08);">
    <div style="background:linear-gradient(135deg,#0891b2,#06b6d4);padding:32px;text-align:center;">
      <h1 style="color:#ffffff;margin:0;font-size:24px;letter-spacing:2px;">MEP DESIGN</h1>
    </div>
    <div style="padding:32px;">
      <p style="color:#374151;font-size:16px;margin:0 0 8px;">Hola <strong>${name}</strong>,</p>
      <p style="color:#6b7280;font-size:14px;margin:0 0 24px;">Usa el siguiente codigo para verificar tu cuenta:</p>
      <div style="background:#f0fdfa;border:2px solid #0891b2;border-radius:8px;padding:20px;text-align:center;margin:0 0 24px;">
        <span style="font-size:36px;font-weight:bold;letter-spacing:8px;color:#0891b2;">${code}</span>
      </div>
      <p style="color:#9ca3af;font-size:12px;margin:0;text-align:center;">Este codigo expira en 15 minutos.</p>
    </div>
    <div style="background:#f9fafb;padding:16px;text-align:center;border-top:1px solid #e5e7eb;">
      <p style="color:#9ca3af;font-size:12px;margin:0;">Si no creaste esta cuenta, ignora este email.</p>
    </div>
  </div>
</body>
</html>`,
  });
}
