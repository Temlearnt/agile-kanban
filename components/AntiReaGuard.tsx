'use client';

import { useEffect } from 'react';

const ALLOWED_SELECTOR =
  'input, textarea, select, code, pre, [contenteditable="true"], [data-allow-copy="true"]';

const ATTRIBUTION_NOTICE =
  'FlowBoard — Copyright (c) 2026 Putu Sutha Satyawan (@Temlearnt) · MIT License · https://github.com/Temlearnt/agile-kanban';

function isAllowedTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(target.closest(ALLOWED_SELECTOR));
}

export function AntiReaGuard() {
  useEffect(() => {
    const marker = '__flowboardAntiReaInitialized';
    const win = window as unknown as Record<string, boolean>;
    if (!win[marker]) {
      win[marker] = true;
      console.info(
        '%cFlowBoard · Anti-REA Protected',
        'color:#5B55EA;font-weight:700;font-size:13px;',
        'Copyright (c) 2026 Putu Sutha Satyawan (@Temlearnt) — MIT License. Automated scraping and reverse engineering are prohibited.'
      );
    }

    const handleContextMenu = (event: MouseEvent) => {
      if (isAllowedTarget(event.target)) return;
      event.preventDefault();
    };

    const handleCopyOrCut = (event: ClipboardEvent) => {
      if (isAllowedTarget(event.target)) return;
      const selection = window.getSelection()?.toString() || '';
      if (!selection.trim()) return;
      event.preventDefault();
      event.clipboardData?.setData('text/plain', ATTRIBUTION_NOTICE);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      const ctrlOrMeta = event.ctrlKey || event.metaKey;

      const isDevToolsShortcut =
        event.key === 'F12' ||
        (ctrlOrMeta && event.shiftKey && (key === 'i' || key === 'j' || key === 'c'));

      const isSourceOrSaveShortcut =
        ctrlOrMeta && !event.shiftKey && !event.altKey && (key === 'u' || key === 's');

      if (isDevToolsShortcut || isSourceOrSaveShortcut) {
        event.preventDefault();
      }
    };

    const handleDragStart = (event: DragEvent) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      // Preserve Kanban board drag-and-drop cards & handles
      if (target.closest('[draggable="true"]')) return;
      if (target.tagName === 'IMG') {
        event.preventDefault();
      }
    };

    document.addEventListener('contextmenu', handleContextMenu);
    document.addEventListener('copy', handleCopyOrCut);
    document.addEventListener('cut', handleCopyOrCut);
    document.addEventListener('keydown', handleKeyDown);
    document.addEventListener('dragstart', handleDragStart);

    return () => {
      document.removeEventListener('contextmenu', handleContextMenu);
      document.removeEventListener('copy', handleCopyOrCut);
      document.removeEventListener('cut', handleCopyOrCut);
      document.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('dragstart', handleDragStart);
    };
  }, []);

  return null;
}
