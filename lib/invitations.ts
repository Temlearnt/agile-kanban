import { createHash, randomBytes } from 'node:crypto';
import { sendTransactionalEmail } from './email-sender';

export function createInvitationToken() {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: createHash('sha256').update(token).digest('hex') };
}

export async function sendProjectInvitation(input: { email: string; projectName: string; inviter: string; accessLevel: string; roles: string[]; token: string }) {
  const configuredUrl = process.env.NEXT_PUBLIC_APP_URL || (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '');
  const baseUrl = configuredUrl.replace(/\/+$/, '');
  if (!baseUrl) throw new Error('Atur NEXT_PUBLIC_APP_URL ke URL aplikasi sebelum mengirim undangan.');
  const url = `${baseUrl}/invite/${encodeURIComponent(input.token)}`;
  const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);
  const labels: Record<string, string> = { manager: 'Pengelola', member: 'Anggota', stakeholder: 'Stakeholder', developer: 'Developer', qa: 'QA', devops: 'DevOps', designer: 'Designer', analyst: 'Analyst (BA/SA)', security: 'Security', pm_po: 'PM/PO' };
  const access = labels[input.accessLevel] || input.accessLevel;
  const roles = input.roles.map((role) => labels[role] || role).join(', ') || 'Tidak ada';
  await sendTransactionalEmail({
    to: [input.email],
    subject: `Undangan bergabung ke ${input.projectName} di FlowBoard`,
    html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#202747"><h1>Undangan FlowBoard</h1><p>${escapeHtml(input.inviter)} mengundang Anda ke proyek <strong>${escapeHtml(input.projectName)}</strong>.</p><p>Tingkat akses: ${escapeHtml(access)}<br>Peran fungsional: ${escapeHtml(roles)}</p><p><a href="${escapeHtml(url)}" style="display:inline-block;padding:12px 18px;background:#4f46e5;color:#fff;text-decoration:none;border-radius:8px">Terima undangan</a></p><p>Tautan berlaku selama 7 hari. Masuk atau daftar menggunakan alamat email yang menerima undangan.</p></div>`,
    timeoutMs: 15_000,
  });
}
