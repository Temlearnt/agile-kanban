'use client';

import { useMemo, useState } from 'react';
import {
  ChevronDown,
  Code2,
  Columns2,
  Copy,
  Check,
  Database,
  Download,
  KeyRound,
  Link2,
  Plus,
  Sparkles,
  Table2,
  Trash2,
} from 'lucide-react';

export type DbColumn = {
  id: string;
  name: string;
  type: string;
  pk?: boolean;
  fk?: boolean;
  uk?: boolean;
  nullable?: boolean;
  note?: string;
};

export type DbTable = {
  id: string;
  name: string;
  columns: DbColumn[];
};

export type DbCardinality = '||--o{' | '||--||' | '}o--o{' | '||--|{';

export type DbRelation = {
  id: string;
  fromTable: string;
  toTable: string;
  cardinality: DbCardinality;
  label: string;
};

export type DbSchemaModel = {
  tables: DbTable[];
  relations: DbRelation[];
};

const CARDINALITY_LABELS: Record<DbCardinality, { id: string; en: string; badge: string }> = {
  '||--o{': { id: '1 ke Banyak (1:N)', en: 'One-to-Many (1:N)', badge: '1 : N' },
  '||--||': { id: '1 ke 1 (1:1)', en: 'One-to-One (1:1)', badge: '1 : 1' },
  '}o--o{': { id: 'Banyak ke Banyak (N:M)', en: 'Many-to-Many (N:M)', badge: 'N : M' },
  '||--|{': { id: '1 ke Minimal 1 (1:1+)', en: 'One-to-One-or-More (1:1+)', badge: '1 : 1+' },
};

const COPY = {
  id: {
    modeVisual: 'ERD Visual',
    modeCode: 'Kode erDiagram',
    modeSplit: 'Split View',
    syncHint: 'Sinkron 2 arah ke sintaks Mermaid erDiagram',
    addTable: 'Tambah Tabel',
    presets: 'Templat Skema',
    presetSaas: 'SaaS Multi-Tenant',
    presetEcommerce: 'Order E-Commerce',
    presetAuth: 'RBAC & Autentikasi',
    exportSql: 'Salin SQL DDL',
    copiedSql: 'SQL Disalin',
    exportSvg: 'Unduh SVG',
    relationsBtn: 'Relasi',
    addRelationTitle: 'Tambah Relasi Antar Tabel',
    fromTable: 'Tabel Asal',
    toTable: 'Tabel Tujuan',
    cardinality: 'Kardinalitas',
    relLabel: 'Nama relasi',
    relLabelPh: 'memiliki / dimiliki',
    addRelationAction: 'Tambah Relasi',
    inspectorTitle: 'Inspektor Tabel & Kolom',
    inspectorHint: 'Pilih kartu tabel pada kanvas ERD untuk mengubah kolom, kunci (PK/FK/UK), atau relasinya.',
    tableNameLabel: 'Nama Tabel',
    columnsLabel: 'Daftar Kolom',
    addColumnBtn: 'Tambah Kolom',
    colNamePh: 'nama_kolom',
    colTypePh: 'uuid / text / int',
    colNotePh: 'catatan',
    nullableLabel: 'Nullable',
    deleteTable: 'Hapus Tabel',
    relationsListTitle: 'Relasi Aktif',
    noRelations: 'Belum ada relasi antar tabel.',
    noTables: 'Belum ada tabel. Klik "Tambah Tabel" atau pilih templat.',
    codeHeading: 'Sumber Mermaid erDiagram',
    codeHint: 'Perubahan kode langsung memperbarui kartu tabel & relasi pada ERD Visual.',
  },
  en: {
    modeVisual: 'Visual ERD',
    modeCode: 'erDiagram Code',
    modeSplit: 'Split View',
    syncHint: '2-way live sync with Mermaid erDiagram',
    addTable: 'Add Table',
    presets: 'Schema Presets',
    presetSaas: 'SaaS Multi-Tenant',
    presetEcommerce: 'E-Commerce Orders',
    presetAuth: 'RBAC & Auth',
    exportSql: 'Copy SQL DDL',
    copiedSql: 'SQL Copied',
    exportSvg: 'Download SVG',
    relationsBtn: 'Relations',
    addRelationTitle: 'Add Table Relationship',
    fromTable: 'Source Table',
    toTable: 'Target Table',
    cardinality: 'Cardinality',
    relLabel: 'Relationship label',
    relLabelPh: 'owns / references',
    addRelationAction: 'Add Relation',
    inspectorTitle: 'Table & Column Inspector',
    inspectorHint: 'Click any table card on the ERD canvas to edit columns, constraints (PK/FK/UK), or relations.',
    tableNameLabel: 'Table Name',
    columnsLabel: 'Columns',
    addColumnBtn: 'Add Column',
    colNamePh: 'column_name',
    colTypePh: 'uuid / text / int',
    colNotePh: 'note',
    nullableLabel: 'Nullable',
    deleteTable: 'Delete Table',
    relationsListTitle: 'Active Relationships',
    noRelations: 'No table relationships defined yet.',
    noTables: 'No tables yet. Click "Add Table" or load a preset.',
    codeHeading: 'Mermaid erDiagram Source',
    codeHint: 'Code edits automatically update the visual ERD table cards and relationships.',
  },
} as const;

let schemaCounter = 10;
function nextSchemaId(prefix = 's') {
  schemaCounter += 1;
  return `${prefix}_${schemaCounter}`;
}

export function getDbSchemaPreset(
  preset: 'saas' | 'ecommerce' | 'auth',
  lang: 'id' | 'en'
): string {
  if (preset === 'ecommerce') {
    return dbSchemaToMermaid({
      tables: [
        {
          id: 't_users',
          name: 'customers',
          columns: [
            { id: 'c1', name: 'id', type: 'uuid', pk: true },
            { id: 'c2', name: 'email', type: 'varchar', uk: true },
            { id: 'c3', name: 'full_name', type: 'varchar' },
            { id: 'c4', name: 'created_at', type: 'timestamptz' },
          ],
        },
        {
          id: 't_orders',
          name: 'orders',
          columns: [
            { id: 'c5', name: 'id', type: 'uuid', pk: true },
            { id: 'c6', name: 'customer_id', type: 'uuid', fk: true },
            { id: 'c7', name: 'status', type: 'varchar' },
            { id: 'c8', name: 'total_cents', type: 'bigint' },
          ],
        },
        {
          id: 't_items',
          name: 'order_items',
          columns: [
            { id: 'c9', name: 'id', type: 'uuid', pk: true },
            { id: 'c10', name: 'order_id', type: 'uuid', fk: true },
            { id: 'c11', name: 'sku', type: 'varchar' },
            { id: 'c12', name: 'qty', type: 'int' },
          ],
        },
      ],
      relations: [
        {
          id: 'r1',
          fromTable: 'customers',
          toTable: 'orders',
          cardinality: '||--o{',
          label: lang === 'id' ? 'membuat' : 'places',
        },
        {
          id: 'r2',
          fromTable: 'orders',
          toTable: 'order_items',
          cardinality: '||--|{',
          label: lang === 'id' ? 'berisi' : 'contains',
        },
      ],
    });
  }

  if (preset === 'auth') {
    return dbSchemaToMermaid({
      tables: [
        {
          id: 't_u',
          name: 'users',
          columns: [
            { id: 'a1', name: 'id', type: 'uuid', pk: true },
            { id: 'a2', name: 'email', type: 'varchar', uk: true },
            { id: 'a3', name: 'password_hash', type: 'text' },
            { id: 'a4', name: 'mfa_enabled', type: 'boolean' },
          ],
        },
        {
          id: 't_r',
          name: 'roles',
          columns: [
            { id: 'a5', name: 'id', type: 'uuid', pk: true },
            { id: 'a6', name: 'slug', type: 'varchar', uk: true },
            { id: 'a7', name: 'permissions', type: 'jsonb' },
          ],
        },
        {
          id: 't_ur',
          name: 'user_roles',
          columns: [
            { id: 'a8', name: 'user_id', type: 'uuid', pk: true, fk: true },
            { id: 'a9', name: 'role_id', type: 'uuid', pk: true, fk: true },
            { id: 'a10', name: 'granted_at', type: 'timestamptz' },
          ],
        },
      ],
      relations: [
        {
          id: 'ra1',
          fromTable: 'users',
          toTable: 'user_roles',
          cardinality: '||--o{',
          label: lang === 'id' ? 'memiliki' : 'assigned',
        },
        {
          id: 'ra2',
          fromTable: 'roles',
          toTable: 'user_roles',
          cardinality: '||--o{',
          label: lang === 'id' ? 'diberikan_ke' : 'grants',
        },
      ],
    });
  }

  return dbSchemaToMermaid({
    tables: [
      {
        id: 't_org',
        name: 'workspaces',
        columns: [
          { id: 's1', name: 'id', type: 'uuid', pk: true },
          { id: 's2', name: 'slug', type: 'varchar', uk: true },
          { id: 's3', name: 'name', type: 'varchar' },
          { id: 's4', name: 'plan_tier', type: 'varchar' },
        ],
      },
      {
        id: 't_proj',
        name: 'projects',
        columns: [
          { id: 's5', name: 'id', type: 'uuid', pk: true },
          { id: 's6', name: 'workspace_id', type: 'uuid', fk: true },
          { id: 's7', name: 'project_key', type: 'varchar', uk: true },
          { id: 's8', name: 'visibility', type: 'varchar' },
        ],
      },
      {
        id: 't_item',
        name: 'work_items',
        columns: [
          { id: 's9', name: 'id', type: 'uuid', pk: true },
          { id: 's10', name: 'project_id', type: 'uuid', fk: true },
          { id: 's11', name: 'item_key', type: 'varchar', uk: true },
          { id: 's12', name: 'status', type: 'varchar' },
          { id: 's13', name: 'assignee_id', type: 'uuid', fk: true, nullable: true },
        ],
      },
    ],
    relations: [
      {
        id: 'rs1',
        fromTable: 'workspaces',
        toTable: 'projects',
        cardinality: '||--o{',
        label: lang === 'id' ? 'menaungi' : 'owns',
      },
      {
        id: 'rs2',
        fromTable: 'projects',
        toTable: 'work_items',
        cardinality: '||--o{',
        label: lang === 'id' ? 'memuat' : 'tracks',
      },
    ],
  });
}

function sanitizeIdent(raw: string, fallback: string) {
  const clean = raw
    .trim()
    .replace(/[^A-Za-z0-9_]/g, '_')
    .replace(/^_+/, '');
  return clean || fallback;
}

export function dbSchemaToMermaid(model: DbSchemaModel): string {
  const lines: string[] = ['erDiagram'];
  for (const rel of model.relations) {
    const from = sanitizeIdent(rel.fromTable, 'table_a');
    const to = sanitizeIdent(rel.toTable, 'table_b');
    const lbl = (rel.label || 'relates').replace(/["\n]/g, '').trim() || 'relates';
    lines.push(`  ${from} ${rel.cardinality} ${to} : "${lbl}"`);
  }
  if (model.relations.length > 0 && model.tables.length > 0) {
    lines.push('');
  }
  for (const tbl of model.tables) {
    const tName = sanitizeIdent(tbl.name, 'untitled_table');
    lines.push(`  ${tName} {`);
    for (const col of tbl.columns) {
      const cType = sanitizeIdent(col.type, 'text');
      const cName = sanitizeIdent(col.name, 'col');
      const keys = [col.pk ? 'PK' : '', col.fk ? 'FK' : '', col.uk ? 'UK' : '']
        .filter(Boolean)
        .join(',');
      const noteParts = [col.nullable ? 'nullable' : '', (col.note || '').replace(/["\n]/g, '').trim()]
        .filter(Boolean)
        .join('; ');
      const suffix = `${keys ? ` ${keys}` : ''}${noteParts ? ` "${noteParts}"` : ''}`;
      lines.push(`    ${cType} ${cName}${suffix}`);
    }
    lines.push('  }');
  }
  return lines.join('\n');
}

export function parseMermaidErDiagram(src: string): DbSchemaModel {
  const lines = src.split(/\r?\n/);
  const tables: DbTable[] = [];
  const tableMap = new Map<string, DbTable>();
  const relations: DbRelation[] = [];

  let currentTable: DbTable | null = null;
  const relRegex =
    /^([A-Za-z0-9_]+)\s+(\|\|--o\{|\|\|--\|\||\}o--o\{|\|\|--\|\{|\}o--\|\||\|o--o\{)\s+([A-Za-z0-9_]+)\s*:\s*"?([^"]*)"?$/;
  const tableOpenRegex = /^([A-Za-z0-9_]+)\s*\{$/;
  const colRegex =
    /^([A-Za-z0-9_()]+)\s+([A-Za-z0-9_]+)(?:\s+(PK|FK|UK(?:,(?:PK|FK|UK))*))?(?:\s+"([^"]*)")?$/i;

  const ensureTable = (name: string): DbTable => {
    const existing = tableMap.get(name);
    if (existing) return existing;
    const created: DbTable = { id: nextSchemaId('tbl'), name, columns: [] };
    tableMap.set(name, created);
    tables.push(created);
    return created;
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line === 'erDiagram' || line.startsWith('%%')) continue;

    if (line === '}') {
      currentTable = null;
      continue;
    }

    const openMatch = line.match(tableOpenRegex);
    if (openMatch) {
      currentTable = ensureTable(openMatch[1]);
      continue;
    }

    if (currentTable) {
      const colMatch = line.match(colRegex);
      if (colMatch) {
        const [, cType, cName, keyTokens, rawNote] = colMatch;
        const upperKeys = (keyTokens || '').toUpperCase().split(',').filter(Boolean);
        const noteText = (rawNote || '').trim();
        const isNullable = /\bnullable\b/i.test(noteText);
        const cleanedNote = noteText.replace(/\bnullable\b[;,\s]*/gi, '').trim();
        currentTable.columns.push({
          id: nextSchemaId('col'),
          name: cName,
          type: cType,
          pk: upperKeys.includes('PK'),
          fk: upperKeys.includes('FK'),
          uk: upperKeys.includes('UK'),
          nullable: isNullable,
          note: cleanedNote || undefined,
        });
      }
      continue;
    }

    const relMatch = line.match(relRegex);
    if (relMatch) {
      const [, fromTable, rawCard, toTable, lbl] = relMatch;
      const cardinality: DbCardinality =
        rawCard === '||--||' || rawCard === '}o--o{' || rawCard === '||--|{'
          ? rawCard
          : '||--o{';
      ensureTable(fromTable);
      ensureTable(toTable);
      relations.push({
        id: nextSchemaId('rel'),
        fromTable,
        toTable,
        cardinality,
        label: lbl.trim() || 'relates',
      });
    }
  }

  return { tables, relations };
}

function modelToPostgresDdl(model: DbSchemaModel): string {
  const chunks: string[] = [];
  for (const tbl of model.tables) {
    const tName = sanitizeIdent(tbl.name, 'table');
    const pkCols = tbl.columns.filter((c) => c.pk).map((c) => sanitizeIdent(c.name, 'id'));
    const colLines = tbl.columns.map((c) => {
      const colName = sanitizeIdent(c.name, 'col');
      const rawType = c.type.toLowerCase();
      const sqlType =
        rawType === 'uuid'
          ? 'UUID'
          : rawType === 'varchar'
          ? 'VARCHAR(255)'
          : rawType === 'int' || rawType === 'integer'
          ? 'INTEGER'
          : rawType === 'bigint'
          ? 'BIGINT'
          : rawType === 'boolean' || rawType === 'bool'
          ? 'BOOLEAN'
          : rawType === 'timestamptz'
          ? 'TIMESTAMPTZ'
          : rawType === 'jsonb'
          ? 'JSONB'
          : 'TEXT';
      const nullClause = c.nullable && !c.pk ? '' : ' NOT NULL';
      const uniqClause = c.uk && !c.pk ? ' UNIQUE' : '';
      return `  ${colName} ${sqlType}${nullClause}${uniqClause}`;
    });
    if (pkCols.length > 0) {
      colLines.push(`  PRIMARY KEY (${pkCols.join(', ')})`);
    }
    chunks.push(`CREATE TABLE IF NOT EXISTS ${tName} (\n${colLines.join(',\n')}\n);`);
  }
  return chunks.join('\n\n');
}

export function DbSchemaEditor({
  source,
  onChangeSource,
  title,
  lang,
}: {
  source: string;
  onChangeSource: (next: string) => void;
  title: string;
  lang: 'id' | 'en';
}) {
  const t = COPY[lang];
  const [viewMode, setViewMode] = useState<'visual' | 'code' | 'split'>('visual');
  const [selectedTableId, setSelectedTableId] = useState<string>('');
  const [showPresetMenu, setShowPresetMenu] = useState(false);
  const [showRelationForm, setShowRelationForm] = useState(false);
  const [copiedSql, setCopiedSql] = useState(false);

  const model = useMemo(() => parseMermaidErDiagram(source), [source]);

  const effectiveSelectedTable = useMemo(
    () => model.tables.find((tb) => tb.id === selectedTableId || tb.name === selectedTableId) || model.tables[0] || null,
    [model.tables, selectedTableId]
  );

  const [relFrom, setRelFrom] = useState('');
  const [relTo, setRelTo] = useState('');
  const [relCard, setRelCard] = useState<DbCardinality>('||--o{');
  const [relLabel, setRelLabel] = useState('');

  const commitModel = (next: DbSchemaModel) => {
    onChangeSource(dbSchemaToMermaid(next));
  };

  const addTable = () => {
    const newName = `table_${model.tables.length + 1}`;
    const newTbl: DbTable = {
      id: nextSchemaId('tbl'),
      name: newName,
      columns: [
        { id: nextSchemaId('col'), name: 'id', type: 'uuid', pk: true },
        { id: nextSchemaId('col'), name: 'created_at', type: 'timestamptz' },
      ],
    };
    commitModel({
      ...model,
      tables: [...model.tables, newTbl],
    });
    setSelectedTableId(newName);
  };

  const updateTable = (tableName: string, updater: (tbl: DbTable) => DbTable) => {
    const nextTables = model.tables.map((tb) => (tb.name === tableName ? updater(tb) : tb));
    const renamed = nextTables.find((tb) => tb.name !== tableName && model.tables.some((o) => o.id === tb.id && o.name === tableName));
    const nextRelations = renamed
      ? model.relations.map((r) => ({
          ...r,
          fromTable: r.fromTable === tableName ? renamed.name : r.fromTable,
          toTable: r.toTable === tableName ? renamed.name : r.toTable,
        }))
      : model.relations;
    if (renamed) setSelectedTableId(renamed.name);
    commitModel({ tables: nextTables, relations: nextRelations });
  };

  const deleteTable = (tableName: string) => {
    commitModel({
      tables: model.tables.filter((tb) => tb.name !== tableName),
      relations: model.relations.filter((r) => r.fromTable !== tableName && r.toTable !== tableName),
    });
    setSelectedTableId('');
  };

  const handleCopySql = async () => {
    const ddl = modelToPostgresDdl(model);
    try {
      await navigator.clipboard.writeText(ddl);
      setCopiedSql(true);
      window.setTimeout(() => setCopiedSql(false), 1800);
    } catch {
      // ignore clipboard restriction
    }
  };

  const exportSchemaSvg = () => {
    const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const colWidth = 260;
    const gap = 36;
    const width = Math.max(640, model.tables.length * (colWidth + gap) + 40);
    const maxCols = Math.max(3, ...model.tables.map((tb) => tb.columns.length));
    const height = Math.max(300, maxCols * 26 + 130);
    const parts = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="system-ui, -apple-system, sans-serif">`,
      `<rect width="${width}" height="${height}" fill="#F8F9FB" />`,
    ];
    model.tables.forEach((tbl, idx) => {
      const x = 24 + idx * (colWidth + gap);
      const boxH = 44 + tbl.columns.length * 24 + 12;
      parts.push(`<rect x="${x}" y="28" width="${colWidth}" height="${boxH}" rx="10" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="1.5" />`);
      parts.push(`<rect x="${x}" y="28" width="${colWidth}" height="38" rx="10" fill="#4F46E5" />`);
      parts.push(`<text x="${x + 14}" y="52" font-size="13" font-weight="700" fill="#FFFFFF">${esc(tbl.name)}</text>`);
      tbl.columns.forEach((col, cIdx) => {
        const y = 84 + cIdx * 24;
        const badge = [col.pk ? 'PK' : '', col.fk ? 'FK' : '', col.uk ? 'UK' : ''].filter(Boolean).join('/');
        parts.push(`<text x="${x + 14}" y="${y}" font-size="11" fill="#0F172A" font-weight="600">${esc(col.name)}</text>`);
        parts.push(`<text x="${x + colWidth - 14}" y="${y}" text-anchor="end" font-size="10" fill="#64748B">${esc(col.type)}${badge ? ` [${badge}]` : ''}</text>`);
      });
    });
    parts.push('</svg>');
    const blob = new Blob([parts.join('')], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(title || 'flowboard-erd').replace(/[^a-z0-9-_]+/gi, '-').toLowerCase()}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="mt-3 space-y-3">
      {/* Compact Single-Row ERD Command Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8F9FB] px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs dark:border-slate-700 dark:bg-slate-950">
            <button
              type="button"
              onClick={() => setViewMode('visual')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-semibold whitespace-nowrap transition-colors ${
                viewMode === 'visual'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Database className="h-3.5 w-3.5" />
              <span>{t.modeVisual}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('code')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-semibold whitespace-nowrap transition-colors ${
                viewMode === 'code'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>{t.modeCode}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('split')}
              className={`hidden lg:inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 font-semibold whitespace-nowrap transition-colors ${
                viewMode === 'split'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
              }`}
            >
              <Columns2 className="h-3.5 w-3.5" />
              <span>{t.modeSplit}</span>
            </button>
          </div>
          <span className="hidden xl:inline text-[11px] text-slate-500 dark:text-slate-400">
            {t.syncHint}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={addTable}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white whitespace-nowrap hover:bg-indigo-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.addTable}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setRelFrom((prev) => prev || model.tables[0]?.name || '');
              setRelTo((prev) => prev || model.tables[1]?.name || model.tables[0]?.name || '');
              setShowRelationForm((v) => !v);
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
              showRelationForm
                ? 'border-indigo-400 bg-indigo-50 text-indigo-700 dark:border-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                : 'border-slate-200 bg-white text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200'
            }`}
          >
            <Link2 className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
            <span>
              {t.relationsBtn} ({model.relations.length})
            </span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setShowPresetMenu((v) => !v)}
              aria-expanded={showPresetMenu}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
            >
              <Sparkles className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
              <span>{t.presets}</span>
              <ChevronDown className="h-3 w-3 text-slate-400" />
            </button>
            {showPresetMenu && (
              <div className="absolute right-0 top-9 z-30 w-52 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg dark:border-slate-700 dark:bg-slate-900">
                {(
                  [
                    ['saas', t.presetSaas],
                    ['ecommerce', t.presetEcommerce],
                    ['auth', t.presetAuth],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      onChangeSource(getDbSchemaPreset(key, lang));
                      setSelectedTableId('');
                      setShowPresetMenu(false);
                    }}
                    className="block w-full rounded-lg px-3 py-2 text-left text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-indigo-600 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void handleCopySql()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            {copiedSql ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copiedSql ? t.copiedSql : t.exportSql}</span>
          </button>

          <button
            type="button"
            onClick={exportSchemaSvg}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 whitespace-nowrap hover:border-indigo-300 hover:text-indigo-600 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{t.exportSvg}</span>
          </button>
        </div>
      </div>

      {/* Collapsible Inline Relationship Builder */}
      {showRelationForm && (
        <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/40 p-3.5 dark:border-indigo-900/60 dark:bg-indigo-950/20">
          <div className="grid gap-2.5 sm:grid-cols-[1fr_1fr_1fr_1fr_auto]">
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              {t.fromTable}
              <select
                value={relFrom || model.tables[0]?.name || ''}
                onChange={(e) => setRelFrom(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-normal dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {model.tables.map((tb) => (
                  <option key={tb.name} value={tb.name}>
                    {tb.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              {t.cardinality}
              <select
                value={relCard}
                onChange={(e) => setRelCard(e.target.value as DbCardinality)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-normal dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {(Object.keys(CARDINALITY_LABELS) as DbCardinality[]).map((k) => (
                  <option key={k} value={k}>
                    {CARDINALITY_LABELS[k][lang]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              {t.toTable}
              <select
                value={relTo || model.tables[1]?.name || model.tables[0]?.name || ''}
                onChange={(e) => setRelTo(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-normal dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {model.tables.map((tb) => (
                  <option key={tb.name} value={tb.name}>
                    {tb.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              {t.relLabel}
              <input
                value={relLabel}
                onChange={(e) => setRelLabel(e.target.value)}
                placeholder={t.relLabelPh}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-normal dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </label>
            <button
              type="button"
              disabled={model.tables.length === 0}
              onClick={() => {
                const fromT = relFrom || model.tables[0]?.name;
                const toT = relTo || model.tables[1]?.name || model.tables[0]?.name;
                if (!fromT || !toT) return;
                commitModel({
                  ...model,
                  relations: [
                    ...model.relations,
                    {
                      id: nextSchemaId('rel'),
                      fromTable: fromT,
                      toTable: toT,
                      cardinality: relCard,
                      label: relLabel.trim() || 'relates',
                    },
                  ],
                });
                setRelLabel('');
              }}
              className="self-end rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap hover:bg-indigo-700 disabled:opacity-50"
            >
              {t.addRelationAction}
            </button>
          </div>
        </div>
      )}

      {/* Workspace Split: Visual Canvas / Code / Inspector */}
      <div
        className={`grid gap-4 ${
          viewMode === 'split'
            ? 'xl:grid-cols-[1fr_340px]'
            : viewMode === 'visual'
              ? 'xl:grid-cols-[1fr_300px]'
              : ''
        }`}
      >
        {(viewMode === 'visual' || viewMode === 'split') && (
          <div className="min-h-[480px] lg:h-[calc(100vh-280px)] overflow-auto rounded-xl border border-slate-200 bg-[#F8F9FB] p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-950/60">
            {model.tables.length === 0 ? (
              <div className="flex h-full min-h-[360px] flex-col items-center justify-center text-center">
                <Database className="h-8 w-8 text-slate-300 dark:text-slate-600" />
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">{t.noTables}</p>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {model.tables.map((tbl) => {
                    const isSelected = effectiveSelectedTable?.name === tbl.name;
                    return (
                      <div
                        key={tbl.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedTableId(tbl.name)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedTableId(tbl.name);
                          }
                        }}
                        className={`cursor-pointer overflow-hidden rounded-xl border bg-white text-left transition-colors dark:bg-[#111827] ${
                          isSelected
                            ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                            : 'border-slate-200 hover:border-indigo-300 dark:border-slate-800 dark:hover:border-indigo-500'
                        }`}
                      >
                        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-900 px-3.5 py-2.5 text-white dark:border-slate-800 dark:bg-slate-800">
                          <span className="flex items-center gap-2 font-mono text-xs font-semibold">
                            <Table2 className="h-3.5 w-3.5 text-indigo-400" />
                            <span className="truncate">{tbl.name}</span>
                          </span>
                          <span className="font-mono text-[10px] tabular-nums text-slate-300">
                            {tbl.columns.length} cols
                          </span>
                        </div>
                        <ul className="divide-y divide-slate-100 text-xs dark:divide-slate-800/80">
                          {tbl.columns.map((col) => (
                            <li
                              key={col.id}
                              className="flex items-center justify-between gap-2 px-3.5 py-2"
                            >
                              <span className="flex min-w-0 items-center gap-1.5">
                                {col.pk ? (
                                  <KeyRound className="h-3 w-3 shrink-0 text-amber-500" />
                                ) : col.fk ? (
                                  <Link2 className="h-3 w-3 shrink-0 text-indigo-500" />
                                ) : (
                                  <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-slate-300 dark:bg-slate-600" />
                                )}
                                <span className="truncate font-mono text-[11px] font-medium text-slate-900 dark:text-slate-100">
                                  {col.name}
                                  {col.nullable && !col.pk ? '?' : ''}
                                </span>
                              </span>
                              <span className="shrink-0 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                                {[col.type, col.pk ? 'PK' : '', col.fk ? 'FK' : '', col.uk ? 'UK' : '']
                                  .filter(Boolean)
                                  .join(' · ')}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    );
                  })}
                </div>

                {/* Relationship Matrix Strip */}
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#111827]">
                  <h4 className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t.relationsListTitle} ({model.relations.length})
                  </h4>
                  {model.relations.length === 0 ? (
                    <p className="mt-2 text-xs text-slate-400">{t.noRelations}</p>
                  ) : (
                    <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
                      {model.relations.map((rel) => (
                        <li
                          key={rel.id}
                          className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center gap-2 font-mono">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {rel.fromTable}
                            </span>
                            <span className="text-[11px] text-indigo-600 dark:text-indigo-400">
                              {CARDINALITY_LABELS[rel.cardinality]?.badge || rel.cardinality}
                            </span>
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {rel.toTable}
                            </span>
                            <span className="text-slate-400">·</span>
                            <span className="font-sans text-slate-600 dark:text-slate-300">
                              {rel.label}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              commitModel({
                                ...model,
                                relations: model.relations.filter((r) => r.id !== rel.id),
                              })
                            }
                            aria-label="Remove relation"
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/40"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Right Docked Panel: Table Inspector (Visual mode) OR Raw Code Editor (Code / Split modes) */}
        {viewMode === 'visual' && (
          <aside className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
            <h3 className="font-display text-xs font-semibold text-slate-900 dark:text-white">
              {t.inspectorTitle}
            </h3>
            {effectiveSelectedTable ? (
              <div className="mt-3 space-y-3">
                <div className="flex items-end gap-2">
                  <label className="flex-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                    {t.tableNameLabel}
                    <input
                      value={effectiveSelectedTable.name}
                      onChange={(e) =>
                        updateTable(effectiveSelectedTable.name, (tb) => ({
                          ...tb,
                          name: sanitizeIdent(e.target.value, 'table'),
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => deleteTable(effectiveSelectedTable.name)}
                    title={t.deleteTable}
                    aria-label={t.deleteTable}
                    className="rounded-lg border border-rose-200 p-2 text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300">
                      {t.columnsLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        updateTable(effectiveSelectedTable.name, (tb) => ({
                          ...tb,
                          columns: [
                            ...tb.columns,
                            {
                              id: nextSchemaId('col'),
                              name: `col_${tb.columns.length + 1}`,
                              type: 'varchar',
                            },
                          ],
                        }))
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      <Plus className="h-3 w-3" />
                      <span>{t.addColumnBtn}</span>
                    </button>
                  </div>

                  <div className="max-h-[340px] space-y-2 overflow-y-auto pr-0.5">
                    {effectiveSelectedTable.columns.map((col, idx) => (
                      <div
                        key={col.id}
                        className="rounded-lg border border-slate-200 bg-[#F8F9FB] p-2.5 dark:border-slate-800 dark:bg-slate-900"
                      >
                        <div className="grid grid-cols-[1fr_84px_auto] gap-1.5">
                          <input
                            value={col.name}
                            placeholder={t.colNamePh}
                            onChange={(e) =>
                              updateTable(effectiveSelectedTable.name, (tb) => ({
                                ...tb,
                                columns: tb.columns.map((c, i) =>
                                  i === idx ? { ...c, name: e.target.value } : c
                                ),
                              }))
                            }
                            className="min-w-0 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                          <input
                            value={col.type}
                            placeholder={t.colTypePh}
                            onChange={(e) =>
                              updateTable(effectiveSelectedTable.name, (tb) => ({
                                ...tb,
                                columns: tb.columns.map((c, i) =>
                                  i === idx ? { ...c, type: e.target.value } : c
                                ),
                              }))
                            }
                            className="min-w-0 rounded border border-slate-200 bg-white px-2 py-1 font-mono text-[11px] outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              updateTable(effectiveSelectedTable.name, (tb) => ({
                                ...tb,
                                columns: tb.columns.filter((_, i) => i !== idx),
                              }))
                            }
                            aria-label="Remove column"
                            className="rounded p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[10px] font-semibold text-slate-600 dark:text-slate-300">
                          {(['pk', 'fk', 'uk', 'nullable'] as const).map((flag) => (
                            <label key={flag} className="inline-flex cursor-pointer items-center gap-1">
                              <input
                                type="checkbox"
                                checked={Boolean(col[flag])}
                                onChange={(e) =>
                                  updateTable(effectiveSelectedTable.name, (tb) => ({
                                    ...tb,
                                    columns: tb.columns.map((c, i) =>
                                      i === idx ? { ...c, [flag]: e.target.checked } : c
                                    ),
                                  }))
                                }
                              />
                              <span className="uppercase">
                                {flag === 'nullable' ? t.nullableLabel : flag}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-3 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {t.inspectorHint}
              </p>
            )}
          </aside>
        )}

        {(viewMode === 'code' || viewMode === 'split') && (
          <div className="flex flex-col rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="font-display text-xs font-semibold text-slate-900 dark:text-white">
                {t.codeHeading}
              </span>
              <span className="text-[11px] text-slate-500 dark:text-slate-400">{t.codeHint}</span>
            </div>
            <textarea
              value={source}
              onChange={(e) => onChangeSource(e.target.value)}
              rows={viewMode === 'split' ? 18 : 16}
              spellCheck={false}
              className="min-h-[380px] flex-1 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-3 font-mono text-xs leading-relaxed text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:focus:ring-indigo-950"
            />
          </div>
        )}
      </div>
    </div>
  );
}
