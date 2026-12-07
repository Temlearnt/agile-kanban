'use client';

import React, { useMemo, useState } from 'react';
import { Check, Copy, Eye, Pencil } from 'lucide-react';
import type { Lang } from '../lib/i18n';

const CODE_KEYWORDS = new Set([
  'async', 'await', 'break', 'case', 'catch', 'class', 'const', 'continue', 'def', 'default',
  'delete', 'do', 'else', 'enum', 'export', 'extends', 'false', 'finally', 'fn', 'for', 'from',
  'func', 'function', 'if', 'impl', 'import', 'in', 'interface', 'let', 'match', 'mut', 'new',
  'null', 'package', 'private', 'pub', 'public', 'return', 'select', 'static', 'struct', 'switch',
  'throw', 'true', 'try', 'type', 'typeof', 'use', 'var', 'void', 'where', 'while', 'with', 'yield',
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'JOIN', 'LEFT',
  'ON', 'ORDER', 'BY', 'LIMIT', 'CREATE', 'TABLE', 'ALTER', 'DROP', 'AND', 'OR', 'NOT', 'NULL',
]);

function safeHref(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let keyIdx = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code
          key={`ic-${keyIdx++}`}
          className="rounded bg-slate-200/70 px-1.5 py-0.5 font-mono text-[12px] text-indigo-700 dark:bg-slate-800 dark:text-indigo-300"
        >
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`b-${keyIdx++}`} className="font-semibold text-slate-900 dark:text-white">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(
        <em key={`i-${keyIdx++}`} className="italic">
          {token.slice(1, -1)}
        </em>
      );
    } else if (token.startsWith('[')) {
      const m = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token);
      if (m) {
        const href = safeHref(m[2]);
        if (href) {
          parts.push(
            <a
              key={`a-${keyIdx++}`}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="text-indigo-600 underline hover:text-indigo-700 dark:text-indigo-400"
            >
              {m[1]}
            </a>
          );
        } else {
          parts.push(m[1]);
        }
      } else {
        parts.push(token);
      }
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function highlightCodeLine(line: string): React.ReactNode[] {
  const trimmed = line.trimStart();
  if (
    trimmed.startsWith('//') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('--')
  ) {
    return [
      <span key="cmt" className="text-slate-400 italic">
        {line}
      </span>,
    ];
  }

  const out: React.ReactNode[] = [];
  const tokenRe = /("(?:\\.|[^"])*"|'(?:\\.|[^'])*'|`(?:\\.|[^`])*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  let last = 0;
  let match: RegExpExecArray | null;
  let k = 0;

  while ((match = tokenRe.exec(line)) !== null) {
    if (match.index > last) {
      out.push(line.slice(last, match.index));
    }
    const tok = match[0];
    if (tok.startsWith('"') || tok.startsWith("'") || tok.startsWith('`')) {
      out.push(
        <span key={`s-${k++}`} className="text-emerald-300">
          {tok}
        </span>
      );
    } else if (/^\d/.test(tok)) {
      out.push(
        <span key={`n-${k++}`} className="text-amber-300">
          {tok}
        </span>
      );
    } else if (CODE_KEYWORDS.has(tok)) {
      out.push(
        <span key={`kw-${k++}`} className="font-semibold text-sky-300">
          {tok}
        </span>
      );
    } else {
      out.push(tok);
    }
    last = tokenRe.lastIndex;
  }

  if (last < line.length) {
    out.push(line.slice(last));
  }
  return out;
}

function CodeBlock({
  language,
  code,
  copyLabel,
  copiedLabel,
}: {
  language: string;
  code: string;
  copyLabel: string;
  copiedLabel: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  const lines = code.split('\n');

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="my-2 overflow-hidden rounded-xl border border-slate-700 bg-slate-900 text-slate-100"
    >
      <div className="flex items-center justify-between border-b border-slate-800 bg-slate-950/70 px-3 py-1.5 text-[11px]">
        <span className="font-mono font-semibold uppercase tracking-wider text-slate-400">
          {language || 'text'}
        </span>
        <button
          type="button"
          onClick={(e) => void handleCopy(e)}
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              <span className="text-emerald-300">{copiedLabel}</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>{copyLabel}</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3 font-mono text-[12px] leading-relaxed">
        <code>
          {lines.map((line, i) => (
            <div key={i} className="min-h-[1.25rem]">
              {highlightCodeLine(line)}
            </div>
          ))}
        </code>
      </pre>
    </div>
  );
}

type ParsedBlock =
  | { kind: 'code'; language: string; code: string; startLine: number }
  | { kind: 'line'; raw: string; lineIndex: number };

function parseMarkdownBlocks(markdown: string): ParsedBlock[] {
  const lines = markdown.split('\n');
  const blocks: ParsedBlock[] = [];
  let inCode = false;
  let codeLang = '';
  let codeStart = 0;
  let codeLines: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (!inCode && line.trimStart().startsWith('```')) {
      inCode = true;
      codeLang = line.trimStart().slice(3).trim();
      codeStart = i;
      codeLines = [];
    } else if (inCode && line.trimStart().startsWith('```')) {
      blocks.push({ kind: 'code', language: codeLang, code: codeLines.join('\n'), startLine: codeStart });
      inCode = false;
      codeLang = '';
      codeLines = [];
    } else if (inCode) {
      codeLines.push(line);
    } else {
      blocks.push({ kind: 'line', raw: line, lineIndex: i });
    }
  }

  if (inCode) {
    blocks.push({ kind: 'code', language: codeLang, code: codeLines.join('\n'), startLine: codeStart });
  }
  return blocks;
}

export function MarkdownViewer({
  value,
  lang = 'id',
  emptyText,
  onToggleCheckboxLine,
  onClickToEdit,
}: {
  value: string;
  lang?: Lang;
  emptyText?: string;
  onToggleCheckboxLine?: (lineIndex: number, nextChecked: boolean) => void;
  onClickToEdit?: () => void;
}) {
  const blocks = useMemo(() => parseMarkdownBlocks(value || ''), [value]);
  const copyLabel = lang === 'id' ? 'Salin' : 'Copy';
  const copiedLabel = lang === 'id' ? 'Disalin' : 'Copied';

  if (!value?.trim()) {
    return (
      <div
        onClick={onClickToEdit}
        className={`min-h-[68px] rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5 text-sm italic text-slate-400 dark:border-slate-800 dark:bg-slate-800/30 dark:text-slate-500 ${
          onClickToEdit ? 'cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-700' : ''
        }`}
      >
        {emptyText || (lang === 'id' ? 'Belum ada catatan. Klik untuk menulis Markdown…' : 'No notes yet. Click to write Markdown…')}
      </div>
    );
  }

  return (
    <div
      onClick={onClickToEdit}
      className={`space-y-1.5 rounded-xl border border-slate-200 bg-[#F8F9FB] p-3.5 text-sm leading-relaxed text-slate-700 dark:border-slate-800 dark:bg-slate-800/30 dark:text-slate-200 ${
        onClickToEdit ? 'cursor-pointer hover:border-indigo-300 dark:hover:border-indigo-700' : ''
      }`}
    >
      {blocks.map((block, idx) => {
        if (block.kind === 'code') {
          return (
            <CodeBlock
              key={`cb-${idx}`}
              language={block.language}
              code={block.code}
              copyLabel={copyLabel}
              copiedLabel={copiedLabel}
            />
          );
        }

        const line = block.raw;
        if (!line.trim()) return <div key={`ln-${idx}`} className="h-2" />;

        if (line.startsWith('### ')) {
          return (
            <h5 key={`ln-${idx}`} className="pt-1 font-display text-sm font-bold text-slate-900 dark:text-white">
              {renderInlineMarkdown(line.slice(4))}
            </h5>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h4 key={`ln-${idx}`} className="pt-1 font-display text-base font-bold text-slate-900 dark:text-white">
              {renderInlineMarkdown(line.slice(3))}
            </h4>
          );
        }
        if (line.startsWith('# ')) {
          return (
            <h3 key={`ln-${idx}`} className="pt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
              {renderInlineMarkdown(line.slice(2))}
            </h3>
          );
        }
        if (line.startsWith('> ')) {
          return (
            <blockquote
              key={`ln-${idx}`}
              className="rounded-r-lg border-l-2 border-indigo-400 bg-white/70 px-3 py-1.5 text-xs text-slate-600 dark:bg-slate-900/50 dark:text-slate-300"
            >
              {renderInlineMarkdown(line.slice(2))}
            </blockquote>
          );
        }

        const cbMatch = /^-\s\[( |x|X)\]\s(.*)$/.exec(line.trimStart());
        if (cbMatch) {
          const checked = cbMatch[1].toLowerCase() === 'x';
          return (
            <label
              key={`ln-${idx}`}
              onClick={(e) => e.stopPropagation()}
              className="flex cursor-pointer items-start gap-2 text-sm"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() => onToggleCheckboxLine?.(block.lineIndex, !checked)}
                className="mt-1 h-3.5 w-3.5 rounded border-slate-300 text-indigo-600"
              />
              <span className={checked ? 'text-slate-400 line-through dark:text-slate-500' : ''}>
                {renderInlineMarkdown(cbMatch[2])}
              </span>
            </label>
          );
        }

        const ulMatch = /^[-*]\s+(.*)$/.exec(line.trimStart());
        if (ulMatch) {
          return (
            <div key={`ln-${idx}`} className="flex items-start gap-2 pl-2">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />
              <span>{renderInlineMarkdown(ulMatch[1])}</span>
            </div>
          );
        }

        const olMatch = /^(\d+)\.\s+(.*)$/.exec(line.trimStart());
        if (olMatch) {
          return (
            <div key={`ln-${idx}`} className="flex items-start gap-2 pl-2">
              <span className="font-mono text-xs font-semibold text-slate-500">{olMatch[1]}.</span>
              <span>{renderInlineMarkdown(olMatch[2])}</span>
            </div>
          );
        }

        return <p key={`ln-${idx}`}>{renderInlineMarkdown(line)}</p>;
      })}
    </div>
  );
}

export function MarkdownNotesEditor({
  value,
  onChange,
  onSave,
  onCancel,
  canEdit,
  lang = 'id',
  placeholder,
  emptyText,
}: {
  value: string;
  onChange: (next: string) => void;
  onSave: () => void;
  onCancel: () => void;
  canEdit: boolean;
  lang?: Lang;
  placeholder?: string;
  emptyText?: string;
}) {
  const [editing, setEditing] = useState(false);
  const [liveSplit, setLiveSplit] = useState(true);

  const toggleLineCheckbox = (lineIdx: number, nextChecked: boolean) => {
    if (!canEdit) return;
    const lines = (value || '').split('\n');
    const cur = lines[lineIdx];
    if (!cur) return;
    lines[lineIdx] = cur.replace(/^(\s*-\s)\[(?: |x|X)\]/, `$1[${nextChecked ? 'x' : ' '}]`);
    const nextVal = lines.join('\n');
    onChange(nextVal);
    // Commit immediately when user toggles inline checkbox
    window.setTimeout(() => onSave(), 0);
  };

  if (!editing || !canEdit) {
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-end gap-2">
          {canEdit && (
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold text-slate-500 hover:bg-slate-100 hover:text-indigo-600 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <Pencil className="h-3 w-3" />
              <span>{lang === 'id' ? 'Edit Markdown' : 'Edit Markdown'}</span>
            </button>
          )}
        </div>
        <MarkdownViewer
          value={value}
          lang={lang}
          emptyText={emptyText}
          onToggleCheckboxLine={toggleLineCheckbox}
          onClickToEdit={canEdit ? () => setEditing(true) : undefined}
        />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2 text-[11px]">
        <span className="font-mono text-slate-500 dark:text-slate-400">
          Markdown · `**bold**`, `- [ ] task`, ```ts code```
        </span>
        <button
          type="button"
          onClick={() => setLiveSplit((v) => !v)}
          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-600 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
        >
          <Eye className="h-3 w-3" />
          <span>{liveSplit ? (lang === 'id' ? 'Sembunyikan Preview' : 'Hide Live Preview') : (lang === 'id' ? 'Live Preview' : 'Live Preview')}</span>
        </button>
      </div>

      <div className={liveSplit ? 'grid gap-3 md:grid-cols-2' : ''}>
        <textarea
          autoFocus
          rows={6}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              setEditing(false);
              onCancel();
            } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
              e.preventDefault();
              onSave();
              setEditing(false);
            }
          }}
          placeholder={placeholder}
          className="w-full rounded-xl border border-indigo-400 bg-white p-3 font-mono text-xs leading-relaxed text-slate-800 outline-none focus:ring-2 focus:ring-indigo-100 dark:border-indigo-500 dark:bg-slate-900 dark:text-slate-100"
        />

        {liveSplit && (
          <div className="max-h-[220px] overflow-y-auto">
            <MarkdownViewer value={value} lang={lang} />
          </div>
        )}
      </div>

      <div className="flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={() => {
            setEditing(false);
            onCancel();
          }}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
        >
          {lang === 'id' ? 'Batal' : 'Cancel'}
        </button>
        <button
          type="button"
          onClick={() => {
            onSave();
            setEditing(false);
          }}
          className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700"
        >
          {lang === 'id' ? 'Simpan (⌘↩)' : 'Save (⌘↩)'}
        </button>
      </div>
    </div>
  );
}
