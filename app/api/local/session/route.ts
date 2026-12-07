import { randomUUID } from 'node:crypto';
import { json } from '../../../../lib/api-auth';
import {
  hashLanPin,
  isLocalFileModeAllowed,
  isLoopbackRequest,
  readLocalWorkspace,
  resolveLanCaller,
  signLanToken,
  verifyLanPin,
  writeLocalWorkspace,
} from '../../../../lib/local-file-db';
import type { UserRole } from '../../../../lib/types';

function forbidden(msg = 'Mode lokal/WiFi dinonaktifkan pada server cloud ini.') {
  return json({ error: msg }, 403);
}

const VALID_ROLES = new Set<UserRole>(['admin', 'developer', 'viewer']);

export async function GET(request: Request) {
  if (!isLocalFileModeAllowed()) return forbidden();
  const store = await readLocalWorkspace();
  const caller = await resolveLanCaller(request);
  const cutoff = Date.now() - 35_000;

  return json({
    me: caller,
    isHostLoopback: isLoopbackRequest(request),
    collaboration: {
      hasPin: Boolean(store.collaboration.joinPinHash),
      defaultJoinRole: store.collaboration.defaultJoinRole,
      peers: store.collaboration.peers.map((p) => ({
        ...p,
        online: p.isHost || Date.parse(p.lastSeenAt || '') >= cutoff,
      })),
    },
  });
}

export async function POST(request: Request) {
  if (!isLocalFileModeAllowed()) return forbidden();
  let body: {
    action?: unknown;
    displayName?: unknown;
    peerId?: unknown;
    pin?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body JSON tidak valid.' }, 400);
  }

  const action = typeof body.action === 'string' ? body.action : 'join';
  const store = await readLocalWorkspace();
  const now = new Date().toISOString();

  if (action === 'heartbeat') {
    const caller = await resolveLanCaller(request);
    if (caller.peerId === 'lan-guest') {
      return json({ ok: true, me: caller });
    }
    store.collaboration.peers = store.collaboration.peers.map((p) =>
      p.peerId === caller.peerId ? { ...p, lastSeenAt: now } : p
    );
    await writeLocalWorkspace(store);
    return json({ ok: true, me: caller });
  }

  // Host loopback PC automatically receives signed Host Admin token
  if (isLoopbackRequest(request)) {
    const requestedName =
      typeof body.displayName === 'string' && body.displayName.trim()
        ? body.displayName.trim().slice(0, 48)
        : 'Host PC (Admin)';
    let hostPeer = store.collaboration.peers.find((p) => p.peerId === 'host-admin');
    if (!hostPeer) {
      hostPeer = {
        peerId: 'host-admin',
        displayName: requestedName,
        role: 'admin',
        joinedAt: now,
        lastSeenAt: now,
        isHost: true,
      };
      store.collaboration.peers.unshift(hostPeer);
    } else {
      hostPeer = {
        ...hostPeer,
        displayName: typeof body.displayName === 'string' && body.displayName.trim() ? requestedName : hostPeer.displayName,
        lastSeenAt: now,
      };
      store.collaboration.peers = store.collaboration.peers.map((p) =>
        p.peerId === 'host-admin' ? hostPeer! : p
      );
    }
    await writeLocalWorkspace(store);
    const token = await signLanToken({
      peerId: hostPeer.peerId,
      displayName: hostPeer.displayName,
      role: 'admin',
      iat: Date.now(),
    });
    return json({ token, me: hostPeer });
  }

  // Remote WiFi peer joining via LAN
  const pin = typeof body.pin === 'string' ? body.pin : '';
  if (store.collaboration.joinPinHash && !verifyLanPin(pin, store.collaboration.joinPinHash)) {
    return json({ error: 'PIN WiFi LAN salah. Minta PIN dari Host Admin.' }, 401);
  }

  const displayName =
    typeof body.displayName === 'string' && body.displayName.trim()
      ? body.displayName.trim().slice(0, 48)
      : `Rekan-${randomUUID().slice(0, 4).toUpperCase()}`;

  const requestedPeerId =
    typeof body.peerId === 'string' && /^lan-[a-z0-9-]{4,36}$/.test(body.peerId)
      ? body.peerId
      : `lan-${randomUUID().slice(0, 12)}`;

  const existing = store.collaboration.peers.find((p) => p.peerId === requestedPeerId);
  const assignedRole: UserRole = existing
    ? existing.role
    : store.collaboration.defaultJoinRole;

  const peer = {
    peerId: requestedPeerId,
    displayName,
    role: assignedRole,
    joinedAt: existing?.joinedAt || now,
    lastSeenAt: now,
  };

  store.collaboration.peers = existing
    ? store.collaboration.peers.map((p) => (p.peerId === requestedPeerId ? peer : p))
    : [...store.collaboration.peers, peer];

  await writeLocalWorkspace(store);

  const token = await signLanToken({
    peerId: peer.peerId,
    displayName: peer.displayName,
    role: peer.role,
    iat: Date.now(),
  });

  return json({ token, me: peer });
}

export async function PATCH(request: Request) {
  if (!isLocalFileModeAllowed()) return forbidden();
  const caller = await resolveLanCaller(request);
  if (caller.role !== 'admin') {
    return json({ error: 'Hanya Admin yang dapat mengubah role atau pengaturan WiFi LAN.' }, 403);
  }

  let body: {
    targetPeerId?: unknown;
    nextRole?: unknown;
    removePeerId?: unknown;
    defaultJoinRole?: unknown;
    joinPin?: unknown;
  };
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body JSON tidak valid.' }, 400);
  }

  const store = await readLocalWorkspace();

  if (body.defaultJoinRole === 'developer' || body.defaultJoinRole === 'viewer') {
    store.collaboration.defaultJoinRole = body.defaultJoinRole;
  }

  if (typeof body.joinPin === 'string') {
    const cleanPin = body.joinPin.trim();
    if (cleanPin && (cleanPin.length < 4 || cleanPin.length > 16)) {
      return json({ error: 'PIN WiFi harus 4–16 karakter (atau kosongkan untuk tanpa PIN).' }, 400);
    }
    store.collaboration.joinPinHash = cleanPin ? hashLanPin(cleanPin) : '';
    store.collaboration.hasPin = Boolean(cleanPin);
  }

  if (typeof body.targetPeerId === 'string' && VALID_ROLES.has(body.nextRole as UserRole)) {
    if (body.targetPeerId === 'host-admin') {
      return json({ error: 'Role Host Admin utama tidak dapat diturunkan.' }, 400);
    }
    store.collaboration.peers = store.collaboration.peers.map((p) =>
      p.peerId === body.targetPeerId ? { ...p, role: body.nextRole as UserRole } : p
    );
  }

  if (typeof body.removePeerId === 'string') {
    if (body.removePeerId === 'host-admin') {
      return json({ error: 'Host Admin utama tidak dapat dihapus.' }, 400);
    }
    store.collaboration.peers = store.collaboration.peers.filter(
      (p) => p.peerId !== body.removePeerId
    );
  }

  await writeLocalWorkspace(store);
  return json({
    ok: true,
    collaboration: {
      hasPin: Boolean(store.collaboration.joinPinHash),
      defaultJoinRole: store.collaboration.defaultJoinRole,
      peers: store.collaboration.peers,
    },
  });
}
