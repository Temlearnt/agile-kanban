'use client';

import { useCallback, useEffect, useState } from 'react';

export type Lang = 'id' | 'en';

const STORAGE_KEY = 'flowboard.lang';
const CHANGE_EVENT = 'flowboard:lang-change';

export function useLanguage() {
  const [lang, setLangState] = useState<Lang>('id');

  useEffect(() => {
    const syncFromStorage = () => {
      try {
        const stored = window.localStorage.getItem(STORAGE_KEY);
        if (stored === 'en' || stored === 'id') {
          setLangState(stored);
          document.documentElement.lang = stored;
        }
      } catch {
        // Ignore storage errors in restricted contexts
      }
    };

    syncFromStorage();
    window.addEventListener(CHANGE_EVENT, syncFromStorage);
    window.addEventListener('storage', syncFromStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, syncFromStorage);
      window.removeEventListener('storage', syncFromStorage);
    };
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
      document.documentElement.lang = next;
      window.dispatchEvent(new Event(CHANGE_EVENT));
    } catch {
      // Ignore storage errors
    }
  }, []);

  return { lang, setLang } as const;
}
