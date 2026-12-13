import nodemailer from 'nodemailer';
import {
  isEmailTransportConfigured,
  resolveEmailTransportConfig,
} from './email-config.mjs';

export interface SendTransactionalEmailInput {
  to: string | string[];
  subject: string;
  html: string;
  timeoutMs?: number;
}

export function isEmailConfigured(): boolean {
  return isEmailTransportConfigured(process.env);
}

export function getEmailProviderName(): 'smtp' | 'resend' | null {
  const cfg = resolveEmailTransportConfig(process.env);
  return cfg ? (cfg.provider as 'smtp' | 'resend') : null;
}

export async function sendTransactionalEmail(input: SendTransactionalEmailInput): Promise<void> {
  const cfg = resolveEmailTransportConfig(process.env);
  if (!cfg) {
    throw new Error(
      'Email belum dapat dikirim. Atur SMTP_HOST/SMTP_USER/SMTP_PASS (mis. Gmail App Password) atau RESEND_API_KEY + FLOWBOARD_EMAIL_FROM terlebih dahulu.'
    );
  }

  const recipients = (Array.isArray(input.to) ? input.to : [input.to])
    .map((v) => v.trim())
    .filter(Boolean);
  if (recipients.length === 0) {
    throw new Error('Alamat email penerima kosong.');
  }

  const timeoutMs = input.timeoutMs ?? 15_000;

  if (cfg.provider === 'smtp' && 'smtp' in cfg && cfg.smtp) {
    const transporter = nodemailer.createTransport({
      host: cfg.smtp.host,
      port: cfg.smtp.port,
      secure: cfg.smtp.secure,
      auth: {
        user: cfg.smtp.user,
        pass: cfg.smtp.pass,
      },
      connectionTimeout: timeoutMs,
      greetingTimeout: timeoutMs,
      socketTimeout: timeoutMs,
    });

    await transporter.sendMail({
      from: cfg.from,
      to: recipients.join(', '),
      subject: input.subject,
      html: input.html,
    });
    return;
  }

  if (cfg.provider === 'resend' && 'resend' in cfg && cfg.resend) {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        Authorization: `Bearer ${cfg.resend.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: cfg.from,
        to: recipients,
        subject: input.subject,
        html: input.html,
      }),
    });

    if (!response.ok) {
      const details = await response.json().catch(() => ({}));
      throw new Error(
        `Provider email menolak pengiriman (${response.status}): ${
          typeof details.message === 'string' ? details.message : 'periksa konfigurasi email.'
        }`
      );
    }
  }
}
