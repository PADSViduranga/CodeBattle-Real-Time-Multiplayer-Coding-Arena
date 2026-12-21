import nodemailer from "nodemailer";
import { config } from "../config";

const transporter = nodemailer.createTransport({
  host: config.smtp.host,
  port: Number(config.smtp.port),
  secure: Boolean(config.smtp.secure),
  auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
});

export async function sendEmailChangeEmail(to: string, username: string, token: string) {
  const link = `${config.clientUrl}/confirm-email?token=${token}`;
  await transporter.sendMail({
    from: config.smtp.from,
    to,
    subject: "Confirm your new email for Code Battle",
    text: `Hi ${username},\n\nClick this link to make ${to} your Code Battle email:\n${link}\n\nThe link works for 24 hours. If you didn't ask for this, ignore this email and nothing changes.`,
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;padding:24px;border:3px solid #1B2A1F;border-radius:18px;background:#F3FAEC">
        <h2 style="margin:0 0 12px">New email for Code Battle</h2>
        <p>Hi <b>${username}</b>, click the button to make <b>${to}</b> your Code Battle email.</p>
        <p style="margin:24px 0"><a href="${link}" style="background:#FFD23F;color:#1B2A1F;border:3px solid #1B2A1F;border-radius:14px;padding:12px 20px;font-weight:bold;text-decoration:none">Confirm new email</a></p>
        <p style="color:#4B5A4F;font-size:14px">The link works for 24 hours. If you didn't ask for this, ignore this email and nothing changes.</p>
      </div>`,
  });
}
