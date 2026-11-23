import { sql } from './db';
import { resolveAndValidatePublicUrl } from './ssrf-guard.mjs';

function missingSchema(error: unknown) {
  const code = String((error as { code?: string })?.code || '');
  return code === '42P01' || code === '42703';
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
}

function formatEventSummary(kind: string, payload: Record<string, unknown>) {
  const key = typeof payload.itemKey === 'string' ? payload.itemKey : '';
  const title = typeof payload.title === 'string' ? payload.title : '';
  const author = typeof payload.author === 'string' ? payload.author : typeof payload.reporter === 'string' ? payload.reporter : '';
  const prefix = key ? `[${key}] ` : '';

  switch (kind) {
    case 'item.mention':
      return {
        heading: `${author || 'Anggota tim'} menyebut Anda`,
        body: `${prefix}${typeof payload.snippet === 'string' ? payload.snippet : title}`,
      };
    case 'bug.created':
      return {
        heading: `Bug Baru (${String(payload.severity || 'medium').toUpperCase()})`,
        body: `${prefix}${title || 'Laporan bug baru tercatat oleh QA/tim.'}`,
      };
    case 'item.status_changed':
      return {
        heading: 'Status Kartu Diperbarui',
        body: `${prefix}${title} pindah dari "${String(payload.from || '-')}" ke "${String(payload.to || '-')}"`,
      };
    case 'automation.triggered':
      return {
        heading: `Otomasi Terpicu (${String(payload.trigger || 'event')})`,
        body: `${prefix}${String(payload.context || 'Aturan otomasi workflow dieksekusi.')}`,
      };
    case 'signoff.recorded':
      return {
        heading: 'Keputusan Stakeholder Sign-Off',
        body: `${String(payload.targetLabel || 'Milestone')}: ${String(payload.decision || '')}`,
      };
    case 'sla.overdue':
      return {
        heading: 'Peringatan SLA & Tenggat Terlewati',
        body: String(payload.summary || 'Terdapat item proyek yang melewati tanggal tenggat.'),
      };
    default:
      return {
        heading: `Aktivitas FlowBoard (${kind})`,
        body: `${prefix}${title || 'Pembaruan baru di workspace proyek.'}`,
      };
  }
}

export async function dispatchOutboundNotification(input: {
  projectKey: string;
  kind: string;
  payload?: Record<string, unknown>;
  recipientEmails?: string[];
}): Promise<{ webhooksSent: number; emailsSent: number }> {
  if (!sql) return { webhooksSent: 0, emailsSent: 0 };
  const payload = input.payload || {};
  const { heading, body } = formatEventSummary(input.kind, payload);
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || process.env.FLOWBOARD_SITE_URL || '').replace(/\/+$/, '');
  const boardUrl = appUrl ? `${appUrl}/board?project=${encodeURIComponent(input.projectKey)}` : '';

  let channels: Array<Record<string, unknown>> = [];
  try {
    channels = await sql`
      SELECT id, channel_type, name, target, events
      FROM flowboard_notification_channels
      WHERE project_key = ${input.projectKey}
        AND enabled = true
    `;
  } catch (error) {
    if (missingSchema(error)) return { webhooksSent: 0, emailsSent: 0 };
    return { webhooksSent: 0, emailsSent: 0 };
  }

  let webhooksSent = 0;
  let emailsSent = 0;
  const emailTargets = new Set<string>(
    (input.recipientEmails || []).map((e) => e.trim().toLowerCase()).filter((e) => e.includes('@'))
  );

  for (const ch of channels) {
    const events = Array.isArray(ch.events) ? ch.events.map(String) : [];
    if (events.length > 0 && !events.includes(input.kind) && !events.includes('*')) continue;
    const type = String(ch.channel_type || '');
    const target = String(ch.target || '').trim();
    if (!target) continue;

    if (type === 'email') {
      if (target.includes('@')) emailTargets.add(target.toLowerCase());
      continue;
    }

    if (type === 'telegram') {
      const parts = target.split(':');
      // Format: <bot_id>:<bot_secret>:<chat_id>[:<message_thread_id>]
      if (parts.length >= 3) {
        const botToken = `${parts[0]}:${parts[1]}`;
        const chatId = parts[2].trim();
        const threadId = parts[3]?.trim() ? Number(parts[3].trim()) : undefined;
        if (/^\d{6,16}:[A-Za-z0-9_-]{20,}$/.test(botToken) && /^-?\d{5,20}$/.test(chatId)) {
          const itemLink =
            appUrl && typeof payload.itemKey === 'string' && payload.itemKey
              ? `${appUrl}/board?project=${encodeURIComponent(input.projectKey)}&item=${encodeURIComponent(payload.itemKey)}`
              : boardUrl;
          const text = `<b>${escapeHtml(heading)}</b> · <code>${escapeHtml(input.projectKey)}</code>\n${escapeHtml(body)}`;
          try {
            const tgRes = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              signal: AbortSignal.timeout(5_000),
              body: JSON.stringify({
                chat_id: chatId,
                ...(Number.isInteger(threadId) && threadId! > 0 ? { message_thread_id: threadId } : {}),
                text,
                parse_mode: 'HTML',
                disable_web_page_preview: true,
                ...(itemLink
                  ? {
                      reply_markup: {
                        inline_keyboard: [[{ text: 'Buka di FlowBoard', url: itemLink }]],
                      },
                    }
                  : {}),
              }),
            });
            if (tgRes.ok) {
              webhooksSent += 1;
              await sql`UPDATE flowboard_notification_channels SET last_dispatched_at = now() WHERE id = ${String(ch.id)}`.catch(() => undefined);
            }
          } catch {
            // Do not fail primary mutation if Telegram API times out
          }
        }
      }
      continue;
    }

    // Slack, Discord, or Generic Webhook — always verify via SSRF guard before outbound POST
    const check = await resolveAndValidatePublicUrl(target);
    if (!check.ok || !check.url) continue;

    const itemUrl =
      appUrl && typeof payload.itemKey === 'string' && payload.itemKey
        ? `${appUrl}/board?project=${encodeURIComponent(input.projectKey)}&item=${encodeURIComponent(payload.itemKey)}`
        : boardUrl;

    let reqBody: Record<string, unknown>;
    if (type === 'slack') {
      reqBody = {
        text: `*${heading}* — Proyek \`${input.projectKey}\`\n${body}${itemUrl ? `\n<${itemUrl}|Buka di FlowBoard>` : ''}`,
      };
    } else if (type === 'discord') {
      reqBody = {
        content: `**${heading}** (\`${input.projectKey}\`)`,
        embeds: [
          {
            title: heading,
            description: body,
            url: itemUrl || undefined,
            color: 6511609,
          },
        ],
      };
    } else {
      reqBody = {
        event: input.kind,
        project: input.projectKey,
        heading,
        message: body,
        payload,
        boardUrl: itemUrl || null,
        timestamp: new Date().toISOString(),
      };
    }

    try {
      const res = await fetch(check.url.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reqBody),
        redirect: 'error',
        signal: AbortSignal.timeout(5_000),
      });
      if (res.ok) {
        webhooksSent += 1;
        await sql`UPDATE flowboard_notification_channels SET last_dispatched_at = now() WHERE id = ${String(ch.id)}`.catch(() => undefined);
      }
    } catch {
      // Do not fail primary mutation if external webhook times out
    }
  }

  const resendKey = process.env.RESEND_API_KEY;
  const emailFrom = process.env.FLOWBOARD_EMAIL_FROM;
  if (resendKey && emailFrom && emailTargets.size > 0) {
    try {
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        signal: AbortSignal.timeout(8_000),
        headers: { Authorization: `Bearer ${resendKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: emailFrom,
          to: [...emailTargets].slice(0, 20),
          subject: `[FlowBoard · ${input.projectKey}] ${heading}`,
          html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#0f172a">
            <h2 style="margin-bottom:8px">${escapeHtml(heading)}</h2>
            <p style="color:#475569;font-size:14px;line-height:1.5">${escapeHtml(body)}</p>
            ${boardUrl ? `<p style="margin-top:16px"><a href="${escapeHtml(boardUrl)}" style="display:inline-block;padding:10px 16px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:8px;font-weight:600;font-size:13px">Buka Proyek di FlowBoard</a></p>` : ''}
          </div>`,
        }),
      });
      if (res.ok) emailsSent = emailTargets.size;
    } catch {
      // Non-blocking email dispatch
    }
  }

  return { webhooksSent, emailsSent };
}
