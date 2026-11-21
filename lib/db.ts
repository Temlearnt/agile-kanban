import { neon } from '@neondatabase/serverless';

const databaseUrl = process.env.DATABASE_URL;

function createSafeSql(url: string | undefined) {
  if (!url || !/^postgres(ql)?:\/\//i.test(url) || /your-|example|placeholder/i.test(url)) {
    return null;
  }
  try {
    return neon(url);
  } catch {
    return null;
  }
}

export const sql = createSafeSql(databaseUrl);

export function databaseUnavailable() {
  return Response.json({ error: 'DATABASE_URL Neon belum dikonfigurasi.' }, { status: 503 });
}
