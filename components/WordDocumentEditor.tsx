'use client';

import { Fragment, useMemo, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDown,
  ArrowUp,
  Bold,
  Check,
  CheckSquare,
  Code,
  Copy,
  Download,
  FileText,
  Heading1,
  Heading2,
  Heading3,
  Image as ImageIcon,
  Italic,
  KanbanSquare,
  Link2,
  List,
  ListOrdered,
  Minus,
  Plus,
  Printer,
  Quote,
  Table2,
  Trash2,
  Underline,
} from 'lucide-react';
import { validateSafeImageSource } from '../lib/ux-helpers.mjs';

type BlockType =
  | 'h1'
  | 'h2'
  | 'h3'
  | 'paragraph'
  | 'bullet'
  | 'numbered'
  | 'checklist'
  | 'quote'
  | 'table'
  | 'image'
  | 'divider';

type DocBlock = {
  id: string;
  type: BlockType;
  text: string;
  checked?: boolean;
  align?: 'left' | 'center' | 'right';
  rows?: string[][];
  url?: string;
};

const COPY = {
  id: {
    modeWord: 'Halaman Word (Visual)',
    modeMarkdown: 'Sumber Markdown',
    insertTemplate: 'Isi Template Peran',
    exportWord: 'Unduh Word (.doc)',
    exportMd: 'Unduh .md',
    printPdf: 'Cetak / PDF',
    copyAll: 'Salin',
    copied: 'Tersalin',
    blockStyle: 'Gaya Paragraf',
    optParagraph: 'Teks Normal',
    optH1: 'Heading 1',
    optH2: 'Heading 2',
    optH3: 'Heading 3',
    optBullet: 'Daftar Poin',
    optNumbered: 'Daftar Nomor',
    optChecklist: 'Checklist QA',
    optQuote: 'Kutipan',
    addParagraph: 'Paragraf',
    addChecklist: 'Checklist',
    addTable: 'Tabel 3×3',
    addImage: 'Gambar',
    addDivider: 'Garis Pemisah',
    addLink: 'Sisipkan Link',
    imageUrlPlaceholder: 'Tempel URL gambar HTTPS (https://...) atau unggah file',
    imageUploadBtn: 'Unggah PNG/JPG/WEBP',
    imageCaptionPlaceholder: 'Keterangan gambar / caption (opsional)…',
    imageInvalidHint: 'Gunakan URL HTTPS valid atau file PNG/JPG/WEBP maksimal 1,5 MB.',
    addRow: '+ Baris',
    addCol: '+ Kolom',
    moveUp: 'Naik',
    moveDown: 'Turun',
    deleteBlock: 'Hapus blok',
    emptyPage: 'Klik tombol di bawah atau pilih "Isi Template Peran" untuk mulai menulis.',
    placeholderLine: 'Ketik teks di sini… (Enter untuk baris baru)',
    wordsLabel: 'Kata',
    charsLabel: 'Karakter',
    readLabel: 'Estimasi baca',
    minUnit: 'mnt',
    docFooterHint: 'Dokumen disimpan aman sebagai versi terstruktur & dapat diunduh ke Microsoft Word (.doc).',
    convertBlock: 'Jadikan kartu Kanban',
    slashTitle: 'Ubah tipe blok (atau lanjut ketik)',
    slashHint: 'Ketik "/" di awal baris untuk ubah blok cepat',
  },
  en: {
    modeWord: 'Word Page (Visual)',
    modeMarkdown: 'Markdown Source',
    insertTemplate: 'Insert Role Template',
    exportWord: 'Download Word (.doc)',
    exportMd: 'Download .md',
    printPdf: 'Print / PDF',
    copyAll: 'Copy',
    copied: 'Copied',
    blockStyle: 'Paragraph Style',
    optParagraph: 'Normal Text',
    optH1: 'Heading 1',
    optH2: 'Heading 2',
    optH3: 'Heading 3',
    optBullet: 'Bullet List',
    optNumbered: 'Numbered List',
    optChecklist: 'QA Checklist',
    optQuote: 'Blockquote',
    addParagraph: 'Paragraph',
    addChecklist: 'Checklist',
    addTable: 'Table 3×3',
    addImage: 'Image',
    addDivider: 'Divider',
    addLink: 'Insert Link',
    imageUrlPlaceholder: 'Paste HTTPS image URL (https://...) or upload a file',
    imageUploadBtn: 'Upload PNG/JPG/WEBP',
    imageCaptionPlaceholder: 'Image caption / alt text (optional)…',
    imageInvalidHint: 'Use a valid HTTPS URL or PNG/JPG/WEBP file up to 1.5 MB.',
    addRow: '+ Row',
    addCol: '+ Column',
    moveUp: 'Move up',
    moveDown: 'Move down',
    deleteBlock: 'Delete block',
    emptyPage: 'Click a button below or "Insert Role Template" to start writing.',
    placeholderLine: 'Type here… or type "/" for blocks (Enter for new line)',
    wordsLabel: 'Words',
    charsLabel: 'Characters',
    readLabel: 'Read time',
    minUnit: 'min',
    docFooterHint: 'Documents save with version tracking and export cleanly to Microsoft Word (.doc).',
    convertBlock: 'Convert to Kanban task',
    slashTitle: 'Switch block type',
    slashHint: 'Type "/" on an empty line to insert blocks quickly',
  },
} as const;

function markdownToBlocks(markdown: string): DocBlock[] {
  const lines = markdown.split(/\r?\n/);
  const blocks: DocBlock[] = [];
  const nextBlockId = () => `blk_${blocks.length + 1}`;
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.trimEnd();

    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Markdown Table
    if (line.trim().startsWith('|') && line.trim().endsWith('|')) {
      const tableLines: string[] = [];
      while (
        i < lines.length &&
        lines[i].trim().startsWith('|') &&
        lines[i].trim().endsWith('|')
      ) {
        tableLines.push(lines[i].trim());
        i += 1;
      }
      const parsedRows = tableLines
        .filter((row) => !/^\|[\s:|-]+\|$/.test(row))
        .map((row) =>
          row
            .slice(1, -1)
            .split('|')
            .map((cell) => cell.trim())
        );
      if (parsedRows.length > 0) {
        blocks.push({ id: nextBlockId(), type: 'table', text: '', rows: parsedRows });
      }
      continue;
    }

    const imgMatch = line.trim().match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
    if (imgMatch) {
      blocks.push({
        id: nextBlockId(),
        type: 'image',
        text: imgMatch[1] || '',
        url: imgMatch[2] || '',
      });
    } else if (/^---+$/.test(line.trim())) {
      blocks.push({ id: nextBlockId(), type: 'divider', text: '' });
    } else if (line.startsWith('### ')) {
      blocks.push({ id: nextBlockId(), type: 'h3', text: line.slice(4) });
    } else if (line.startsWith('## ')) {
      blocks.push({ id: nextBlockId(), type: 'h2', text: line.slice(3) });
    } else if (line.startsWith('# ')) {
      blocks.push({ id: nextBlockId(), type: 'h1', text: line.slice(2) });
    } else if (line.startsWith('- [x] ') || line.startsWith('- [X] ')) {
      blocks.push({
        id: nextBlockId(),
        type: 'checklist',
        text: line.slice(6),
        checked: true,
      });
    } else if (line.startsWith('- [ ] ')) {
      blocks.push({
        id: nextBlockId(),
        type: 'checklist',
        text: line.slice(6),
        checked: false,
      });
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      blocks.push({ id: nextBlockId(), type: 'bullet', text: line.slice(2) });
    } else if (/^\d+\.\s+/.test(line)) {
      blocks.push({
        id: nextBlockId(),
        type: 'numbered',
        text: line.replace(/^\d+\.\s+/, ''),
      });
    } else if (line.startsWith('> ')) {
      blocks.push({ id: nextBlockId(), type: 'quote', text: line.slice(2) });
    } else {
      blocks.push({ id: nextBlockId(), type: 'paragraph', text: line });
    }
    i += 1;
  }

  return blocks.length > 0
    ? blocks
    : [{ id: 'blk_1', type: 'paragraph', text: '' }];
}

function blocksToMarkdown(blocks: DocBlock[]): string {
  let numSeq = 0;
  return blocks
    .map((b) => {
      if (b.type !== 'numbered') numSeq = 0;
      switch (b.type) {
        case 'h1':
          return `# ${b.text}`;
        case 'h2':
          return `## ${b.text}`;
        case 'h3':
          return `### ${b.text}`;
        case 'bullet':
          return `- ${b.text}`;
        case 'numbered':
          numSeq += 1;
          return `${numSeq}. ${b.text}`;
        case 'checklist':
          return `- [${b.checked ? 'x' : ' '}] ${b.text}`;
        case 'quote':
          return `> ${b.text}`;
        case 'divider':
          return '---';
        case 'image': {
          const safeAlt = (b.text || 'image').replace(/[\[\]\r\n]/g, '');
          const safeUrl = (b.url || '').trim();
          return `![${safeAlt}](${safeUrl})`;
        }
        case 'table': {
          const rows = b.rows || [['Kolom 1', 'Kolom 2'], ['', '']];
          const cols = Math.max(1, rows[0]?.length || 2);
          const header = `| ${rows[0].join(' | ')} |`;
          const sep = `| ${Array.from({ length: cols }, () => '---').join(' | ')} |`;
          const body = rows.slice(1).map((r) => `| ${r.join(' | ')} |`);
          return [header, sep, ...body].join('\n');
        }
        default:
          return b.text;
      }
    })
    .join('\n\n');
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function inlineFormatSafeHtml(raw: string): string {
  let escaped = escapeHtml(raw);
  escaped = escaped.replace(
    /\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
    '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>'
  );
  escaped = escaped.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  escaped = escaped.replace(/\*(.+?)\*/g, '<em>$1</em>');
  escaped = escaped.replace(/__(.+?)__/g, '<u>$1</u>');
  escaped = escaped.replace(/`(.+?)`/g, '<code>$1</code>');
  return escaped;
}

export type EmbeddedCardRef = {
  id: string;
  title: string;
  columnName?: string;
  priority?: string;
};

// Safe React JSX inline formatter supporting [[CARD:<id>]] live embeds & safe HTTP(S) links
function InlineTextPreview({
  text,
  cards = [],
}: {
  text: string;
  cards?: EmbeddedCardRef[];
}) {
  const parts = text.split(
    /(\[\[CARD:[^\]]+\]\]|\[[^\]]+\]\(https?:\/\/[^)\s]+\)|\*\*[^*]+\*\*|\*[^*]+\*|__[^_]+__|`[^`]+`)/g
  );
  return (
    <>
      {parts.map((part, idx) => {
        if (part.startsWith('[[CARD:') && part.endsWith(']]')) {
          const refKey = part.slice(7, -2).trim();
          const found = cards.find(
            (c) => c.id === refKey || c.id.toLowerCase() === refKey.toLowerCase()
          );
          return (
            <span
              key={idx}
              className="mx-0.5 inline-flex items-center gap-1.5 rounded-md border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-800 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-200"
            >
              <KanbanSquare className="h-3 w-3 shrink-0" />
              <span>{found ? found.title : refKey}</span>
              {found?.columnName && (
                <span className="font-mono text-[10px] opacity-75">· {found.columnName}</span>
              )}
            </span>
          );
        }
        const linkMatch = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
        if (linkMatch) {
          return (
            <a
              key={idx}
              href={linkMatch[2]}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="font-medium text-indigo-600 underline underline-offset-2 hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
            >
              {linkMatch[1]}
            </a>
          );
        }
        if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
          return (
            <strong key={idx} className="font-semibold text-slate-950 dark:text-white">
              {part.slice(2, -2)}
            </strong>
          );
        }
        if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
          return (
            <em key={idx} className="italic">
              {part.slice(1, -1)}
            </em>
          );
        }
        if (part.startsWith('__') && part.endsWith('__') && part.length > 4) {
          return (
            <u key={idx} className="underline underline-offset-2">
              {part.slice(2, -2)}
            </u>
          );
        }
        if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
          return (
            <code
              key={idx}
              className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[0.9em] text-indigo-700 dark:bg-slate-800 dark:text-indigo-300"
            >
              {part.slice(1, -1)}
            </code>
          );
        }
        return <Fragment key={idx}>{part}</Fragment>;
      })}
    </>
  );
}

export function WordDocumentEditor({
  title,
  docTypeLabel,
  status,
  version,
  content,
  onChangeContent,
  onInsertTemplate,
  onConvertBlockToCard,
  onSave,
  cards = [],
  lang,
}: {
  title: string;
  docTypeLabel: string;
  status: string;
  version: number;
  content: string;
  onChangeContent: (next: string) => void;
  onInsertTemplate: () => void;
  onConvertBlockToCard?: (text: string) => void;
  onSave?: () => void;
  cards?: EmbeddedCardRef[];
  lang: 'id' | 'en';
}) {
  const t = COPY[lang];
  const [mode, setMode] = useState<'word' | 'markdown'>('word');
  const [focusedBlockId, setFocusedBlockId] = useState<string | null>(null);
  const [slashIndex, setSlashIndex] = useState(0);
  const [slashDismissedId, setSlashDismissedId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const blocks = useMemo(() => markdownToBlocks(content), [content]);
  const activeBlock =
    blocks.find((b) => b.id === focusedBlockId) || blocks[0] || null;

  const slashOptions = useMemo(
    () =>
      [
        { type: 'paragraph' as const, label: t.optParagraph },
        { type: 'h1' as const, label: t.optH1 },
        { type: 'h2' as const, label: t.optH2 },
        { type: 'h3' as const, label: t.optH3 },
        { type: 'bullet' as const, label: t.optBullet },
        { type: 'numbered' as const, label: t.optNumbered },
        { type: 'checklist' as const, label: t.optChecklist },
        { type: 'quote' as const, label: t.optQuote },
        { type: 'table' as const, label: t.addTable },
        { type: 'image' as const, label: t.addImage },
        { type: 'divider' as const, label: t.addDivider },
      ],
    [t]
  );

  const stats = useMemo(() => {
    const trimmed = content.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const chars = content.length;
    const mins = Math.max(1, Math.ceil(words / 200));
    return { words, chars, mins };
  }, [content]);

  const commitBlocks = (next: DocBlock[]) => {
    onChangeContent(blocksToMarkdown(next));
  };

  const updateBlock = (id: string, patch: Partial<DocBlock>) => {
    const next = blocks.map((b) => (b.id === id ? { ...b, ...patch } : b));
    commitBlocks(next);
  };

  const applySlashBlockType = (blockId: string, nextType: BlockType) => {
    const next = blocks.map((b) => {
      if (b.id !== blockId) return b;
      if (nextType === 'table') {
        return {
          ...b,
          type: 'table' as const,
          text: '',
          rows: [
            ['Item / Fitur', 'PIC / Peran', 'Status'],
            ['Contoh 1', 'PM / BA', 'Draft'],
            ['Contoh 2', 'QA', 'Review'],
          ],
        };
      }
      if (nextType === 'image') {
        return { ...b, type: 'image' as const, text: 'Screenshot / Mockup', url: '' };
      }
      if (nextType === 'divider') {
        return { ...b, type: 'divider' as const, text: '' };
      }
      return {
        ...b,
        type: nextType,
        text: '',
        ...(nextType === 'checklist' ? { checked: false } : {}),
      };
    });
    commitBlocks(next);
    setSlashDismissedId(null);
    setSlashIndex(0);
  };

  const addBlockAfter = (type: BlockType, afterId?: string) => {
    const idx = afterId ? blocks.findIndex((b) => b.id === afterId) : blocks.length - 1;
    const insertAt = idx >= 0 ? idx + 1 : blocks.length;
    const newBlock: DocBlock = {
      id: `blk_${insertAt + 1}`,
      type,
      text: type === 'image' ? 'Screenshot / Mockup' : '',
      ...(type === 'image' ? { url: '' } : {}),
      ...(type === 'checklist' ? { checked: false } : {}),
      ...(type === 'table'
        ? {
            rows: [
              ['Item / Fitur', 'PIC / Peran', 'Status'],
              ['Contoh 1', 'PM / BA', 'Draft'],
              ['Contoh 2', 'QA', 'Review'],
            ],
          }
        : {}),
    };
    const next = [...blocks];
    next.splice(insertAt, 0, newBlock);
    commitBlocks(next);
    setSlashDismissedId(null);
    setFocusedBlockId(newBlock.id);
  };

  const removeBlock = (id: string) => {
    if (blocks.length <= 1) {
      commitBlocks([{ id: blocks[0].id, type: 'paragraph', text: '' }]);
      return;
    }
    commitBlocks(blocks.filter((b) => b.id !== id));
    setFocusedBlockId(null);
  };

  const moveBlock = (id: string, dir: -1 | 1) => {
    const idx = blocks.findIndex((b) => b.id === id);
    const nextIdx = idx + dir;
    if (idx < 0 || nextIdx < 0 || nextIdx >= blocks.length) return;
    const copy = [...blocks];
    const [item] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, item);
    commitBlocks(copy);
  };

  const toggleInlineMarker = (marker: '**' | '*' | '__' | '`') => {
    if (
      !activeBlock ||
      activeBlock.type === 'table' ||
      activeBlock.type === 'divider' ||
      activeBlock.type === 'image'
    ) {
      return;
    }
    const current = activeBlock.text;
    if (current.startsWith(marker) && current.endsWith(marker) && current.length >= marker.length * 2) {
      updateBlock(activeBlock.id, {
        text: current.slice(marker.length, current.length - marker.length),
      });
    } else {
      updateBlock(activeBlock.id, {
        text: `${marker}${current || 'teks'}${marker}`,
      });
    }
  };

  const insertLinkInline = () => {
    if (
      !activeBlock ||
      activeBlock.type === 'table' ||
      activeBlock.type === 'divider' ||
      activeBlock.type === 'image'
    ) {
      return;
    }
    const current = activeBlock.text.trim();
    const snippet = current ? `${current} [Tautan](https://example.com)` : '[Tautan](https://example.com)';
    updateBlock(activeBlock.id, { text: snippet });
  };

  const exportAsWordDoc = () => {
    const bodyHtml = blocks
      .map((b) => {
        const alignStyle = b.align ? ` style="text-align:${b.align}"` : '';
        switch (b.type) {
          case 'h1':
            return `<h1${alignStyle}>${inlineFormatSafeHtml(b.text)}</h1>`;
          case 'h2':
            return `<h2${alignStyle}>${inlineFormatSafeHtml(b.text)}</h2>`;
          case 'h3':
            return `<h3${alignStyle}>${inlineFormatSafeHtml(b.text)}</h3>`;
          case 'bullet':
            return `<ul><li>${inlineFormatSafeHtml(b.text)}</li></ul>`;
          case 'numbered':
            return `<ol><li>${inlineFormatSafeHtml(b.text)}</li></ol>`;
          case 'checklist':
            return `<p>${b.checked ? '☑' : '☐'} ${inlineFormatSafeHtml(b.text)}</p>`;
          case 'quote':
            return `<blockquote>${inlineFormatSafeHtml(b.text)}</blockquote>`;
          case 'divider':
            return '<hr />';
          case 'image': {
            const safeImg = validateSafeImageSource(b.url || '');
            if (!safeImg) {
              return `<p${alignStyle}><em>[${escapeHtml(b.text || 'Image')}]</em></p>`;
            }
            const safeUrl = escapeHtml(safeImg);
            const safeCap = escapeHtml(b.text || '');
            return `<figure style="margin:14px 0;text-align:${b.align || 'left'};"><img src="${safeUrl}" alt="${safeCap}" style="max-width:100%;height:auto;border:1px solid #cbd5e1;" />${
              safeCap ? `<figcaption style="font-size:9pt;color:#64748b;margin-top:4px;">${safeCap}</figcaption>` : ''
            }</figure>`;
          }
          case 'table': {
            const rows = b.rows || [];
            const rowsHtml = rows
              .map(
                (r, rIdx) =>
                  `<tr>${r
                    .map((cell) =>
                      rIdx === 0
                        ? `<th style="border:1px solid #cbd5e1;padding:6px 10px;background:#f1f5f9;">${escapeHtml(cell)}</th>`
                        : `<td style="border:1px solid #cbd5e1;padding:6px 10px;">${escapeHtml(cell)}</td>`
                    )
                    .join('')}</tr>`
              )
              .join('');
            return `<table style="border-collapse:collapse;width:100%;margin:12px 0;">${rowsHtml}</table>`;
          }
          default:
            return `<p${alignStyle}>${inlineFormatSafeHtml(b.text)}</p>`;
        }
      })
      .join('\n');

    const safeTitle = escapeHtml(title || 'FlowBoard Document');
    const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${safeTitle}</title><style>body{font-family:Calibri,Arial,sans-serif;line-height:1.6;color:#0f172a;margin:36px;}h1{font-size:22pt;margin-bottom:8pt;}h2{font-size:15pt;border-bottom:1px solid #cbd5e1;padding-bottom:4pt;margin-top:16pt;}blockquote{border-left:3px solid #4f46e5;padding-left:12px;color:#475569;}</style></head><body><p style="font-size:10pt;color:#64748b;">${escapeHtml(docTypeLabel)} · ${escapeHtml(status)} · v${version || 1}</p><h1>${safeTitle}</h1>${bodyHtml}</body></html>`;
    const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(title || 'dokumen-flowboard').toLowerCase().replace(/[^a-z0-9-_]+/gi, '-')}.doc`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const exportAsMarkdown = () => {
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${(title || 'dokumen-flowboard').toLowerCase().replace(/[^a-z0-9-_]+/gi, '-')}.md`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const numberedMap = useMemo(() => {
    const map = new Map<string, number>();
    let seq = 0;
    for (const block of blocks) {
      if (block.type === 'numbered') {
        seq += 1;
        map.set(block.id, seq);
      } else {
        seq = 0;
      }
    }
    return map;
  }, [blocks]);

  return (
    <div className="mt-4 space-y-3">
      {/* Top Word Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8F9FB] px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800/70 print:hidden">
        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs dark:border-slate-700 dark:bg-slate-900">
          <button
            type="button"
            onClick={() => setMode('word')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold whitespace-nowrap ${
              mode === 'word'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>{t.modeWord}</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('markdown')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-semibold whitespace-nowrap ${
              mode === 'markdown'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
            }`}
          >
            <Code className="h-3.5 w-3.5" />
            <span>{t.modeMarkdown}</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onInsertTemplate}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-600 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-indigo-400"
          >
            {t.insertTemplate}
          </button>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(content);
              setCopied(true);
              window.setTimeout(() => setCopied(false), 1800);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? t.copied : t.copyAll}</span>
          </button>
          <button
            type="button"
            onClick={exportAsMarkdown}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.exportMd}</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Printer className="h-3.5 w-3.5" />
            <span>{t.printPdf}</span>
          </button>
          <button
            type="button"
            onClick={exportAsWordDoc}
            className="inline-flex items-center gap-1.5 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 dark:border-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.exportWord}</span>
          </button>
        </div>
      </div>

      {mode === 'word' ? (
        <>
          {/* Word Formatting Ribbon */}
          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900 print:hidden">
            <select
              aria-label={t.blockStyle}
              value={activeBlock?.type === 'image' || activeBlock?.type === 'table' || activeBlock?.type === 'divider' ? 'paragraph' : activeBlock?.type || 'paragraph'}
              onChange={(e) => {
                if (
                  activeBlock &&
                  activeBlock.type !== 'table' &&
                  activeBlock.type !== 'divider' &&
                  activeBlock.type !== 'image'
                ) {
                  updateBlock(activeBlock.id, { type: e.target.value as BlockType });
                }
              }}
              className="rounded-lg border border-slate-200 bg-[#F8F9FB] px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <option value="paragraph">{t.optParagraph}</option>
              <option value="h1">{t.optH1}</option>
              <option value="h2">{t.optH2}</option>
              <option value="h3">{t.optH3}</option>
              <option value="bullet">{t.optBullet}</option>
              <option value="numbered">{t.optNumbered}</option>
              <option value="checklist">{t.optChecklist}</option>
              <option value="quote">{t.optQuote}</option>
            </select>

            <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />

            {/* Inline Formatting */}
            <button
              type="button"
              onClick={() => toggleInlineMarker('**')}
              title="Bold"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Bold className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => toggleInlineMarker('*')}
              title="Italic"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Italic className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => toggleInlineMarker('__')}
              title="Underline"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Underline className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => toggleInlineMarker('`')}
              title="Code"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Code className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={insertLinkInline}
              title={t.addLink}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Link2 className="h-3.5 w-3.5" />
            </button>

            <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />

            {/* Headings & Lists Quick Buttons */}
            <button
              type="button"
              onClick={() => addBlockAfter('h1', activeBlock?.id)}
              title="Heading 1"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Heading1 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => addBlockAfter('h2', activeBlock?.id)}
              title="Heading 2"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Heading2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => addBlockAfter('h3', activeBlock?.id)}
              title="Heading 3"
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Heading3 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => addBlockAfter('bullet', activeBlock?.id)}
              title={t.optBullet}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <List className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => addBlockAfter('numbered', activeBlock?.id)}
              title={t.optNumbered}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <ListOrdered className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => addBlockAfter('checklist', activeBlock?.id)}
              title={t.optChecklist}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <CheckSquare className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => addBlockAfter('quote', activeBlock?.id)}
              title={t.optQuote}
              className="rounded-md p-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Quote className="h-3.5 w-3.5" />
            </button>

            <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />

            {/* Alignment */}
            {(
              [
                ['left', AlignLeft],
                ['center', AlignCenter],
                ['right', AlignRight],
              ] as const
            ).map(([alignKey, Icon]) => (
              <button
                key={alignKey}
                type="button"
                onClick={() => activeBlock && updateBlock(activeBlock.id, { align: alignKey })}
                className={`rounded-md p-1.5 ${
                  activeBlock?.align === alignKey
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                    : 'text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
              </button>
            ))}

            <span className="mx-1 h-5 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />

            <button
              type="button"
              onClick={() => addBlockAfter('table', activeBlock?.id)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-[#F8F9FB] px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Table2 className="h-3.5 w-3.5 text-indigo-600" />
              <span>{t.addTable}</span>
            </button>
            <button
              type="button"
              onClick={() => addBlockAfter('image', activeBlock?.id)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-[#F8F9FB] px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <ImageIcon className="h-3.5 w-3.5 text-indigo-600" />
              <span>{t.addImage}</span>
            </button>
            <button
              type="button"
              onClick={() => addBlockAfter('divider', activeBlock?.id)}
              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-[#F8F9FB] px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              <Minus className="h-3.5 w-3.5" />
              <span>{t.addDivider}</span>
            </button>
          </div>

          {/* A4 Paper Sheet Workspace */}
          <div className="rounded-xl border border-slate-200 bg-[#EEF1F6] p-4 dark:border-slate-800 dark:bg-slate-900/70 sm:p-8 print:border-0 print:bg-white print:p-0">
            <div className="mx-auto min-h-[580px] max-w-[780px] rounded-lg border border-slate-200 bg-white px-6 py-8 shadow-xs dark:border-slate-800 dark:bg-[#111827] sm:px-12 sm:py-10 print:border-0 print:shadow-none">
              {/* Document Header Metadata */}
              <div className="mb-6 border-b border-slate-200 pb-4 dark:border-slate-800">
                <p className="font-mono text-[11px] text-slate-400">
                  {docTypeLabel} · {status} · v{version || 1}
                </p>
                <h2 className="mt-1 font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
                  {title || 'Untitled Document'}
                </h2>
              </div>

              {/* Editable Blocks */}
              <div className="space-y-2.5">
                {blocks.map((block) => {
                  const isFocused = focusedBlockId === block.id;
                  const alignClass =
                    block.align === 'center'
                      ? 'text-center'
                      : block.align === 'right'
                      ? 'text-right'
                      : 'text-left';

                  return (
                    <div
                      key={block.id}
                      className={`group relative rounded-lg px-2 py-1 transition-colors ${
                        isFocused ? 'bg-indigo-50/40 ring-1 ring-indigo-200' : 'hover:bg-slate-50/80'
                      }`}
                    >
                      {/* Hover Block Actions */}
                      <div className="absolute -right-1 top-1 z-10 hidden items-center gap-0.5 rounded-md border border-slate-200 bg-white px-1 py-0.5 shadow-2xs group-hover:flex group-focus-within:flex">
                        {onConvertBlockToCard &&
                          block.type !== 'divider' &&
                          block.type !== 'table' &&
                          block.type !== 'image' &&
                          block.text.trim().length > 0 && (
                            <button
                              type="button"
                              onClick={() => onConvertBlockToCard(block.text.trim())}
                              title={t.convertBlock}
                              aria-label={t.convertBlock}
                              className="p-1 text-indigo-500 hover:text-indigo-700"
                            >
                              <KanbanSquare className="h-3 w-3" />
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() => moveBlock(block.id, -1)}
                          title={t.moveUp}
                          className="p-1 text-slate-400 hover:text-slate-700"
                        >
                          <ArrowUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveBlock(block.id, 1)}
                          title={t.moveDown}
                          className="p-1 text-slate-400 hover:text-slate-700"
                        >
                          <ArrowDown className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeBlock(block.id)}
                          title={t.deleteBlock}
                          className="p-1 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>

                      {block.type === 'divider' ? (
                        <div
                          onClick={() => setFocusedBlockId(block.id)}
                          className="cursor-pointer py-3"
                        >
                          <hr className="border-slate-200 dark:border-slate-800" />
                        </div>
                      ) : block.type === 'image' ? (
                        (() => {
                          const safeImg = validateSafeImageSource(block.url || '');
                          const hasValidImage = Boolean(safeImg);
                          return (
                            <div
                              onClick={() => setFocusedBlockId(block.id)}
                              className={`my-2 rounded-lg border border-slate-200 bg-[#F8F9FB] p-3 dark:border-slate-700 dark:bg-slate-800/50 ${alignClass}`}
                            >
                              {hasValidImage && safeImg ? (
                                <figure className="space-y-2">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    src={safeImg}
                                    alt={block.text || 'Embedded mockup'}
                                    referrerPolicy="no-referrer"
                                    className={`max-h-96 w-auto rounded-lg border border-slate-200 object-contain dark:border-slate-700 ${
                                      block.align === 'center'
                                        ? 'mx-auto'
                                        : block.align === 'right'
                                        ? 'ml-auto'
                                        : ''
                                    }`}
                                  />
                                  {block.text && !isFocused && (
                                    <figcaption className="text-xs text-slate-500 dark:text-slate-400">
                                      {block.text}
                                    </figcaption>
                                  )}
                                </figure>
                              ) : (
                                <p className="py-2 text-xs text-slate-500 dark:text-slate-400">
                                  {t.imageInvalidHint}
                                </p>
                              )}

                              {(isFocused || !hasValidImage) && (
                                <div className="mt-2.5 grid gap-2 sm:grid-cols-[1fr_auto] print:hidden">
                                  <input
                                    type="text"
                                    value={block.url || ''}
                                    onChange={(e) => updateBlock(block.id, { url: e.target.value })}
                                    placeholder={t.imageUrlPlaceholder}
                                    className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                                  />
                                  <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-indigo-600 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-indigo-400">
                                    <ImageIcon className="h-3.5 w-3.5" />
                                    <span>{t.imageUploadBtn}</span>
                                    <input
                                      type="file"
                                      accept="image/png,image/jpeg,image/webp"
                                      className="hidden"
                                      onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (!file) return;
                                        if (file.size > 1_500_000) return;
                                        const reader = new FileReader();
                                        reader.onload = () => {
                                          if (typeof reader.result === 'string') {
                                            updateBlock(block.id, {
                                              url: reader.result,
                                              text: block.text || file.name,
                                            });
                                          }
                                        };
                                        reader.readAsDataURL(file);
                                      }}
                                    />
                                  </label>
                                  <input
                                    type="text"
                                    value={block.text}
                                    onChange={(e) => updateBlock(block.id, { text: e.target.value })}
                                    placeholder={t.imageCaptionPlaceholder}
                                    className="sm:col-span-2 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                                  />
                                </div>
                              )}
                            </div>
                          );
                        })()
                      ) : block.type === 'table' ? (
                        <div
                          onClick={() => setFocusedBlockId(block.id)}
                          className="my-2 overflow-x-auto"
                        >
                          <table className="w-full border-collapse text-xs">
                            <tbody>
                              {(block.rows || []).map((row, rIdx) => (
                                <tr key={rIdx} className={rIdx === 0 ? 'bg-slate-50 font-semibold dark:bg-slate-800/70' : ''}>
                                  {row.map((cell, cIdx) => (
                                    <td key={cIdx} className="border border-slate-200 p-0 dark:border-slate-700">
                                      <input
                                        value={cell}
                                        onFocus={() => setFocusedBlockId(block.id)}
                                        onChange={(e) => {
                                          const nextRows = (block.rows || []).map((rr, ri) =>
                                            ri === rIdx
                                              ? rr.map((cc, ci) =>
                                                  ci === cIdx ? e.target.value : cc
                                                )
                                              : rr
                                          );
                                          updateBlock(block.id, { rows: nextRows });
                                        }}
                                        className="w-full bg-transparent px-2.5 py-1.5 text-xs text-slate-800 outline-none focus:bg-indigo-50/40 dark:text-slate-100 dark:focus:bg-indigo-950/30"
                                      />
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                          <div className="mt-1.5 flex gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                const cols = block.rows?.[0]?.length || 3;
                                updateBlock(block.id, {
                                  rows: [
                                    ...(block.rows || []),
                                    Array.from({ length: cols }, () => ''),
                                  ],
                                });
                              }}
                              className="text-[11px] font-semibold text-indigo-600 hover:underline"
                            >
                              {t.addRow}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                updateBlock(block.id, {
                                  rows: (block.rows || []).map((r, ri) => [
                                    ...r,
                                    ri === 0 ? `Kolom ${r.length + 1}` : '',
                                  ]),
                                });
                              }}
                              className="text-[11px] font-semibold text-indigo-600 hover:underline"
                            >
                              {t.addCol}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className={`flex items-start gap-2.5 ${alignClass}`}>
                          {block.type === 'bullet' && (
                            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-500" />
                          )}
                          {block.type === 'numbered' && (
                            <span className="mt-0.5 w-5 shrink-0 font-mono text-xs font-semibold tabular-nums text-slate-500">
                              {numberedMap.get(block.id) || 1}.
                            </span>
                          )}
                          {block.type === 'checklist' && (
                            <input
                              type="checkbox"
                              checked={Boolean(block.checked)}
                              onChange={(e) =>
                                updateBlock(block.id, { checked: e.target.checked })
                              }
                              className="mt-1 h-4 w-4 shrink-0 rounded border-slate-300 text-indigo-600"
                            />
                          )}
                          {block.type === 'quote' && (
                            <span className="mt-0.5 font-serif text-lg leading-none text-indigo-400">
                              “
                            </span>
                          )}

                          {isFocused ? (
                            <div className="relative w-full">
                              <textarea
                                autoFocus
                                rows={
                                  block.text.length > 90
                                    ? Math.min(6, Math.ceil(block.text.length / 75))
                                    : 1
                                }
                                value={block.text}
                                placeholder={t.placeholderLine}
                                onChange={(e) => {
                                  if (slashDismissedId === block.id) setSlashDismissedId(null);
                                  updateBlock(block.id, { text: e.target.value });
                                }}
                                onKeyDown={(e) => {
                                  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
                                    e.preventDefault();
                                    onSave?.();
                                    return;
                                  }
                                  const slashOpen =
                                    block.text.startsWith('/') &&
                                    block.text.length <= 14 &&
                                    slashDismissedId !== block.id;
                                  const q = block.text.slice(1).trim().toLowerCase();
                                  const filteredSlash = slashOptions.filter(
                                    (opt) => !q || opt.label.toLowerCase().includes(q) || opt.type.includes(q)
                                  );
                                  if (slashOpen && filteredSlash.length > 0) {
                                    if (e.key === 'ArrowDown') {
                                      e.preventDefault();
                                      setSlashIndex((i) => (i + 1) % filteredSlash.length);
                                      return;
                                    }
                                    if (e.key === 'ArrowUp') {
                                      e.preventDefault();
                                      setSlashIndex((i) => (i - 1 + filteredSlash.length) % filteredSlash.length);
                                      return;
                                    }
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                      e.preventDefault();
                                      const picked = filteredSlash[slashIndex % filteredSlash.length];
                                      if (picked) applySlashBlockType(block.id, picked.type);
                                      return;
                                    }
                                    if (e.key === 'Escape') {
                                      e.preventDefault();
                                      setSlashDismissedId(block.id);
                                      return;
                                    }
                                  }
                                  if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    const nextType =
                                      block.type === 'bullet' ||
                                      block.type === 'numbered' ||
                                      block.type === 'checklist'
                                        ? block.type
                                        : 'paragraph';
                                    addBlockAfter(nextType, block.id);
                                  } else if (e.key === 'Backspace' && !block.text) {
                                    e.preventDefault();
                                    removeBlock(block.id);
                                  }
                                }}
                                className={`w-full resize-none bg-transparent outline-none ${alignClass} ${
                                  block.type === 'h1'
                                    ? 'font-display text-xl font-bold text-slate-900 dark:text-slate-100'
                                    : block.type === 'h2'
                                    ? 'font-display text-base font-bold text-slate-900 dark:text-slate-100'
                                    : block.type === 'h3'
                                    ? 'font-display text-sm font-semibold text-slate-800 dark:text-slate-200'
                                    : block.type === 'quote'
                                    ? 'italic text-sm text-slate-600 dark:text-slate-400'
                                    : 'text-sm leading-relaxed text-slate-800 dark:text-slate-200'
                                }`}
                              />
                              {block.text.startsWith('/') &&
                                block.text.length <= 14 &&
                                slashDismissedId !== block.id && (() => {
                                  const q = block.text.slice(1).trim().toLowerCase();
                                  const filteredSlash = slashOptions.filter(
                                    (opt) => !q || opt.label.toLowerCase().includes(q) || opt.type.includes(q)
                                  );
                                  if (filteredSlash.length === 0) return null;
                                  return (
                                    <div className="absolute left-0 top-full z-30 mt-1 w-56 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-[#111827]">
                                      <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                                        {t.slashTitle}
                                      </p>
                                      {filteredSlash.map((opt, idx) => (
                                        <button
                                          key={opt.type}
                                          type="button"
                                          onMouseDown={(ev) => {
                                            ev.preventDefault();
                                            applySlashBlockType(block.id, opt.type);
                                          }}
                                          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                                            idx === (slashIndex % filteredSlash.length)
                                              ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                                              : 'text-slate-700 hover:bg-slate-50 dark:text-slate-200 dark:hover:bg-slate-800'
                                          }`}
                                        >
                                          <span>{opt.label}</span>
                                          <span className="font-mono text-[10px] text-slate-400">/{opt.type}</span>
                                        </button>
                                      ))}
                                    </div>
                                  );
                                })()}
                            </div>
                          ) : (
                            <div
                              role="button"
                              tabIndex={0}
                              onClick={() => setFocusedBlockId(block.id)}
                              onFocus={() => setFocusedBlockId(block.id)}
                              className={`min-h-[24px] w-full cursor-text ${alignClass} ${
                                block.type === 'h1'
                                  ? 'font-display text-xl font-bold text-slate-900 dark:text-slate-100'
                                  : block.type === 'h2'
                                  ? 'border-b border-slate-100 pb-1 font-display text-base font-bold text-slate-900 dark:border-slate-800 dark:text-slate-100'
                                  : block.type === 'h3'
                                  ? 'font-display text-sm font-semibold text-slate-800 dark:text-slate-200'
                                  : block.type === 'quote'
                                  ? 'italic text-sm text-slate-600 dark:text-slate-400'
                                  : block.type === 'checklist' && block.checked
                                  ? 'text-sm text-slate-400 line-through'
                                  : 'text-sm leading-relaxed text-slate-800 dark:text-slate-200'
                              }`}
                            >
                              {block.text ? (
                                <InlineTextPreview text={block.text} cards={cards} />
                              ) : (
                                <span className="text-slate-300 dark:text-slate-600">{t.placeholderLine}</span>
                              )}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Quick Add Bar inside paper footer */}
              <div className="mt-8 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4 dark:border-slate-800 print:hidden">
                <button
                  type="button"
                  onClick={() => addBlockAfter('paragraph')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>{t.addParagraph}</span>
                </button>
                <button
                  type="button"
                  onClick={() => addBlockAfter('checklist')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  <span>{t.addChecklist}</span>
                </button>
                <button
                  type="button"
                  onClick={() => addBlockAfter('table')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <Table2 className="h-3.5 w-3.5" />
                  <span>{t.addTable}</span>
                </button>
                <button
                  type="button"
                  onClick={() => addBlockAfter('image')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-[#F8F9FB] px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  <ImageIcon className="h-3.5 w-3.5" />
                  <span>{t.addImage}</span>
                </button>
              </div>
            </div>
          </div>
        </>
      ) : (
        <textarea
          value={content}
          onChange={(e) => onChangeContent(e.target.value)}
          onKeyDown={(e) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
              e.preventDefault();
              onSave?.();
            }
          }}
          rows={18}
          className="w-full rounded-lg border border-slate-200 bg-white px-3.5 py-3 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:ring-3 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          placeholder={t.placeholderLine}
        />
      )}

      {/* Word Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-[11px] text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400 print:hidden">
        <span>{t.docFooterHint} · {t.slashHint}</span>
        <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
          {t.wordsLabel}: {stats.words} · {t.charsLabel}: {stats.chars} · {t.readLabel}:{' '}
          {stats.mins} {t.minUnit}
        </span>
      </div>
    </div>
  );
}
