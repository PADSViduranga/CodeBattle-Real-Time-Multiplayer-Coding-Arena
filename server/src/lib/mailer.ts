import nodemailer from "nodemailer";
import { config } from "../config";

const transporter = nodemailer.createTransport({
  host: config.smtp.host,
  port: config.smtp.port,
  secure: config.smtp.secure,
  auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
});

export async function sendVerificationEmail(to: string, username: string, token: string) {
  const link = `${config.clientUrl}/verify-email?token=${token}`;

  const text = [
    `Hi ${username}!`,
    "",
    "Confirm your email to start battling on Code Battle:",
    link,
    "",
    "This link expires in 24 hours. If you didn't sign up, you can ignore this email.",
  ].join("\n");

  // Inline styles only: most email apps ignore <style> blocks
  const html = `
  <div style="background:#F3FAEC;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;color:#1B2A1F">
    <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:3px solid #1B2A1F;border-radius:24px;padding:32px">
      <h1 style="margin:0;font-size:28px">Welcome to Code Battle, ${username}!</h1>
      <p style="font-size:16px;line-height:1.6;color:#4B5A4F">
        One click and you're ready to battle. Confirm your email address below.
      </p>
      <p style="margin:28px 0">
        <a href="${link}" style="display:inline-block;background:#FFD23F;color:#1B2A1F;border:3px solid #1B2A1F;border-radius:14px;padding:14px 26px;font-size:18px;font-weight:bold;text-decoration:none">
          Confirm my email
        </a>
      </p>
      <p style="font-size:13px;color:#4B5A4F;line-height:1.6">
        Button not working? Paste this link into your browser:<br>
        <span style="word-break:break-all">${link}</span>
      </p>
      <p style="font-size:13px;color:#4B5A4F">This link expires in 24 hours. Didn't sign up? Just ignore this email.</p>
    </div>
  </div>`;

  await transporter.sendMail({
    from: config.smtp.from,
    to,
    subject: "Confirm your Code Battle account",
    text,
    html,
  });
}

export async function sendPasswordResetEmail(to: string, username: string, token: string) {
  const link = `${config.clientUrl}/reset-password?token=${token}`;

  const text = [
    `Hi ${username},`,
    "",
    "Someone (hopefully you) asked to reset your Code Battle password.",
    "Choose a new password here:",
    link,
    "",
    "This link expires in 1 hour. If you didn't ask for this, you can ignore this email — your password stays the same.",
  ].join("\n");

  const html = `
  <div style="background:#F3FAEC;padding:32px 16px;font-family:Arial,Helvetica,sans-serif;color:#1B2A1F">
    <div style="max-width:520px;margin:0 auto;background:#FFFFFF;border:3px solid #1B2A1F;border-radius:24px;padding:32px">
      <h1 style="margin:0;font-size:28px">Forgot your password, ${username}?</h1>
      <p style="font-size:16px;line-height:1.6;color:#4B5A4F">
        No worries, it happens to the best coders. Click below to choose a new one.
      </p>
      <p style="margin:28px 0">
        <a href="${link}" style="display:inline-block;background:#FFD23F;color:#1B2A1F;border:3px solid #1B2A1F;border-radius:14px;padding:14px 26px;font-size:18px;font-weight:bold;text-decoration:none">
          Reset my password
        </a>
      </p>
      <p style="font-size:13px;color:#4B5A4F;line-height:1.6">
        Button not working? Paste this link into your browser:<br>
        <span style="word-break:break-all">${link}</span>
      </p>
      <p style="font-size:13px;color:#4B5A4F">
        This link expires in 1 hour. Didn't ask for this? Ignore this email and your password stays the same.
      </p>
    </div>
  </div>`;

  await transporter.sendMail({
    from: config.smtp.from,
    to,
    subject: "Reset your Code Battle password",
    text,
    html,
  });
}
