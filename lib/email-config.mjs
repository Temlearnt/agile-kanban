/**
 * Pure email transport configuration resolver (SMTP / Resend).
 * Supports free Google Gmail SMTP via App Password as well as generic SMTP or Resend.
 */

export function normalizeSmtpPassword(rawPass, host) {
  const trimmed = String(rawPass || '').trim();
  if (!trimmed) return '';
  if (
    String(host || '').toLowerCase() === 'smtp.gmail.com' &&
    /^[a-z]{4}(?:\s+[a-z]{4}){3}$/i.test(trimmed)
  ) {
    return trimmed.replace(/\s+/g, '');
  }
  return trimmed;
}

export function resolveEmailTransportConfig(env = process.env) {
  const smtpUser = String(env.SMTP_USER || '').trim();
  const rawSmtpHost = String(env.SMTP_HOST || '').trim();
  const isGmailUser = /@(?:gmail|googlemail)\.com$/i.test(smtpUser);
  const smtpHost = rawSmtpHost || (isGmailUser ? 'smtp.gmail.com' : '');
  const smtpPass = normalizeSmtpPassword(env.SMTP_PASS, smtpHost);
  const configuredFrom = String(env.FLOWBOARD_EMAIL_FROM || '').trim();

  if (smtpHost && smtpUser && smtpPass) {
    const parsedPort = Number.parseInt(String(env.SMTP_PORT || '').trim(), 10);
    const port = Number.isFinite(parsedPort) && parsedPort > 0 && parsedPort <= 65535 ? parsedPort : 465;
    const secureFlag = String(env.SMTP_SECURE || '').trim().toLowerCase();
    const secure = secureFlag ? secureFlag === 'true' : port === 465;
    const from = configuredFrom || `FlowBoard <${smtpUser}>`;

    return {
      provider: 'smtp',
      from,
      smtp: {
        host: smtpHost,
        port,
        secure,
        user: smtpUser,
        pass: smtpPass,
      },
    };
  }

  const resendApiKey = String(env.RESEND_API_KEY || '').trim();
  if (resendApiKey && configuredFrom) {
    return {
      provider: 'resend',
      from: configuredFrom,
      resend: {
        apiKey: resendApiKey,
      },
    };
  }

  return null;
}

export function isEmailTransportConfigured(env = process.env) {
  return resolveEmailTransportConfig(env) !== null;
}
