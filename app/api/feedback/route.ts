import { randomUUID } from 'node:crypto';
import { authenticate, getAdminClient, json } from '../../../lib/api-auth';

const BUCKET = 'flowboard-feedback-attachments';
const MAX_FILE_SIZE = 3 * 1024 * 1024;
const ALLOWED_TYPES: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'text/plain': 'txt',
};

function cleanText(value: FormDataEntryValue | null, maxLength: number) {
  return typeof value === 'string' ? value.trim().slice(0, maxLength) : '';
}

export async function POST(request: Request) {
  const result = await authenticate(request);
  if ('response' in result) return result.response;
  const admin = getAdminClient();
  if (!admin) return json({ error: 'SUPABASE_SECRET_KEY belum diatur pada environment server.' }, 503);

  let form: FormData;
  try { form = await request.formData(); }
  catch { return json({ error: 'Form masukan tidak dapat dibaca.' }, 400); }

  const category = cleanText(form.get('category'), 20);
  const title = cleanText(form.get('title'), 120);
  const description = cleanText(form.get('description'), 5000);
  const pageUrl = cleanText(form.get('pageUrl'), 1000);
  const userAgent = cleanText(form.get('userAgent'), 500);
  if (!['bug', 'suggestion', 'other'].includes(category)) return json({ error: 'Pilih jenis masukan yang tersedia.' }, 400);
  if (title.length < 4) return json({ error: 'Judul minimal 4 karakter.' }, 400);
  if (description.length < 10) return json({ error: 'Ceritakan detailnya, minimal 10 karakter.' }, 400);

  const attachment = form.get('attachment');
  let attachmentPath: string | null = null;
  if (attachment instanceof File && attachment.size > 0) {
    const extension = ALLOWED_TYPES[attachment.type];
    if (!extension) return json({ error: 'Lampiran harus berupa PNG, JPG, WEBP, PDF, atau TXT.' }, 400);
    if (attachment.size > MAX_FILE_SIZE) return json({ error: 'Ukuran lampiran maksimal 3 MB.' }, 400);
    attachmentPath = `${result.auth.userId}/${randomUUID()}.${extension}`;
    const { error: uploadError } = await admin.storage.from(BUCKET).upload(attachmentPath, attachment, {
      contentType: attachment.type,
      upsert: false,
    });
    if (uploadError) return json({ error: `Lampiran gagal diunggah: ${uploadError.message}` }, 502);
  }

  const { data, error } = await admin.from('flowboard_feedback').insert({
    user_id: result.auth.userId,
    email: result.auth.email,
    category,
    title,
    description,
    page_url: pageUrl,
    user_agent: userAgent || null,
    attachment_path: attachmentPath,
  }).select('id').single();

  if (error) {
    if (attachmentPath) await admin.storage.from(BUCKET).remove([attachmentPath]);
    return json({ error: `Masukan gagal disimpan: ${error.message}` }, 500);
  }
  return json({ ok: true, id: data.id }, 201);
}
