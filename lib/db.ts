import { neon } from '@neondatabase/serverless';

const databaseUrl = process.env.DATABASE_URL;

export const sql = databaseUrl ? neon(databaseUrl) : null;

export function databaseUnavailable() {
  return Response.json({ error: 'DATABASE_URL Neon belum dikonfigurasi.' }, { status: 503 });
}
