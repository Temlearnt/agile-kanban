'use client';

import { createClient } from '@neon/neon-js/supabase';

const neonUrl = process.env.NEXT_PUBLIC_NEON_URL || '';

function createSafeClient(url: string) {
  if (!url || !url.startsWith('https://')) return null;
  try {
    return createClient(url);
  } catch {
    return null;
  }
}

export const neon = createSafeClient(neonUrl);
export const isNeonConfigured = Boolean(neon);
