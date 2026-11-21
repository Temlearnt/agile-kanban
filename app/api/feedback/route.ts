import { authenticate, json } from '../../../lib/api-auth';
import { databaseUnavailable, sql } from '../../../lib/db';
import { matchesAttachmentSignature } from '../../../lib/file-signature';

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
  if (!sql) return databaseUnavailable();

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
  let attachmentBytes: Uint8Array | null = null;
  if (attachment instanceof File && attachment.size > 0) {
    const extension = ALLOWED_TYPES[attachment.type];
    if (!extension) return json({ error: 'Lampiran harus berupa PNG, JPG, WEBP, PDF, atau TXT.' }, 400);
    if (attachment.size > MAX_FILE_SIZE) return json({ error: 'Ukuran lampiran maksimal 3 MB.' }, 400);
    attachmentBytes = new Uint8Array(await attachment.arrayBuffer());
    if (!matchesAttachmentSignature(attachmentBytes, attachment.type)) {
      return json({ error: 'Isi file tidak cocok dengan tipe lampiran yang dipilih.' }, 400);
    }
  }

  try {
    const [data] = await sql`INSERT INTO flowboard_feedback (user_id, email, category, title, description, page_url, user_agent, attachment_data) VALUES (${result.auth.userId}, ${result.auth.email}, ${category}, ${title}, ${description}, ${pageUrl}, ${userAgent || null}, ${attachmentBytes}) RETURNING id`;
    return json({ ok: true, id: data.id }, 201);
  } catch (error) {
    return json({ error: `Masukan gagal disimpan: ${error instanceof Error ? error.message : 'Kesalahan database'}` }, 500);
  }
}
