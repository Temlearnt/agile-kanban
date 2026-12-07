'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  RefreshCw,
  Shield,
  Trash2,
  UserCheck,
  Users,
  Wifi,
} from 'lucide-react';
import type { Lang } from '../lib/i18n';
import {
  ensureLanSessionToken,
  fetchLanSessionState,
  lanAuthHeaders,
  type LanSessionState,
} from '../lib/lan-session';
import type { UserRole } from '../lib/types';
import { Modal } from './Modal';

const COPY = {
  id: {
    title: 'Kolaborasi WiFi LAN & Role Anggota',
    desc: 'Bagikan workspace lokal lewat WiFi yang sama. Atur nama profil Anda, PIN masuk, serta hak akses Admin, Developer, atau Viewer untuk setiap perangkat.',
    yourProfile: 'Profil Perangkat Anda',
    displayNameLabel: 'Nama Tampilan Anda',
    pinLabel: 'PIN Masuk WiFi (jika diminta Host)',
    joinBtn: 'Gabung / Perbarui Nama',
    joining: 'Menyambungkan...',
    joinedNotice: 'Terhubung ke sesi WiFi LAN.',
    roleDescAdmin: 'Admin: Akses penuh (kelola kolom, tema, database, PIN & role anggota)',
    roleDescDev: 'Developer: Buat, edit, pindah & komentari kartu (tidak mengubah struktur kolom)',
    roleDescViewer: 'Viewer: Hanya baca papan & komentar (tidak bisa mengubah kartu)',
    lanAddresses: 'Alamat IP WiFi untuk Dibuka Perangkat Lain',
    noLanIp: 'Jalankan `npm run start:lan` di laptop host untuk menampilkan IP WiFi aktif.',
    hostSettings: 'Pengaturan Host Admin (WiFi LAN)',
    defaultRoleLabel: 'Role otomatis untuk rekan yang baru gabung',
    hostPinLabel: 'PIN Akses WiFi (opsional, 4–16 karakter, kosongkan agar bebas)',
    saveHostBtn: 'Simpan Pengaturan Host',
    savedHost: 'Pengaturan WiFi disimpan',
    peersTitle: 'Perangkat & Anggota di WiFi LAN',
    onlineLabel: 'Aktif',
    offlineLabel: 'Terdaftar',
    copy: 'Salin',
    copied: 'Tersalin',
    hostBadge: 'Host PC',
    unavailableServer: 'Kolaborasi WiFi membutuhkan server FlowBoard lokal (`npm run start:lan` atau localhost). Saat ini berjalan hanya di browser offline.',
  },
  en: {
    title: 'WiFi LAN Collaboration & Member Roles',
    desc: 'Share your local workspace over the same WiFi. Configure your device name, optional join PIN, and Admin, Developer, or Viewer edit permissions.',
    yourProfile: 'Your Device Profile',
    displayNameLabel: 'Your Display Name',
    pinLabel: 'WiFi Join PIN (if required by Host)',
    joinBtn: 'Join / Update Profile',
    joining: 'Connecting...',
    joinedNotice: 'Connected to WiFi LAN session.',
    roleDescAdmin: 'Admin: Full access (columns, theme, custom DB, PIN & member roles)',
    roleDescDev: 'Developer: Create, edit, move & comment cards (columns protected)',
    roleDescViewer: 'Viewer: Read-only access (cannot modify cards or columns)',
    lanAddresses: 'WiFi LAN URLs for Teammates',
    noLanIp: 'Run `npm run start:lan` on the host PC to list active WiFi LAN URLs.',
    hostSettings: 'Host Admin Settings (WiFi LAN)',
    defaultRoleLabel: 'Default role for new WiFi teammates',
    hostPinLabel: 'WiFi Access PIN (optional, 4–16 chars, leave empty for open LAN)',
    saveHostBtn: 'Save Host Settings',
    savedHost: 'WiFi settings saved',
    peersTitle: 'Connected Devices & Members',
    onlineLabel: 'Online',
    offlineLabel: 'Joined',
    copy: 'Copy',
    copied: 'Copied',
    hostBadge: 'Host PC',
    unavailableServer: 'WiFi collaboration requires the local FlowBoard server (`npm run start:lan` or localhost). Currently running in browser-only cache.',
  },
} as const;

export function LanCollaborationModal({
  isOpen,
  onClose,
  lang = 'id',
  onRoleUpdated,
}: {
  isOpen: boolean;
  onClose: () => void;
  lang?: Lang;
  onRoleUpdated?: (me: { displayName: string; role: UserRole }) => void;
}) {
  const t = COPY[lang];
  const [sessionState, setSessionState] = useState<LanSessionState | null>(null);
  const [lanUrls, setLanUrls] = useState<Array<{ interfaceName: string; url: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [copiedUrl, setCopiedUrl] = useState('');

  const [displayName, setDisplayName] = useState('');
  const [joinPin, setJoinPin] = useState('');
  const [hostPinDraft, setHostPinDraft] = useState('');
  const [defaultRoleDraft, setDefaultRoleDraft] = useState<'developer' | 'viewer'>('developer');

  const refresh = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [state, netRes] = await Promise.all([
        fetchLanSessionState(),
        fetch('/api/network-info', { cache: 'no-store' }).catch(() => null),
      ]);
      if (state) {
        setSessionState(state);
        setDisplayName(state.me.displayName || '');
        setDefaultRoleDraft(state.defaultJoinRole);
      }
      if (netRes && netRes.ok) {
        const netBody = await netRes.json();
        setLanUrls(Array.isArray(netBody.lanUrls) ? netBody.lanUrls : []);
      }
    } catch {
      setError(t.unavailableServer);
    } finally {
      setLoading(false);
    }
  }, [t.unavailableServer]);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      void refresh();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isOpen, refresh]);

  const handleJoinOrUpdate = async () => {
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await ensureLanSessionToken({
        displayName: displayName.trim() || undefined,
        pin: joinPin.trim() || undefined,
      });
      if (!res.ok) {
        setError(res.error || 'Gagal menyambung.');
        return;
      }
      setNotice(t.joinedNotice);
      if (res.me && onRoleUpdated) {
        onRoleUpdated({ displayName: res.me.displayName, role: res.me.role });
      }
      await refresh();
    } finally {
      setLoading(false);
    }
  };

  const handleSaveHostSettings = async () => {
    setLoading(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/local/session', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...lanAuthHeaders() },
        body: JSON.stringify({
          defaultJoinRole: defaultRoleDraft,
          joinPin: hostPinDraft,
        }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || 'Gagal menyimpan pengaturan.');
        return;
      }
      setNotice(t.savedHost);
      setHostPinDraft('');
      await refresh();
    } finally {
      setLoading(false);
    }
  };

  const handleUpdatePeerRole = async (peerId: string, nextRole: UserRole) => {
    setError('');
    const res = await fetch('/api/local/session', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...lanAuthHeaders() },
      body: JSON.stringify({ targetPeerId: peerId, nextRole }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      setError(body.error || 'Gagal memperbarui role.');
      return;
    }
    await refresh();
  };

  const handleRemovePeer = async (peerId: string) => {
    setError('');
    const res = await fetch('/api/local/session', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...lanAuthHeaders() },
      body: JSON.stringify({ removePeerId: peerId }),
    });
    if (res.ok) await refresh();
  };

  const copyText = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      window.setTimeout(() => setCopiedUrl((c) => (c === url ? '' : c)), 1600);
    } catch {
      // ignore
    }
  };

  const myRole = sessionState?.me?.role || 'admin';
  const isAdmin = myRole === 'admin';

  return (
    <Modal isOpen={isOpen} onClose={onClose} title={t.title} description={t.desc} maxWidth="xl">
      <div className="space-y-4">
        {!sessionState && !loading && (
          <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3.5 text-xs leading-relaxed text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
            {t.unavailableServer}
          </div>
        )}

        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/30 dark:text-rose-300">
            {error}
          </div>
        )}
        {notice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-medium text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
            {notice}
          </div>
        )}

        {/* Active WiFi LAN URLs */}
        <div className="rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5 dark:border-slate-800 dark:bg-slate-800/40">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
              <Wifi className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>{t.lanAddresses}</span>
            </span>
            <button
              type="button"
              onClick={() => void refresh()}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
            >
              <RefreshCw className={`h-3 w-3 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
          {lanUrls.length > 0 ? (
            <div className="mt-2 space-y-1.5">
              {lanUrls.map((entry) => (
                <div
                  key={entry.url}
                  className="flex items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-white px-3 py-1.5 dark:border-indigo-900/60 dark:bg-slate-900"
                >
                  <span className="font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                    {entry.url} ({entry.interfaceName})
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText(entry.url)}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 px-2 py-0.5 text-[11px] font-semibold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                  >
                    {copiedUrl === entry.url ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                    <span>{copiedUrl === entry.url ? t.copied : t.copy}</span>
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">{t.noLanIp}</p>
          )}
        </div>

        {/* Join / Your Profile */}
        {sessionState && (
          <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5 dark:border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                <UserCheck className="h-3.5 w-3.5 text-emerald-600" />
                <span>{t.yourProfile}</span>
              </span>
              <span className="rounded-md bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                Role: {myRole}
              </span>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {t.displayNameLabel}
                </label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              {sessionState.hasPin && !sessionState.isHostLoopback && (
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {t.pinLabel}
                  </label>
                  <input
                    type="password"
                    value={joinPin}
                    onChange={(e) => setJoinPin(e.target.value)}
                    placeholder="PIN WiFi..."
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {myRole === 'admin'
                  ? t.roleDescAdmin
                  : myRole === 'developer'
                    ? t.roleDescDev
                    : t.roleDescViewer}
              </p>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleJoinOrUpdate()}
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
              >
                {loading ? t.joining : t.joinBtn}
              </button>
            </div>
          </div>
        )}

        {/* Host Admin Controls */}
        {sessionState && isAdmin && (
          <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5 dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
              <Shield className="h-3.5 w-3.5 text-indigo-600" />
              <span>{t.hostSettings}</span>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {t.defaultRoleLabel}
                <select
                  value={defaultRoleDraft}
                  onChange={(e) => setDefaultRoleDraft(e.target.value as 'developer' | 'viewer')}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="developer">Developer (Bisa Edit Tugas)</option>
                  <option value="viewer">Viewer (Hanya Baca)</option>
                </select>
              </label>

              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                {t.hostPinLabel}
                <div className="mt-1 flex items-center gap-1.5">
                  <KeyRound className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <input
                    type="password"
                    value={hostPinDraft}
                    onChange={(e) => setHostPinDraft(e.target.value)}
                    placeholder={sessionState.hasPin ? '•••••••• (PIN aktif)' : 'Kosong = tanpa PIN'}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  />
                </div>
              </label>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleSaveHostSettings()}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
              >
                {t.saveHostBtn}
              </button>
            </div>
          </div>
        )}

        {/* Peer List with Role Selector */}
        {sessionState && (
          <div className="rounded-xl border border-slate-200 p-3.5 space-y-2 dark:border-slate-800">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
              <Users className="h-3.5 w-3.5 text-indigo-600" />
              <span>{t.peersTitle}</span>
            </div>
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {sessionState.peers.map((peer) => (
                <div
                  key={peer.peerId}
                  className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`h-2 w-2 shrink-0 rounded-full ${
                        peer.online ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                      }`}
                    />
                    <span className="truncate font-semibold text-slate-800 dark:text-slate-100">
                      {peer.displayName}
                    </span>
                    {peer.isHost && (
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {t.hostBadge}
                      </span>
                    )}
                    <span className="text-[11px] text-slate-400">
                      {peer.online ? t.onlineLabel : t.offlineLabel}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {isAdmin && peer.peerId !== 'host-admin' ? (
                      <>
                        <select
                          aria-label={`Role for ${peer.displayName}`}
                          value={peer.role}
                          onChange={(e) =>
                            void handleUpdatePeerRole(peer.peerId, e.target.value as UserRole)
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          <option value="admin">Admin</option>
                          <option value="developer">Developer</option>
                          <option value="viewer">Viewer</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => void handleRemovePeer(peer.peerId)}
                          title="Hapus anggota"
                          className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    ) : (
                      <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {peer.role}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
