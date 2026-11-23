'use client';

import { useEffect, useRef, useState } from 'react';

export type LivePeer = {
  userId: string;
  userName: string;
  activeView: string;
  activeTargetId: string;
  lastSeenAt: string;
};

type UseProjectLiveOptions = {
  projectKey: string;
  activeView: 'board' | 'docs' | 'operations' | 'project-tools';
  activeTargetId?: string;
  userName?: string;
  enabled?: boolean;
  getToken: () => Promise<string | null>;
  onBoardRevisionChanged?: (revision: number) => void;
  onDocUpdated?: (docUpdatedAt: string) => void;
};

/**
 * Shared live synchronization + active teammate presence hook backed by /api/live.
 * Uses refs for callbacks so the SSE connection and heartbeat never churn on renders.
 */
export function useProjectLive({
  projectKey,
  activeView,
  activeTargetId = '',
  userName = '',
  enabled = true,
  getToken,
  onBoardRevisionChanged,
  onDocUpdated,
}: UseProjectLiveOptions) {
  const [peers, setPeers] = useState<LivePeer[]>([]);
  const [connected, setConnected] = useState(false);

  const getTokenRef = useRef(getToken);
  const onBoardRef = useRef(onBoardRevisionChanged);
  const onDocRef = useRef(onDocUpdated);
  const userNameRef = useRef(userName);

  useEffect(() => {
    getTokenRef.current = getToken;
    onBoardRef.current = onBoardRevisionChanged;
    onDocRef.current = onDocUpdated;
    userNameRef.current = userName;
  });

  useEffect(() => {
    if (!enabled || !projectKey) {
      return;
    }

    let stopped = false;
    let controller: AbortController | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let lastRevision: number | null = null;
    let lastDocUpdated = '';

    const sendHeartbeat = async () => {
      if (stopped || (typeof document !== 'undefined' && document.hidden)) return;
      try {
        const token = await getTokenRef.current();
        if (!token || stopped) return;
        const response = await fetch('/api/live', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            project: projectKey,
            activeView,
            activeTargetId,
            userName: userNameRef.current,
          }),
          cache: 'no-store',
        });
        if (!response.ok || stopped) return;
        const body = (await response.json()) as { peers?: LivePeer[] };
        if (Array.isArray(body.peers) && !stopped) {
          setPeers(body.peers);
        }
      } catch {
        // transient network failure — next heartbeat will retry
      }
    };

    const connectStream = async () => {
      if (stopped) return;
      if (typeof document !== 'undefined' && document.hidden) {
        retryTimer = setTimeout(() => void connectStream(), 5000);
        return;
      }
      controller = new AbortController();
      try {
        const token = await getTokenRef.current();
        if (!token || stopped) {
          retryTimer = setTimeout(() => void connectStream(), 5000);
          return;
        }
        const response = await fetch(`/api/live?project=${encodeURIComponent(projectKey)}`, {
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
          signal: controller.signal,
        });
        if (!response.ok || !response.body) throw new Error('Live stream unavailable');
        if (!stopped) setConnected(true);

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!stopped) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const blocks = buffer.split('\n\n');
          buffer = blocks.pop() || '';
          for (const block of blocks) {
            const event = block.match(/^event: (.+)$/m)?.[1];
            const raw = block.match(/^data: (.+)$/m)?.[1];
            if (event !== 'state' || !raw) continue;
            try {
              const payload = JSON.parse(raw) as {
                boardRevision?: number;
                docUpdatedAt?: string;
                presence?: LivePeer[];
              };
              if (Array.isArray(payload.presence)) {
                setPeers(payload.presence);
              }
              if (typeof payload.boardRevision === 'number') {
                if (lastRevision !== null && payload.boardRevision > lastRevision) {
                  onBoardRef.current?.(payload.boardRevision);
                }
                lastRevision = payload.boardRevision;
              }
              if (typeof payload.docUpdatedAt === 'string' && payload.docUpdatedAt) {
                if (lastDocUpdated && payload.docUpdatedAt !== lastDocUpdated) {
                  onDocRef.current?.(payload.docUpdatedAt);
                }
                lastDocUpdated = payload.docUpdatedAt;
              }
            } catch {
              // ignore incomplete SSE frame
            }
          }
        }
      } catch {
        if (!stopped) setConnected(false);
      }
      if (!stopped) {
        retryTimer = setTimeout(() => void connectStream(), 5000);
      }
    };

    const handleVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        void sendHeartbeat();
      }
    };

    void sendHeartbeat();
    void connectStream();
    const hbInterval = setInterval(() => void sendHeartbeat(), 15_000);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibility);
    }

    return () => {
      stopped = true;
      setConnected(false);
      controller?.abort();
      if (retryTimer) clearTimeout(retryTimer);
      clearInterval(hbInterval);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibility);
      }
    };
  }, [projectKey, activeView, activeTargetId, enabled]);

  return { peers, connected };
}
