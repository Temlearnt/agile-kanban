import type { BoardSnapshot } from './types';

export type DesktopConnectionMode = 'online' | 'offline';

export interface DesktopConfig {
  mode: DesktopConnectionMode;
  serverUrl: string;
  autoSync: boolean;
  offlineFallbackCache: boolean;
  lanShare: boolean;
}

export interface DesktopRuntimeInfo {
  isDesktop: boolean;
  engine: string;
  platform: string;
  arch: string;
  version: string;
  dataDir: string;
}

export interface DesktopDailyBackup {
  date: string;
  projectKey: string;
  projectName: string;
  createdAt: string;
  cardCount: number;
  snapshot: BoardSnapshot;
}

interface TauriInvokeWindow extends Window {
  __TAURI_INTERNALS__?: {
    invoke?: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
  };
  __TAURI__?: {
    core?: {
      invoke?: <T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
    };
  };
}

function getTauriInvoke():
  | (<T = unknown>(cmd: string, args?: Record<string, unknown>) => Promise<T>)
  | null {
  if (typeof window === 'undefined') return null;
  const win = window as TauriInvokeWindow;
  if (typeof win.__TAURI_INTERNALS__?.invoke === 'function') {
    return win.__TAURI_INTERNALS__.invoke;
  }
  if (typeof win.__TAURI__?.core?.invoke === 'function') {
    return win.__TAURI__.core.invoke;
  }
  return null;
}

export function isTauriDesktop(): boolean {
  return getTauriInvoke() !== null;
}

async function invokeRust<T>(cmd: string, args?: Record<string, unknown>): Promise<T | null> {
  const fn = getTauriInvoke();
  if (!fn) return null;
  try {
    return await fn<T>(cmd, args);
  } catch {
    return null;
  }
}

export async function desktopGetInfo(): Promise<DesktopRuntimeInfo | null> {
  return invokeRust<DesktopRuntimeInfo>('desktop_get_info');
}

export async function desktopGetConfig(): Promise<DesktopConfig | null> {
  return invokeRust<DesktopConfig>('desktop_get_config');
}

export async function desktopSetConfig(config: DesktopConfig): Promise<DesktopConfig | null> {
  return invokeRust<DesktopConfig>('desktop_set_config', { config });
}

export async function desktopReadWorkspace<T = unknown[]>(): Promise<T | null> {
  return invokeRust<T>('desktop_read_workspace');
}

export async function desktopWriteWorkspace(projects: unknown[]): Promise<boolean> {
  const res = await invokeRust<{ ok?: boolean }>('desktop_write_workspace', { projects });
  return Boolean(res?.ok);
}

export async function desktopWriteDailyBackup(backup: DesktopDailyBackup): Promise<boolean> {
  const res = await invokeRust<{ ok?: boolean }>('desktop_write_daily_backup', { backup });
  return Boolean(res?.ok);
}

export async function desktopListDailyBackups(projectKey: string): Promise<DesktopDailyBackup[]> {
  const res = await invokeRust<DesktopDailyBackup[]>('desktop_list_daily_backups', { projectKey });
  return Array.isArray(res) ? res : [];
}

export async function desktopListLanIps(): Promise<string[]> {
  const res = await invokeRust<string[]>('desktop_list_lan_ips');
  return Array.isArray(res) ? res : [];
}

export async function desktopCheckServerHealth(url: string): Promise<boolean> {
  const res = await invokeRust<boolean>('desktop_check_server_health', { url });
  return Boolean(res);
}
