'use client';

import { ChangeEvent, FormEvent, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ImagePlus,
  Loader2,
  MessageSquareText,
  Paperclip,
  Send,
  X,
} from 'lucide-react';
import { useLanguage } from '../lib/i18n';
import { neon } from '../lib/neon';

type Category = 'bug' | 'suggestion' | 'other';

const COPY = {
  id: {
    triggerLabel: 'Kirim masukan atau laporkan masalah',
    triggerText: 'Masukan',
    title: 'Kirim masukan',
    subtitle: 'Laporkan kendala atau beri tahu kami apa yang bisa dibuat lebih baik.',
    close: 'Tutup',
    sentTitle: 'Terima kasih atas masukannya',
    sentDesc:
      'Laporan Anda sudah tersimpan. Masukan ini membantu kami menelusuri masalah dan meningkatkan pengalaman FlowBoard.',
    done: 'Selesai',
    typeLabel: 'Jenis masukan',
    typeBug: 'Temuan error',
    typeSuggestion: 'Saran fitur',
    typeOther: 'Lainnya',
    senderLabel: 'Dikirim sebagai',
    titleLabel: 'Judul',
    titlePlaceholderBug: 'Contoh: Kartu tidak bisa dipindahkan',
    titlePlaceholderOther: 'Ringkas masukan Anda',
    descLabelBug: 'Ceritakan kendalanya',
    descLabelOther: 'Detail masukan',
    descPlaceholderBug:
      'Apa yang Anda lakukan, apa yang terjadi, dan apa yang seharusnya terjadi?',
    descPlaceholderOther: 'Ceritakan konteksnya agar kami memahami kebutuhan Anda.',
    attachTitle: 'Lampirkan tangkapan layar atau file',
    attachHint: 'PNG, JPG, WEBP, PDF, atau TXT · maksimal 3 MB',
    chooseFile: 'Pilih file',
    removeFile: 'Hapus lampiran',
    autoNote:
      'Alamat halaman dan informasi browser dilampirkan otomatis agar kami lebih mudah menelusuri penyebabnya. Pastikan file tidak berisi kata sandi atau data sensitif.',
    cancel: 'Batal',
    sending: 'Mengirim...',
    send: 'Kirim masukan',
    errFileSize: 'Ukuran lampiran maksimal 3 MB.',
    errNotConfigured: 'Layanan masukan belum dikonfigurasi.',
    errSession: 'Sesi Anda berakhir. Masuk kembali untuk mengirim masukan.',
    errFailed: 'Masukan gagal dikirim. Coba lagi.',
  },
  en: {
    triggerLabel: 'Send feedback or report an issue',
    triggerText: 'Feedback',
    title: 'Send feedback',
    subtitle: 'Report an issue or let us know what we can improve in FlowBoard.',
    close: 'Close',
    sentTitle: 'Thanks for your feedback',
    sentDesc:
      'Your report has been saved. Feedback like this helps us investigate issues and improve FlowBoard.',
    done: 'Done',
    typeLabel: 'Feedback type',
    typeBug: 'Bug report',
    typeSuggestion: 'Feature suggestion',
    typeOther: 'Other',
    senderLabel: 'Submitted as',
    titleLabel: 'Title',
    titlePlaceholderBug: 'Example: Card cannot be moved across columns',
    titlePlaceholderOther: 'Summarize your feedback',
    descLabelBug: 'Describe the issue',
    descLabelOther: 'Feedback details',
    descPlaceholderBug:
      'What did you do, what happened, and what did you expect to happen?',
    descPlaceholderOther: 'Share context so we can understand your workflow needs.',
    attachTitle: 'Attach a screenshot or file',
    attachHint: 'PNG, JPG, WEBP, PDF, or TXT · max 3 MB',
    chooseFile: 'Choose file',
    removeFile: 'Remove attachment',
    autoNote:
      'Current page URL and browser info are attached automatically to help diagnose issues. Make sure files do not contain passwords or sensitive secrets.',
    cancel: 'Cancel',
    sending: 'Sending...',
    send: 'Send feedback',
    errFileSize: 'Maximum attachment size is 3 MB.',
    errNotConfigured: 'Feedback service is not configured.',
    errSession: 'Your session expired. Sign in again to submit feedback.',
    errFailed: 'Failed to send feedback. Please try again.',
  },
} as const;

export function FeedbackWidget() {
  const { lang } = useLanguage();
  const t = COPY[lang];

  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [category, setCategory] = useState<Category>('bug');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  useEffect(() => {
    let active = true;
    if (!neon) return;
    void neon.auth.getSession().then(({ data }) => {
      if (active) setEmail(data.session?.user.email || '');
    });
    const {
      data: { subscription },
    } = neon.auth.onAuthStateChange((_event, session) => {
      if (active) setEmail(session?.user.email || '');
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busy) setOpen(false);
    };
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, busy]);

  const selectFile = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] || null;
    setError('');
    if (selected && selected.size > 3 * 1024 * 1024) {
      setFile(null);
      event.target.value = '';
      setError(t.errFileSize);
      return;
    }
    setFile(selected);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError('');
    if (!neon) {
      setError(t.errNotConfigured);
      return;
    }
    setBusy(true);
    try {
      const {
        data: { session },
        error: sessionError,
      } = await neon.auth.getSession();
      if (sessionError || !session) throw new Error(t.errSession);
      const form = new FormData();
      form.set('category', category);
      form.set('title', title);
      form.set('description', description);
      form.set('pageUrl', window.location.href);
      form.set('userAgent', navigator.userAgent);
      if (file) form.set('attachment', file);
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
        body: form,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || t.errFailed);
      setSent(true);
      setTitle('');
      setDescription('');
      setFile(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.errFailed);
    } finally {
      setBusy(false);
    }
  };

  if (!email) return null;

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          setSent(false);
          setError('');
        }}
        className="fixed bottom-5 right-5 z-40 inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-slate-800 bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white shadow-lg shadow-slate-900/15 transition hover:-translate-y-0.5 hover:bg-indigo-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:ring-offset-2"
        aria-label={t.triggerLabel}
      >
        <MessageSquareText className="h-4 w-4" />
        <span>{t.triggerText}</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-[60] flex items-end justify-center bg-slate-950/50 p-0 backdrop-blur-[2px] sm:items-center sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !busy) setOpen(false);
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="feedback-title"
            className="flex max-h-[min(90dvh,820px)] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-slate-200 bg-white shadow-2xl sm:rounded-2xl"
          >
            <header className="flex shrink-0 items-start justify-between border-b border-slate-100 px-5 py-4 sm:px-6 sm:py-5">
              <div>
                <h2
                  id="feedback-title"
                  className="font-display text-lg font-semibold text-slate-900"
                >
                  {t.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  {t.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                disabled={busy}
                aria-label={t.close}
                className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 disabled:opacity-40"
              >
                <X className="h-4 w-4" />
              </button>
            </header>

            {sent ? (
              <div className="overflow-y-auto px-6 py-12 text-center">
                <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-6 w-6" />
                </span>
                <h3 className="mt-4 font-display text-base font-semibold text-slate-900">
                  {t.sentTitle}
                </h3>
                <p className="mx-auto mt-2 max-w-sm text-xs leading-relaxed text-slate-500">
                  {t.sentDesc}
                </p>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="mt-6 rounded-lg bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700"
                >
                  {t.done}
                </button>
              </div>
            ) : (
              <form
                onSubmit={submit}
                className="flex min-h-0 flex-col overflow-hidden"
              >
                <div className="min-h-0 space-y-4 overflow-y-auto overscroll-contain px-5 py-5 sm:px-6">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="text-xs font-semibold text-slate-700">
                      {t.typeLabel}
                      <select
                        value={category}
                        onChange={(event) =>
                          setCategory(event.target.value as Category)
                        }
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-xs font-normal text-slate-900 outline-none transition focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100"
                      >
                        <option value="bug">{t.typeBug}</option>
                        <option value="suggestion">{t.typeSuggestion}</option>
                        <option value="other">{t.typeOther}</option>
                      </select>
                    </label>
                    <label className="text-xs font-semibold text-slate-700">
                      {t.senderLabel}
                      <input
                        readOnly
                        value={email}
                        className="mt-1.5 w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-normal text-slate-500"
                      />
                    </label>
                  </div>

                  <label className="block text-xs font-semibold text-slate-700">
                    {t.titleLabel}
                    <input
                      required
                      minLength={4}
                      maxLength={120}
                      value={title}
                      onChange={(event) => setTitle(event.target.value)}
                      placeholder={
                        category === 'bug'
                          ? t.titlePlaceholderBug
                          : t.titlePlaceholderOther
                      }
                      className="mt-1.5 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-normal text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100"
                    />
                  </label>

                  <label className="block text-xs font-semibold text-slate-700">
                    {category === 'bug' ? t.descLabelBug : t.descLabelOther}
                    <textarea
                      required
                      minLength={10}
                      maxLength={5000}
                      rows={4}
                      value={description}
                      onChange={(event) => setDescription(event.target.value)}
                      placeholder={
                        category === 'bug'
                          ? t.descPlaceholderBug
                          : t.descPlaceholderOther
                      }
                      className="mt-1.5 w-full resize-y rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-normal leading-relaxed text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100"
                    />
                    <span className="mt-1 block text-right font-mono text-[11px] font-normal tabular-nums text-slate-400">
                      {description.length}/5000
                    </span>
                  </label>

                  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-3.5">
                    <label className="flex cursor-pointer items-center gap-3">
                      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-indigo-600">
                        <ImagePlus className="h-4 w-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold text-slate-700">
                          {t.attachTitle}
                        </span>
                        <span className="mt-0.5 block text-[11px] text-slate-500">
                          {t.attachHint}
                        </span>
                      </span>
                      <span className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600">
                        {t.chooseFile}
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,application/pdf,text/plain"
                        onChange={selectFile}
                        className="sr-only"
                      />
                    </label>
                    {file && (
                      <div className="mt-3 flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2">
                        <span className="flex min-w-0 items-center gap-2 text-xs text-slate-600">
                          <Paperclip className="h-3.5 w-3.5 shrink-0 text-indigo-500" />
                          <span className="truncate">{file.name}</span>
                          <span className="shrink-0 font-mono tabular-nums text-slate-400">
                            {(file.size / 1024 / 1024).toFixed(1)} MB
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setFile(null)}
                          aria-label={t.removeFile}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <p className="text-[11px] leading-relaxed text-slate-400">
                    {t.autoNote}
                  </p>
                  {error && (
                    <p
                      role="alert"
                      className="rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700"
                    >
                      {error}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 justify-end gap-2 border-t border-slate-100 bg-white px-5 py-4 sm:px-6">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setOpen(false)}
                    className="rounded-lg px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {busy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    {busy ? t.sending : t.send}
                  </button>
                </div>
              </form>
            )}
          </section>
        </div>
      )}
    </>
  );
}
