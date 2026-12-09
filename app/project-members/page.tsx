'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  Copy,
  KeyRound,
  Loader2,
  MailPlus,
  RefreshCw,
  Shield,
  Trash2,
  UserCheck,
  Users,
  UsersRound,
  Wifi,
} from 'lucide-react';
import { Modal } from '../../components/Modal';
import { WorkspaceTopBar } from '../../components/WorkspaceTopBar';
import { useLanguage } from '../../lib/i18n';
import {
  ensureLanSessionToken,
  fetchLanSessionState,
  lanAuthHeaders,
  type LanSessionState,
} from '../../lib/lan-session';
import { isWorkspaceLocalMode, loadLocalModuleProject } from '../../lib/local-module-store';
import { isNeonConfigured, neon } from '../../lib/neon';
import type { UserRole } from '../../lib/types';

type AccessLevel = 'manager' | 'member' | 'stakeholder';
type FunctionalRole =
  | 'developer'
  | 'qa'
  | 'devops'
  | 'designer'
  | 'analyst'
  | 'security'
  | 'pm_po';

type Member = {
  user_id: string;
  email: string;
  role: 'developer' | 'viewer';
  access_level: AccessLevel;
  functional_roles: FunctionalRole[];
  created_at: string;
};

type Invitation = {
  id: string;
  email: string;
  access_level: AccessLevel;
  functional_roles: FunctionalRole[];
  status: string;
  expires_at: string;
};

const functionalRoleOptions: Array<[FunctionalRole, string]> = [
  ['developer', 'Developer'],
  ['qa', 'QA'],
  ['devops', 'DevOps'],
  ['designer', 'Designer'],
  ['analyst', 'Analyst (BA/SA)'],
  ['security', 'Security'],
  ['pm_po', 'PM/PO'],
];

const COPY = {
  id: {
    defaultProject: 'Proyek',
    backBoard: 'Kembali ke papan',
    pageSubtitle: 'Kelola keanggotaan, undangan email, dan peran fungsional tim.',
    inviteTitle: 'Undang anggota proyek',
    inviteDesc:
      'Undangan email berlaku tujuh hari dan hanya dapat diterima oleh akun dengan alamat email yang sama.',
    emailPlaceholder: 'anggota@perusahaan.com',
    accessManager: 'Pengelola',
    accessMember: 'Anggota',
    accessStakeholder: 'Stakeholder',
    saveInvite: 'Kirim undangan',
    functionalRolesLabel: 'Peran fungsional',
    pendingTitle: 'Undangan tertunda',
    expiresPrefix: 'Kedaluwarsa',
    resend: 'Kirim ulang',
    revoke: 'Cabut',
    membersTitle: 'Anggota aktif',
    membersCount: (count: number) => `${count} anggota aktif`,
    makeOwner: 'Jadikan pemilik',
    removeTitle: 'Hapus akses',
    noMembers: 'Belum ada anggota lain di proyek ini.',
    footerNote:
      'Hak akses efektif berasal dari tingkat akses dan gabungan peran fungsional. Pengelola dapat mengatur anggota; hanya Pemilik yang dapat mengalihkan kepemilikan.',
    transferModalTitle: 'Alihkan kepemilikan proyek?',
    transferModalDesc: 'Kepemilikan penuh proyek akan berpindah ke anggota yang dipilih.',
    transferConfirmBody: (email: string) =>
      `Alihkan kepemilikan proyek kepada ${email}? Peran Anda akan berubah menjadi Pengelola.`,
    cancel: 'Batal',
    confirmTransfer: 'Ya, alihkan kepemilikan',
    errNeon: 'Neon belum dikonfigurasi.',
    errLoad: 'Gagal memuat anggota proyek.',
    errMissingKey: 'Project key tidak ditemukan.',
    errInvite: 'Undangan gagal diproses.',
    noticeInviteSent: (target: string) =>
      `Undangan telah dikirim ke ${target}. Tautan berlaku selama tujuh hari.`,
    errRevoke: 'Gagal mencabut undangan.',
    errResend: 'Undangan gagal dikirim ulang.',
    noticeResent: (target: string) => `Undangan baru telah dikirim ke ${target}.`,
    errTransfer: 'Kepemilikan gagal dialihkan.',
    noticeTransfer: (target: string) =>
      `Kepemilikan proyek sekarang atas nama ${target}. Anda menjadi Pengelola.`,
    errRemove: 'Gagal menghapus anggota.',
    lanSubtitle: 'Kolaborasi satu WiFi LAN: bagikan alamat host, atur PIN, dan kelola hak akses Admin/Developer/Viewer.',
    lanUrlsTitle: 'Alamat WiFi LAN untuk Anggota Tim',
    lanNoIp: 'Jalankan `npm run start:lan` di perangkat host agar anggota lain bisa mengakses lewat WiFi yang sama.',
    lanServerWarn: 'Server LAN lokal belum terdeteksi (`npm run start:lan`). Fitur sinkronisasi WiFi memerlukan server lokal aktif.',
    lanProfileTitle: 'Profil Perangkat Anda',
    lanDisplayName: 'Nama Tampilan Anda',
    lanPinJoin: 'PIN Masuk WiFi (jika diminta Host)',
    lanSaveProfile: 'Gabung / Perbarui Nama',
    lanHostTitle: 'Pengaturan Host Admin',
    lanDefaultRole: 'Role default anggota baru',
    lanHostPin: 'PIN Akses WiFi (opsional, kosong = bebas)',
    lanSaveHost: 'Simpan Pengaturan Host',
    lanPeersTitle: 'Perangkat & Anggota di WiFi LAN',
    lanOnline: 'Aktif',
    lanJoined: 'Terdaftar',
    lanHostBadge: 'Host PC',
    lanSavedHost: 'Pengaturan WiFi disimpan.',
    lanSavedProfile: 'Profil perangkat diperbarui.',
  },
  en: {
    defaultProject: 'Project',
    backBoard: 'Back to board',
    pageSubtitle: 'Manage project memberships, email invitations, and functional roles.',
    inviteTitle: 'Invite project member',
    inviteDesc:
      'Email invitations stay valid for seven days and can only be claimed using the same email address.',
    emailPlaceholder: 'member@company.com',
    accessManager: 'Manager',
    accessMember: 'Member',
    accessStakeholder: 'Stakeholder',
    saveInvite: 'Send invite',
    functionalRolesLabel: 'Functional roles',
    pendingTitle: 'Pending invitations',
    expiresPrefix: 'Expires',
    resend: 'Resend',
    revoke: 'Revoke',
    membersTitle: 'Active members',
    membersCount: (count: number) => `${count} active members`,
    makeOwner: 'Transfer ownership',
    removeTitle: 'Remove access',
    noMembers: 'No other members yet.',
    footerNote:
      'Effective permissions combine access level and functional roles. Managers can manage members; only the Owner can transfer ownership.',
    transferModalTitle: 'Transfer project ownership?',
    transferModalDesc: 'Full project ownership will transfer to the selected member.',
    transferConfirmBody: (email: string) =>
      `Transfer ownership of this project to ${email}? Your role will become Manager.`,
    cancel: 'Cancel',
    confirmTransfer: 'Transfer ownership',
    errNeon: 'Neon is not configured.',
    errLoad: 'Failed to load project members.',
    errMissingKey: 'Project key was not found.',
    errInvite: 'Failed to send invitation.',
    noticeInviteSent: (target: string) =>
      `Invitation sent to ${target}. The link expires in seven days.`,
    errRevoke: 'Failed to revoke invitation.',
    errResend: 'Failed to resend invitation.',
    noticeResent: (target: string) => `A fresh invitation was sent to ${target}.`,
    errTransfer: 'Failed to transfer ownership.',
    noticeTransfer: (target: string) =>
      `Project ownership transferred to ${target}. You are now a Manager.`,
    errRemove: 'Failed to remove member.',
    lanSubtitle: 'Same-WiFi LAN collaboration: share host URLs, set join PIN, and manage Admin/Developer/Viewer roles.',
    lanUrlsTitle: 'WiFi LAN URLs for Teammates',
    lanNoIp: 'Run `npm run start:lan` on the host device so teammates on the same WiFi can connect.',
    lanServerWarn: 'Local LAN server not detected (`npm run start:lan`). WiFi sync requires the local server.',
    lanProfileTitle: 'Your Device Profile',
    lanDisplayName: 'Your Display Name',
    lanPinJoin: 'WiFi Join PIN (if required by Host)',
    lanSaveProfile: 'Join / Update Name',
    lanHostTitle: 'Host Admin Settings',
    lanDefaultRole: 'Default role for new teammates',
    lanHostPin: 'WiFi Access PIN (optional, empty = open)',
    lanSaveHost: 'Save Host Settings',
    lanPeersTitle: 'Devices & Members on WiFi LAN',
    lanOnline: 'Online',
    lanJoined: 'Joined',
    lanHostBadge: 'Host PC',
    lanSavedHost: 'WiFi host settings saved.',
    lanSavedProfile: 'Device profile updated.',
  },
} as const;

export default function ProjectMembersPage() {
  const router = useRouter();
  const { lang, setLang } = useLanguage();
  const t = COPY[lang];
  const locale = lang === 'id' ? 'id-ID' : 'en-US';

  const [localMode, setLocalMode] = useState(false);
  const [projectKey, setProjectKey] = useState('');
  const [projectName, setProjectName] = useState<string>(t.defaultProject);
  const [members, setMembers] = useState<Member[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'developer' | 'viewer'>('developer');
  const [accessLevel, setAccessLevel] = useState<AccessLevel>('member');
  const [functionalRoles, setFunctionalRoles] = useState<FunctionalRole[]>([
    'developer',
  ]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [isOwner, setIsOwner] = useState(false);
  const [pendingTransferMember, setPendingTransferMember] = useState<Member | null>(
    null
  );

  // Local WiFi LAN state
  const [lanState, setLanState] = useState<LanSessionState | null>(null);
  const [lanUrls, setLanUrls] = useState<Array<{ interfaceName: string; url: string }>>([]);
  const [lanDisplayName, setLanDisplayName] = useState('');
  const [lanJoinPin, setLanJoinPin] = useState('');
  const [lanHostPin, setLanHostPin] = useState('');
  const [lanDefaultRole, setLanDefaultRole] = useState<'developer' | 'viewer'>('developer');
  const [copiedUrl, setCopiedUrl] = useState('');

  const loadLocalLan = useCallback(async (key: string) => {
    setLoading(true);
    setError('');
    try {
      const [{ project: localProj }, state, netRes] = await Promise.all([
        loadLocalModuleProject(key),
        fetchLanSessionState(),
        fetch('/api/network-info', { cache: 'no-store' }).catch(() => null),
      ]);
      setProjectName(localProj.name || key);
      if (state) {
        setLanState(state);
        setLanDisplayName(state.me.displayName || '');
        setLanDefaultRole(state.defaultJoinRole);
      } else {
        setLanState(null);
      }
      if (netRes && netRes.ok) {
        const netBody = await netRes.json().catch(() => ({}));
        setLanUrls(Array.isArray(netBody.lanUrls) ? netBody.lanUrls : []);
      }
    } catch {
      setLanState(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const load = useCallback(
    async (key: string) => {
      if (isWorkspaceLocalMode()) {
        await loadLocalLan(key);
        return;
      }
      if (!neon || !isNeonConfigured) {
        setError(t.errNeon);
        setLoading(false);
        return;
      }
      const {
        data: { session },
      } = await neon.auth.getSession();
      if (!session) {
        router.replace('/login');
        return;
      }
      const response = await fetch(
        `/api/project-members?project=${encodeURIComponent(key)}`,
        {
          headers: { Authorization: `Bearer ${await neon.auth.getJWTToken(false)}` },
          cache: 'no-store',
        }
      );
      const result = await response.json();
      if (!response.ok) setError(result.error || t.errLoad);
      else {
        setProjectName(result.project.name);
        setIsOwner(result.project.owner_id === session.user.id);
        setMembers(result.members);
        setInvitations(result.invitations || []);
      }
      setLoading(false);
    },
    [router, t, loadLocalLan]
  );

  useEffect(() => {
    const syncMode = () => {
      const isLoc = isWorkspaceLocalMode();
      setLocalMode(isLoc);
      if (projectKey) void load(projectKey);
    };
    window.addEventListener('flowboard:connection-mode-changed', syncMode);
    window.addEventListener('storage', syncMode);
    return () => {
      window.removeEventListener('flowboard:connection-mode-changed', syncMode);
      window.removeEventListener('storage', syncMode);
    };
  }, [projectKey, load]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const isLoc = isWorkspaceLocalMode();
      setLocalMode(isLoc);
      const key = new URLSearchParams(window.location.search).get('project') || (isLoc ? 'local-workspace' : '');
      setProjectKey(key);
      if (!key) {
        setError(t.errMissingKey);
        setLoading(false);
        return;
      }
      void load(key);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load, t.errMissingKey]);

  const handleLanProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await ensureLanSessionToken({
        displayName: lanDisplayName.trim() || undefined,
        pin: lanJoinPin.trim() || undefined,
      });
      if (!res.ok) {
        setError(res.error || 'Gagal menyambung.');
        return;
      }
      setNotice(t.lanSavedProfile);
      await loadLocalLan(projectKey);
    } finally {
      setSaving(false);
    }
  };

  const handleLanHostSave = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/local/session', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...lanAuthHeaders() },
        body: JSON.stringify({ defaultJoinRole: lanDefaultRole, joinPin: lanHostPin }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(body.error || 'Gagal menyimpan.');
        return;
      }
      setNotice(t.lanSavedHost);
      setLanHostPin('');
      await loadLocalLan(projectKey);
    } finally {
      setSaving(false);
    }
  };

  const handleLanPeerRole = async (peerId: string, nextRole: UserRole) => {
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
    await loadLocalLan(projectKey);
  };

  const handleLanRemovePeer = async (peerId: string) => {
    setError('');
    const res = await fetch('/api/local/session', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...lanAuthHeaders() },
      body: JSON.stringify({ removePeerId: peerId }),
    });
    if (res.ok) await loadLocalLan(projectKey);
  };

  const invite = async (event: FormEvent) => {
    event.preventDefault();
    if (!neon || !projectKey) return;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const {
        data: { session },
      } = await neon.auth.getSession();
      if (!session) {
        router.replace('/login');
        return;
      }
      const response = await fetch('/api/project-members', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await neon.auth.getJWTToken(false)}`,
        },
        body: JSON.stringify({
          project: projectKey,
          email,
          role,
          accessLevel,
          functionalRoles,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.errInvite);
      setNotice(t.noticeInviteSent(email));
      setEmail('');
      await load(projectKey);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errInvite);
    } finally {
      setSaving(false);
    }
  };

  const revokeInvitation = async (invitation: Invitation) => {
    if (!neon || !projectKey) return;
    const {
      data: { session },
    } = await neon.auth.getSession();
    if (!session) {
      router.replace('/login');
      return;
    }
    const response = await fetch('/api/project-members', {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${await neon.auth.getJWTToken(false)}`,
      },
      body: JSON.stringify({ project: projectKey, invitationId: invitation.id }),
    });
    const result = await response.json();
    if (!response.ok) setError(result.error || t.errRevoke);
    else setInvitations((items) => items.filter((item) => item.id !== invitation.id));
  };

  const resendInvitation = async (invitation: Invitation) => {
    if (!neon || !projectKey) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      const response = await fetch('/api/project-members', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await neon.auth.getJWTToken(false)}`,
        },
        body: JSON.stringify({
          project: projectKey,
          email: invitation.email,
          accessLevel: invitation.access_level,
          functionalRoles: invitation.functional_roles,
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.errResend);
      setNotice(t.noticeResent(invitation.email));
      await load(projectKey);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errResend);
    } finally {
      setSaving(false);
    }
  };

  const confirmTransferOwnership = async () => {
    if (!neon || !projectKey || !isOwner || !pendingTransferMember) return;
    const target = pendingTransferMember;
    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch('/api/projects/transfer', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await neon.auth.getJWTToken(false)}`,
        },
        body: JSON.stringify({ project: projectKey, userId: target.user_id }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.errTransfer);
      setNotice(t.noticeTransfer(target.email));
      setPendingTransferMember(null);
      await load(projectKey);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errTransfer);
    } finally {
      setSaving(false);
    }
  };

  const remove = async (member: Member) => {
    if (!neon || !projectKey) return;
    setError('');
    setNotice('');
    const {
      data: { session },
    } = await neon.auth.getSession();
    if (!session) {
      router.replace('/login');
      return;
    }
    const response = await fetch('/api/project-members', {
      method: 'DELETE',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${await neon.auth.getJWTToken(false)}`,
      },
      body: JSON.stringify({ project: projectKey, userId: member.user_id }),
    });
    const result = await response.json();
    if (!response.ok) setError(result.error || t.errRemove);
    else setMembers((items) => items.filter((item) => item.user_id !== member.user_id));
  };

  const accessLabel = (level: AccessLevel) =>
    level === 'manager'
      ? t.accessManager
      : level === 'stakeholder'
        ? t.accessStakeholder
        : t.accessMember;

  return (
    <main className="min-h-screen bg-[#F8F9FB] text-slate-900 dark:bg-[#0B0F19] dark:text-slate-100">
      <WorkspaceTopBar
        activeSection="members"
        project={projectKey}
        projectName={projectName}
        lang={lang}
        onChangeLang={setLang}
      />

      <section className="mx-auto max-w-4xl px-5 py-8 sm:px-8">
        <div className="flex items-center gap-3.5">
          <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-indigo-600 dark:border-slate-800 dark:bg-[#111827] dark:text-indigo-400">
            <UsersRound className="h-5 w-5" />
          </span>
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-white">
              {projectName}
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {localMode ? t.lanSubtitle : t.pageSubtitle}
            </p>
          </div>
        </div>

        {localMode ? (
          <div className="mt-6 space-y-5">
            {error && (
              <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300">
                {error}
              </p>
            )}
            {notice && (
              <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700 dark:border-emerald-900/60 dark:bg-emerald-950/30 dark:text-emerald-300">
                {notice}
              </p>
            )}

            {!lanState && !loading && (
              <p className="rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-xs leading-relaxed text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
                {t.lanServerWarn}
              </p>
            )}

            <div className="rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
              <div className="flex items-center justify-between gap-2">
                <h2 className="inline-flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-white">
                  <Wifi className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                  <span>{t.lanUrlsTitle}</span>
                </h2>
                <button
                  type="button"
                  onClick={() => void loadLocalLan(projectKey)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              </div>
              {lanUrls.length > 0 ? (
                <div className="mt-3 space-y-2">
                  {lanUrls.map((entry) => (
                    <div
                      key={entry.url}
                      className="flex items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-[#F8F9FB] px-3.5 py-2 dark:border-indigo-900/60 dark:bg-slate-900"
                    >
                      <span className="font-mono text-xs font-semibold text-indigo-700 dark:text-indigo-300">
                        {entry.url} ({entry.interfaceName})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(entry.url);
                          setCopiedUrl(entry.url);
                          window.setTimeout(() => setCopiedUrl((c) => (c === entry.url ? '' : c)), 1600);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      >
                        {copiedUrl === entry.url ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                        <span>{copiedUrl === entry.url ? 'Copied' : 'Copy'}</span>
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t.lanNoIp}</p>
              )}
            </div>

            {lanState && (
              <div className="grid gap-5 md:grid-cols-2">
                <form
                  onSubmit={(e) => void handleLanProfileSave(e)}
                  className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-[#111827]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="inline-flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-white">
                      <UserCheck className="h-4 w-4 text-emerald-600" />
                      <span>{t.lanProfileTitle}</span>
                    </h2>
                    <span className="font-mono text-[11px] font-semibold uppercase text-indigo-600 dark:text-indigo-400">
                      {lanState.me.role}
                    </span>
                  </div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                    {t.lanDisplayName}
                    <input
                      type="text"
                      value={lanDisplayName}
                      onChange={(e) => setLanDisplayName(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                    />
                  </label>
                  {lanState.hasPin && !lanState.isHostLoopback && (
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      {t.lanPinJoin}
                      <input
                        type="password"
                        value={lanJoinPin}
                        onChange={(e) => setLanJoinPin(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                      />
                    </label>
                  )}
                  <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
                  >
                    {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    <span>{t.lanSaveProfile}</span>
                  </button>
                </form>

                {lanState.me.role === 'admin' && (
                  <form
                    onSubmit={(e) => void handleLanHostSave(e)}
                    className="rounded-xl border border-slate-200 bg-white p-5 space-y-3 dark:border-slate-800 dark:bg-[#111827]"
                  >
                    <h2 className="inline-flex items-center gap-2 font-display text-sm font-semibold text-slate-900 dark:text-white">
                      <Shield className="h-4 w-4 text-indigo-600" />
                      <span>{t.lanHostTitle}</span>
                    </h2>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      {t.lanDefaultRole}
                      <select
                        value={lanDefaultRole}
                        onChange={(e) => setLanDefaultRole(e.target.value as 'developer' | 'viewer')}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      >
                        <option value="developer">Developer</option>
                        <option value="viewer">Viewer</option>
                      </select>
                    </label>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-300">
                      {t.lanHostPin}
                      <div className="mt-1 flex items-center gap-1.5">
                        <KeyRound className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                        <input
                          type="password"
                          value={lanHostPin}
                          onChange={(e) => setLanHostPin(e.target.value)}
                          placeholder={lanState.hasPin ? '•••••••• (PIN aktif)' : 'Kosong = bebas'}
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                      </div>
                    </label>
                    <button
                      type="submit"
                      disabled={saving}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                    >
                      {t.lanSaveHost}
                    </button>
                  </form>
                )}
              </div>
            )}

            {lanState && (
              <div className="rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
                <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <Users className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
                    <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                      {t.lanPeersTitle}
                    </h2>
                  </div>
                  <span className="font-mono text-xs tabular-nums text-slate-500">
                    {lanState.peers.length}
                  </span>
                </div>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {lanState.peers.map((peer) => (
                    <li
                      key={peer.peerId}
                      className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 text-xs"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`h-2 w-2 shrink-0 rounded-full ${
                            peer.online ? 'bg-emerald-500' : 'bg-slate-300 dark:bg-slate-600'
                          }`}
                        />
                        <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                          {peer.displayName}
                        </span>
                        {peer.isHost && (
                          <span className="font-mono text-[10px] text-slate-500 dark:text-slate-400">
                            · {t.lanHostBadge}
                          </span>
                        )}
                        <span className="text-[11px] text-slate-400">
                          · {peer.online ? t.lanOnline : t.lanJoined}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        {lanState.me.role === 'admin' && peer.peerId !== 'host-admin' ? (
                          <>
                            <select
                              aria-label={`Role for ${peer.displayName}`}
                              value={peer.role}
                              onChange={(e) =>
                                void handleLanPeerRole(peer.peerId, e.target.value as UserRole)
                              }
                              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                            >
                              <option value="admin">Admin</option>
                              <option value="developer">Developer</option>
                              <option value="viewer">Viewer</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => void handleLanRemovePeer(peer.peerId)}
                              aria-label={t.removeTitle}
                              className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </>
                        ) : (
                          <span className="font-mono text-[11px] font-semibold uppercase text-slate-600 dark:text-slate-300">
                            {peer.role}
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : (
          <>
            <form
              onSubmit={invite}
              className="mt-7 rounded-xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]"
            >
              <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {t.inviteTitle}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {t.inviteDesc}
              </p>

              <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_190px_auto]">
                <input
                  required
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder={t.emailPlaceholder}
                  className="min-h-[42px] min-w-0 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:focus:ring-indigo-900/40"
                />
                <select
                  value={accessLevel}
                  onChange={(event) => {
                    const value = event.target.value as AccessLevel;
                    setAccessLevel(value);
                    setRole(value === 'stakeholder' ? 'viewer' : 'developer');
                  }}
                  className="min-h-[42px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none transition focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <option value="manager">{t.accessManager}</option>
                  <option value="member">{t.accessMember}</option>
                  <option value="stakeholder">{t.accessStakeholder}</option>
                </select>
                <button
                  type="submit"
                  disabled={saving || !projectKey}
                  className="inline-flex min-h-[42px] items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-700 disabled:opacity-50"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <MailPlus className="h-4 w-4" />
                  )}
                  <span>{t.saveInvite}</span>
                </button>
              </div>

              <fieldset className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                <legend className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  {t.functionalRolesLabel}
                </legend>
                <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-2.5">
                  {functionalRoleOptions.map(([value, label]) => (
                    <label
                      key={value}
                      className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600 dark:text-slate-300"
                    >
                      <input
                        type="checkbox"
                        checked={functionalRoles.includes(value)}
                        onChange={(event) =>
                          setFunctionalRoles((current) =>
                            event.target.checked
                              ? [...current, value]
                              : current.filter((item) => item !== value)
                          )
                        }
                        className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 dark:border-slate-600 dark:bg-slate-800"
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              </fieldset>

              {error && (
                <p
                  role="alert"
                  className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-red-700"
                >
                  {error}
                </p>
              )}
              {notice && (
                <p
                  role="status"
                  className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-700"
                >
                  {notice}
                </p>
              )}
            </form>

            {invitations.length > 0 && (
              <div className="mt-6 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
                <div className="border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {t.pendingTitle}
                  </h2>
                </div>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {invitations.map((invitation) => (
                    <li
                      key={invitation.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-6 py-4"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {invitation.email}
                        </p>
                        <p className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                          {accessLabel(invitation.access_level)} · {t.expiresPrefix}{' '}
                          {new Date(invitation.expires_at).toLocaleDateString(locale)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={saving}
                          onClick={() => void resendInvitation(invitation)}
                          className="rounded-lg px-3 py-1.5 text-xs font-semibold text-indigo-600 transition-colors hover:bg-indigo-50 disabled:opacity-50 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
                        >
                          {t.resend}
                        </button>
                        <button
                          type="button"
                          onClick={() => void revokeInvitation(invitation)}
                          className="rounded-lg px-3 py-1.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/50"
                        >
                          {t.revoke}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="mt-6 rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
              <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4 dark:border-slate-800">
                <div>
                  <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                    {t.membersTitle}
                  </h2>
                  <p className="mt-0.5 text-xs tabular-nums text-slate-500 dark:text-slate-400">
                    {t.membersCount(members.length)}
                  </p>
                </div>
                <Shield className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
              </div>

              {loading ? (
                <div className="flex justify-center p-10">
                  <Loader2 className="h-5 w-5 animate-spin text-indigo-600" />
                </div>
              ) : members.length ? (
                <ul className="divide-y divide-slate-100 dark:divide-slate-800">
                  {members.map((member) => (
                    <li
                      key={member.user_id}
                      className="flex flex-wrap items-center justify-between gap-3 px-6 py-4"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                          {member.email}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {accessLabel(member.access_level)}
                          {member.functional_roles?.length
                            ? ` · ${member.functional_roles
                                .map(
                                  (item) =>
                                    functionalRoleOptions.find(([key]) => key === item)?.[1] ||
                                    item
                                )
                                .join(', ')}`
                            : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() => setPendingTransferMember(member)}
                            className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-indigo-600 transition-colors hover:border-indigo-200 hover:bg-indigo-50 dark:border-slate-700 dark:text-indigo-400 dark:hover:bg-indigo-950/60"
                          >
                            {t.makeOwner}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void remove(member)}
                          aria-label={`${t.removeTitle} ${member.email}`}
                          title={t.removeTitle}
                          className="rounded-lg p-2 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-6 py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  {t.noMembers}
                </p>
              )}
            </div>

            <p className="mt-4 text-xs leading-relaxed text-slate-500 dark:text-slate-400">{t.footerNote}</p>
          </>
        )}
      </section>

      <Modal
        isOpen={Boolean(pendingTransferMember)}
        onClose={() => {
          if (!saving) setPendingTransferMember(null);
        }}
        title={t.transferModalTitle}
        description={t.transferModalDesc}
        maxWidth="sm"
      >
        <div className="space-y-5">
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            {pendingTransferMember
              ? t.transferConfirmBody(pendingTransferMember.email)
              : ''}
          </p>
          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
            <button
              type="button"
              disabled={saving}
              onClick={() => setPendingTransferMember(null)}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void confirmTransferOwnership()}
              className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{t.confirmTransfer}</span>
            </button>
          </div>
        </div>
      </Modal>
    </main>
  );
}
