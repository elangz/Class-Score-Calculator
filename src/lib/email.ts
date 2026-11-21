/**
 * Sends password reset emails.
 *
 * MAIL_TRANSPORT picks how:
 * - "sendmail": hand the message to the machine's local sendmail. On CSC's
 *   general-use machines this relays to the CSC mail server with no stored
 *   password.
 * - "smtp": connect to an SMTP server using SMTP_HOST, SMTP_PORT, SMTP_USER,
 *   SMTP_PASS and optionally SMTP_SECURE ("true" for port 465).
 * - unset: in development the link is printed to the server console. In
 *   production this is an error, so reset links are never silently dropped.
 *
 * MAIL_FROM sets the sender address.
 */
import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import type { Mailer } from "@/lib/auth/types";

let transporter: Transporter | null = null;

function getTransporter(): Transporter {
  if (transporter) return transporter;

  if (process.env.MAIL_TRANSPORT === "sendmail") {
    transporter = nodemailer.createTransport({
      sendmail: true,
      newline: "unix",
      path: process.env.SENDMAIL_PATH ?? "/usr/sbin/sendmail",
    });
    return transporter;
  }

  if (!process.env.SMTP_HOST) {
    throw new Error("MAIL_TRANSPORT is \"smtp\" but SMTP_HOST is not set.");
  }
  const port = Number(process.env.SMTP_PORT ?? 587);
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure: process.env.SMTP_SECURE === "true" || port === 465,
    // Port 587 upgrades to TLS with STARTTLS; refuse to send without it.
    requireTLS: port !== 465,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  });
  return transporter;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export const mailer: Mailer = {
  async sendPasswordReset(to, resetUrl) {
    const transport = process.env.MAIL_TRANSPORT;
    if (transport !== "sendmail" && transport !== "smtp") {
      if (process.env.NODE_ENV === "production") {
        throw new Error(
          'Set MAIL_TRANSPORT to "sendmail" or "smtp" so password reset emails can be sent.'
        );
      }
      console.info(`[dev] Password reset link for ${to}: ${resetUrl}`);
      return;
    }

    const from = process.env.MAIL_FROM ?? process.env.SMTP_USER;
    if (!from) throw new Error("Set MAIL_FROM to send email.");

    await getTransporter().sendMail({
      from,
      to,
      subject: "Reset your Class Score Calculator password",
      text: [
        "Someone asked to reset the password for this email address.",
        "",
        "To choose a new password, open this link within 1 hour:",
        resetUrl,
        "",
        "If you didn't ask for this, ignore this email. Your password won't change.",
      ].join("\n"),
      html: `<p>Someone asked to reset the password for this email address.</p>
<p><a href="${escapeHtml(resetUrl)}">Choose a new password</a>. The link works for 1 hour.</p>
<p>If you didn't ask for this, ignore this email. Your password won't change.</p>`,
    });
  },
};
