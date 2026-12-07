'use client';

import type { UserRole } from './types';

export interface LanPeerInfo {
  peerId: string;
  displayName: string;
  role: UserRole;
  joinedAt: string;
  lastSeenAt: string;
  isHost?: boolean;
  online?: boolean;
}

export interface LanSessionState {
  me: LanPeerInfo;
  isHostLoopback: boolean;
  hasPin: boolean;
  defaultJoinRole: 'developer' | 'viewer';
  peers: LanPeerInfo[];
}

const PEER_ID_KEY = 'flowboard.lanPeerId';
const PEER_NAME_KEY = 'flowboard.lanPeerName';

// Keep signed LAN Bearer token strictly in memory (re-established cleanly on mount via /api/local/session)
let memoryLanToken = '';

export function getLanBearerToken(): string {
  return memoryLanToken;
}

export function setLanBearerToken(token: string) {
  memoryLanToken = token;
}

export function clearLanBearerToken() {
  memoryLanToken = '';
}

export function getSavedLanIdentity(): { peerId: string; displayName: string } {
  if (typeof window === 'undefined') return { peerId: '', displayName: '' };
  try {
    return {
      peerId: window.localStorage.getItem(PEER_ID_KEY) || '',
      displayName: window.localStorage.getItem(PEER_NAME_KEY) || '',
    };
  } catch {
    return { peerId: '', displayName: '' };
  }
}

export function saveLanIdentity(peerId: string, displayName: string) {
  if (typeof window === 'undefined') return;
  try {
    if (peerId) window.localStorage.setItem(PEER_ID_KEY, peerId);
    if (displayName) window.localStorage.setItem(PEER_NAME_KEY, displayName);
  } catch {
    // ignore storage errors
  }
}

export function lanAuthHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { ...(extra || {}) };
  if (memoryLanToken) {
    headers.Authorization = `Bearer ${memoryLanToken}`;
  }
  return headers;
}

export async function fetchLanSessionState(): Promise<LanSessionState | null> {
  try {
    const res = await fetch('/api/local/session', {
      headers: lanAuthHeaders(),
      cache: 'no-store',
    });
    if (!res.ok) return null;
    const body = await res.json();
    return {
      me: body.me,
      isHostLoopback: Boolean(body.isHostLoopback),
      hasPin: Boolean(body.collaboration?.hasPin),
      defaultJoinRole: body.collaboration?.defaultJoinRole === 'viewer' ? 'viewer' : 'developer',
      peers: Array.isArray(body.collaboration?.peers) ? body.collaboration.peers : [],
    };
  } catch {
    return null;
  }
}

export async function ensureLanSessionToken(options?: {
  displayName?: string;
  pin?: string;
}): Promise<{ ok: boolean; needsPin?: boolean; error?: string; me?: LanPeerInfo }> {
  const saved = getSavedLanIdentity();
  try {
    const res = await fetch('/api/local/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...lanAuthHeaders() },
      body: JSON.stringify({
        action: 'join',
        peerId: saved.peerId || undefined,
        displayName: options?.displayName || saved.displayName || undefined,
        pin: options?.pin || undefined,
      }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      return {
        ok: false,
        needsPin: res.status === 401,
        error: body.error || 'Gagal bergabung ke sesi WiFi LAN.',
      };
    }
    if (typeof body.token === 'string' && body.token) {
      setLanBearerToken(body.token);
    }
    if (body.me?.peerId) {
      saveLanIdentity(body.me.peerId, body.me.displayName || '');
    }
    return { ok: true, me: body.me };
  } catch {
    return { ok: false, error: 'Server lokal tidak terjangkau.' };
  }
}

export async function sendLanHeartbeat(): Promise<void> {
  if (!memoryLanToken) return;
  try {
    await fetch('/api/local/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...lanAuthHeaders() },
      body: JSON.stringify({ action: 'heartbeat' }),
    });
  } catch {
    // ignore offline
  }
}
