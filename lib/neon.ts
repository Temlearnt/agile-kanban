'use client';

import { createClient } from '@neon/neon-js/supabase';

const neonUrl = process.env.NEXT_PUBLIC_NEON_URL || '';

export const isNeonConfigured = Boolean(neonUrl && neonUrl.startsWith('https://'));
export const neon = isNeonConfigured ? createClient(neonUrl) : null;
