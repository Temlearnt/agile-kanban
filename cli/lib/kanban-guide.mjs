import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { findBacklogSecrets } from './security.mjs';

export const ROLE_ALIASES = {
  dev: 'developer',
  developer: 'developer',
  qa: 'qa',
  tester: 'qa',
  devops: 'devops',
  ops: 'devops',
  sre: 'devops',
  infra: 'devops',
  designer: 'designer',
  ui: 'designer',
  ux: 'designer',
  analyst: 'analyst',
  ba: 'analyst',
  security: 'security',
  sec: 'security',
  secops: 'security',
  pm: 'pm_po',
  po: 'pm_po',
  pm_po: 'pm_po',
  owner: 'pm_po',
  manager: 'pm_po',
};

export const SUPPORTED_ROLES = [
  'developer',
  'qa',
  'devops',
  'designer',
  'analyst',
  'security',
  'pm_po',
];

export function normalizeCliRole(rawRole, fallback = 'developer') {
  if (!rawRole || typeof rawRole !== 'string') return fallback;
  const key = rawRole.trim().toLowerCase();
  return ROLE_ALIASES[key] || null;
}

export const ROLE_PLAYBOOKS = {
  devops: {
    label: 'DevOps / SRE',
    summary:
      'Gunakan perintah bergaya Linux untuk memantau deploy, environment, insiden, log audit, dan sinkronisasi backlog dari terminal atau pipeline CI/CD.',
    dailyFlow: [
      'flowboard stat                         # Cek status proyek, revision lokal vs server, dan rilis',
      'flowboard ps                           # Lihat task aktif (in_progress/review), env, & insiden',
      'flowboard env ls                       # Cek status environment staging / production',
      'flowboard deploy production 1.4.2 --status succeeded --commit $(git rev-parse --short HEAD)',
      'flowboard tail -f                      # Pantau audit & aktivitas proyek secara real-time',
      'flowboard incident open "Latency spike" --severity critical --env production',
      'flowboard incident close INC-12        # Tutup insiden setelah mitigasi',
    ],
    pipeExamples: [
      'flowboard ls -s in_progress -q         # Ambil ID kartu saja untuk piping script',
      'flowboard cat PP-044 --json            # Output JSON mentah untuk diproses dengan jq',
      'flowboard deploy staging 1.4.2 -o json # Output JSON untuk GitHub Actions / GitLab CI',
    ],
  },
  developer: {
    label: 'Developer / Engineer',
    summary:
      'Tarik backlog lokal ke .kanban/, inspeksi task dengan cepat dari terminal, buat prompt AI handoff terarah, verifikasi DoD sebelum push, lalu sinkronkan.',
    dailyFlow: [
      'flowboard pull                         # Tarik snapshot terbaru ke .kanban/backlog.json',
      'flowboard ls -s todo -l                # Lihat daftar task To Do lengkap dengan PIC & prioritas',
      'flowboard cat PP-001                   # Baca detail kartu, deskripsi, dan checklist',
      'flowboard handoff PP-001               # Generate prompt AI Handoff + saran nama branch Git',
      'flowboard verify PP-001                # Cek schema, checklist, blocker & git diff sebelum PR/push',
      'flowboard mv PP-001 review             # Pindahkan status kartu langsung dari terminal',
      'flowboard push                         # Kirim perubahan .kanban/backlog.json ke server',
    ],
    pipeExamples: [
      'flowboard handoff PP-001 --out PROMPT.md # Simpan AI Task Handoff ke file',
      'flowboard ls --me -s in_progress       # Filter task milik Anda yang sedang berjalan',
      'flowboard mv PP-001 in_progress --local # Edit kolom di .kanban/backlog.json secara aman',
    ],
  },
  qa: {
    label: 'QA / Tester',
    summary:
      'Pantau item siap uji di kolom Review/QA, baca detail acceptance & checklist, verifikasi prasyarat kartu, jalankan suite QA API, serta catat hasil uji langsung dari CLI.',
    dailyFlow: [
      'flowboard ls -s review -l              # Lihat semua task yang masuk antrean Review & QA',
      'flowboard cat PP-037                   # Periksa deskripsi, modul, dan checklist item',
      'flowboard verify PP-037 --strict       # Verifikasi checklist DoD & blocker kartu sudah tuntas',
      'flowboard qa ls                        # Lihat daftar koleksi QA API test',
      'flowboard qa run                       # Jalankan seluruh QA API test (exit 1 jika ada yang gagal)',
      'flowboard task comment PP-037 "Verified di staging" # Tambah komentar verifikasi QA',
      'flowboard mv PP-037 done               # Pindahkan kartu ke Done setelah lulus QA',
    ],
    pipeExamples: [
      'flowboard qa run --json                # Output JSON hasil QA untuk pipeline CI/CD',
      'flowboard grep "QRIS" -s todo          # Cari skenario uji terkait fitur tertentu',
    ],
  },
  security: {
    label: 'Security / AppSec',
    summary:
      'Audit perubahan backlog, pastikan tidak ada kebocoran secret sebelum push, dan pantau event sensitif melalui audit log.',
    dailyFlow: [
      'flowboard validate                     # Scan .kanban/backlog.json dari potensi kebocoran secret',
      'flowboard tail -n 50                   # Tinjau 50 aktivitas audit terbaru',
      'flowboard tail -f                      # Pantau audit event secara langsung',
      'flowboard grep "security"              # Cari semua kartu bertopik security / auth',
      'flowboard audit --limit 50 --json      # Ekspor ringkasan audit log ke JSON',
    ],
    pipeExamples: [
      'flowboard validate --json              # Integrasikan secret & schema check di pre-commit hook',
    ],
  },
  pm_po: {
    label: 'PM / Product Owner',
    summary:
      'Pantau progres modul dan backlog, buat item baru, perbarui dokumen requirement, dan tinjau histori perubahan proyek.',
    dailyFlow: [
      'flowboard stat                         # Ringkasan progres, revision, dan rilis proyek',
      'flowboard ls modules                   # Lihat progres selesai per modul / epic',
      'flowboard ls cols                      # Lihat distribusi jumlah kartu dan batas WIP tiap kolom',
      'flowboard task new "Judul fitur" --type feature --priority high --column backlog',
      'flowboard doc search "QRIS"            # Cari dokumen proyek yang tersimpan',
      'flowboard release ls                   # Lihat riwayat versi rilis',
    ],
    pipeExamples: [
      'flowboard ls -l --json                 # Ekspor seluruh daftar kartu untuk pelaporan',
    ],
  },
  designer: {
    label: 'UI/UX Designer',
    summary:
      'Telusuri task antarmuka, baca konteks item, dan kelola dokumen atau diagram alur desain langsung dari CLI.',
    dailyFlow: [
      'flowboard ls -m "UI" -l                # Cari kartu terkait UI/UX',
      'flowboard cat PP-006                   # Baca detail kebutuhan tampilan & checklist',
      'flowboard diagram new "Alur Kasir" --file flow.mmd',
      'flowboard task comment PP-006 "Link desain diperbarui"',
    ],
    pipeExamples: [
      'cat flow.mmd | flowboard diagram push DIAG-1 - # Update diagram via pipe stdin',
    ],
  },
  analyst: {
    label: 'System / Business Analyst',
    summary:
      'Kelola dokumentasi user story, diagram arsitektur, glossary domain, dan sinkronisasi spesifikasi backlog.',
    dailyFlow: [
      'flowboard pull                         # Sinkronkan backlog ke .kanban/backlog.json',
      'flowboard doc new "Spec QRIS" --type user_story --file spec.md',
      'flowboard doc search "QRIS"            # Cari dokumen proyek',
      'flowboard ls modules                   # Tinjau struktur modul proyek',
      'flowboard grep "validasi"              # Lacak item terkait aturan bisnis tertentu',
    ],
    pipeExamples: [
      'cat spec.md | flowboard doc push DOC-1 - # Pipe dokumen Markdown dari stdin',
    ],
  },
};

export function cardAssigneeName(card) {
  if (!card) return 'Unassigned';
  if (typeof card.assignee === 'string') return card.assignee.trim() || 'Unassigned';
  if (card.assignee && typeof card.assignee === 'object' && typeof card.assignee.name === 'string') {
    return card.assignee.name.trim() || 'Unassigned';
  }
  return 'Unassigned';
}

export function cardEpicName(card) {
  if (!card) return '';
  if (typeof card.epic === 'string' && card.epic.trim()) return card.epic.trim();
  if (typeof card.module === 'string' && card.module.trim()) return card.module.trim();
  return '';
}

export function cardLabelNames(card) {
  if (!card || !Array.isArray(card.labels)) return [];
  return card.labels
    .map((entry) => (typeof entry === 'string' ? entry.trim() : String(entry?.name || '').trim()))
    .filter(Boolean);
}

/**
 * Validates .kanban/backlog.json structure, column references, card IDs, and potential secrets.
 */
export function validateBacklogSnapshot(snapshot) {
  const errors = [];
  const warnings = [];

  if (!snapshot || typeof snapshot !== 'object' || Array.isArray(snapshot)) {
    return {
      ok: false,
      errors: ['File .kanban/backlog.json harus berupa JSON object di level root.'],
      warnings: [],
      stats: { cards: 0, columns: 0, modules: 0 },
    };
  }

  if (snapshot.format !== 'flowboard-backlog/v1') {
    errors.push('Field "format" harus bernilai "flowboard-backlog/v1".');
  }
  if (!Number.isInteger(snapshot.revision) || snapshot.revision < 0) {
    errors.push('Field "revision" harus berupa bilangan bulat >= 0 (jangan diubah manual).');
  }
  if (!snapshot.board || typeof snapshot.board !== 'object') {
    errors.push('Field "board" wajib ada dan berupa object.');
    return { ok: false, errors, warnings, stats: { cards: 0, columns: 0, modules: 0 } };
  }

  const columns = Array.isArray(snapshot.board.columns) ? snapshot.board.columns : null;
  const cards = Array.isArray(snapshot.board.cards) ? snapshot.board.cards : null;

  if (!columns || columns.length === 0) {
    errors.push('Field "board.columns" harus berupa array kolom yang tidak kosong.');
  }
  if (!cards) {
    errors.push('Field "board.cards" harus berupa array.');
  }

  const colIds = new Set();
  if (columns) {
    columns.forEach((col, idx) => {
      if (!col || typeof col.id !== 'string' || !col.id.trim()) {
        errors.push(`board.columns[${idx}] wajib memiliki "id" string.`);
      } else {
        colIds.add(col.id.trim());
      }
    });
  }

  const seenCardIds = new Set();
  const validPriorities = new Set(['urgent', 'high', 'medium', 'low', 'none', 'critical']);
  let shorthandCount = 0;

  if (cards) {
    cards.forEach((card, idx) => {
      if (!card || typeof card !== 'object') {
        errors.push(`board.cards[${idx}] bukan object valid.`);
        return;
      }
      const id = typeof card.id === 'string' ? card.id.trim() : '';
      if (!id) {
        errors.push(`board.cards[${idx}] wajib memiliki "id" string unik.`);
      } else if (seenCardIds.has(id)) {
        errors.push(`Duplikat id kartu "${id}" pada board.cards[${idx}].`);
      } else {
        seenCardIds.add(id);
      }

      if (typeof card.title !== 'string' || !card.title.trim()) {
        errors.push(`Kartu "${id || idx}" wajib memiliki "title" string.`);
      }
      if (typeof card.columnId !== 'string' || !card.columnId.trim()) {
        errors.push(`Kartu "${id || idx}" wajib memiliki "columnId".`);
      } else if (colIds.size > 0 && !colIds.has(card.columnId.trim())) {
        errors.push(
          `Kartu "${id || idx}" memakai columnId "${card.columnId}" yang tidak ada di board.columns (${[...colIds].join(', ')}).`
        );
      }
      if (card.priority !== undefined && typeof card.priority === 'string') {
        if (!validPriorities.has(card.priority.trim().toLowerCase())) {
          warnings.push(`Kartu "${id || idx}" memakai priority "${card.priority}" (akan dinormalisasi ke "none").`);
        }
      }
      if (
        typeof card.assignee === 'string' ||
        (Array.isArray(card.labels) && card.labels.some((l) => typeof l === 'string')) ||
        (!card.epic && typeof card.module === 'string')
      ) {
        shorthandCount += 1;
      }
    });
  }

  if (shorthandCount > 0) {
    warnings.push(
      `${shorthandCount} kartu memakai format ringkas (string assignee/labels/module); server & web akan menormalisasi otomatis saat push.`
    );
  }

  const secretFindings = findBacklogSecrets(snapshot.board);
  if (secretFindings.length > 0) {
    errors.push(
      `Terdeteksi data menyerupai secret/credential pada: ${secretFindings.slice(0, 5).join(', ')}. Hapus sebelum push.`
    );
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      cards: cards ? cards.length : 0,
      columns: columns ? columns.length : 0,
      modules: Array.isArray(snapshot.board.modules) ? snapshot.board.modules.length : 0,
    },
  };
}

function summarizeBoardForDocs(snapshot, projectMeta) {
  const board = snapshot?.board || {};
  const columns = Array.isArray(board.columns) ? board.columns : [];
  const cards = Array.isArray(board.cards) ? board.cards : [];
  const modulesRaw = Array.isArray(board.modules) ? board.modules : [];

  const colRows = columns.map((col) => {
    const count = cards.filter((c) => c?.columnId === col.id && !c?.archived).length;
    const wip = col.wipLimit === null || col.wipLimit === undefined ? 'tanpa batas' : String(col.wipLimit);
    return `| \`${col.id}\` | ${col.name || col.id} | ${wip} | ${count} |`;
  });

  const modNames = new Set();
  for (const m of modulesRaw) {
    const name = typeof m === 'string' ? m.trim() : String(m?.name || '').trim();
    if (name) modNames.add(name);
  }
  for (const c of cards) {
    const epic = cardEpicName(c);
    if (epic) modNames.add(epic);
  }

  const assigneeCounts = new Map();
  for (const c of cards) {
    const name = cardAssigneeName(c);
    assigneeCounts.set(name, (assigneeCounts.get(name) || 0) + 1);
  }

  const labelCounts = new Map();
  for (const c of cards) {
    for (const lbl of cardLabelNames(c)) {
      labelCounts.set(lbl, (labelCounts.get(lbl) || 0) + 1);
    }
  }

  return {
    projectKey: snapshot?.project?.key || projectMeta?.key || 'belum-ditautkan',
    projectName: snapshot?.project?.name || projectMeta?.name || snapshot?.project?.key || projectMeta?.key || 'Proyek FlowBoard',
    revision: Number.isInteger(snapshot?.revision) ? snapshot.revision : null,
    pulledAt: snapshot?.pulledAt || null,
    pushedAt: snapshot?.pushedAt || null,
    totalCards: cards.length,
    colRows,
    modules: [...modNames],
    assignees: [...assigneeCounts.entries()].sort((a, b) => b[1] - a[1]),
    labels: [...labelCounts.entries()].sort((a, b) => b[1] - a[1]),
    validColIds: columns.map((c) => c.id).filter(Boolean),
  };
}

export function buildKanbanReadmeMarkdown({ snapshot = null, projectMeta = null, activeRole = 'developer' }) {
  const info = summarizeBoardForDocs(snapshot, projectMeta);
  const roleBook = ROLE_PLAYBOOKS[activeRole] || ROLE_PLAYBOOKS.developer;

  const columnSection = info.colRows.length
    ? [
        '| `columnId` (Nilai Valid) | Nama Kolom | Batas WIP | Jumlah Kartu |',
        '| :--- | :--- | :--- | ---: |',
        ...info.colRows,
      ].join('\n')
    : '_Snapshot belum ditarik. Jalankan `flowboard pull` untuk memuat daftar `columnId` resmi proyek ini._';

  const modulesSection = info.modules.length
    ? info.modules.map((m) => `- **${m}**`).join('\n')
    : '- _Belum ada modul terdaftar (dapat diisi pada field `epic` atau `board.modules`)._';

  const assigneesSection = info.assignees.length
    ? info.assignees.map(([name, count]) => `- ${name} (${count} kartu)`).join('\n')
    : '- _Belum ada PIC tercatat._';

  return `# Folder \`.kanban/\` — Panduan Proyek, Cara Baca JSON & Aturan Edit

> Dokumen ini dibuat otomatis oleh FlowBoard CLI agar manusia maupun AI coding assistant memahami konteks proyek, cara membaca \`backlog.json\`, bagian yang **boleh** dan **tidak boleh** diubah, serta alur perubahan yang aman.

## 1. Konteks Proyek Aktif

- **Nama Proyek**: ${info.projectName}
- **Project Key**: \`${info.projectKey}\`
- **Revision Terakhir**: ${info.revision !== null ? `\`r${info.revision}\`` : '_belum pull (jalankan `flowboard pull`)_'}
- **Total Kartu**: ${info.totalCards}
- **Peran CLI Aktif**: \`${activeRole}\` (${roleBook.label})
${info.pulledAt ? `- **Terakhir Pull**: \`${info.pulledAt}\`\n` : ''}${info.pushedAt ? `- **Terakhir Push**: \`${info.pushedAt}\`\n` : ''}
### Daftar File di \`.kanban/\`

| File | Fungsi | Boleh Diedit Manual? |
| :--- | :--- | :--- |
| \`project.json\` | Menyimpan \`key\` dan \`name\` proyek yang ditautkan ke folder ini | **Jangan** — ubah hanya lewat \`flowboard link <key>\` |
| \`backlog.json\` | Snapshot backlog proyek (\`baseBoard\` pembanding diff + \`board\` kerja) | **Terbatas** — hanya \`board.cards\`, \`board.columns\`, \`board.modules\`, \`board.labels\` |
| \`README.md\` | Panduan lengkap proyek & aturan \`.kanban/\` untuk tim & AI | Diperbarui otomatis saat \`pull\` / \`push\` / \`guide\` |
| \`AI_CONTEXT.md\` | Ringkasan skema JSON & guardrail ringkas khusus AI coding agent | Diperbarui otomatis saat \`pull\` / \`push\` / \`guide\` |

### Kolom Kanban Aktif (\`columnId\`)

${columnSection}

### Modul / Epic Proyek

${modulesSection}

### PIC / Assignee Terdaftar

${assigneesSection}

---

## 2. Cara Membaca \`backlog.json\`

Struktur root \`backlog.json\`:

\`\`\`jsonc
{
  "format": "flowboard-backlog/v1",
  "project": { "key": "${info.projectKey}", "name": "${info.projectName}" },
  "revision": ${info.revision ?? 1},
  "pulledAt": "ISO-8601 timestamp",
  "baseBoard": { "...": "Snapshot terakhir dari server (pembanding diff & lock)" },
  "board": {
    "schemaVersion": 2,
    "columns": [ { "id": "backlog", "name": "Backlog", "wipLimit": null, "color": "#64748B" } ],
    "modules": [ { "id": "mod-...", "name": "Nama Modul", "color": "#5B55EA", "pinned": false } ],
    "labels":  [ { "id": "lbl-...", "name": "Docs", "color": "#0284C7" } ],
    "cards":   [ { "...": "Daftar item tugas — lihat struktur di bawah" } ],
    "history": [],
    "comments": []
  }
}
\`\`\`

### Cara Cepat Membaca untuk AI & Manusia
1. **Jangan baca \`baseBoard\`** untuk mengetahui status tugas terbaru — \`baseBoard\` adalah arsip pembanding. Selalu baca **\`board.columns\`** lalu **\`board.cards\`**.
2. Cocokkan \`card.columnId\` dengan \`board.columns[*].id\` untuk mengetahui status posisi kartu.
3. Gunakan CLI agar lebih hemat token dan bebas risiko salah parse:
   - \`flowboard ls -l\` — daftar semua kartu dari \`backlog.json\`
   - \`flowboard cat <ID>\` — baca detail 1 kartu (deskripsi, checklist, PIC, tanggal)
   - \`flowboard grep "<kata>"\` — cari kartu menurut judul/deskripsi/modul

### Struktur Field pada \`board.cards[]\`

| Field | Tipe | Nilai Valid / Catatan |
| :--- | :--- | :--- |
| \`id\` | \`string\` | ID unik kartu (mis. \`PP-001\`). **Wajib ada & unik.** |
| \`title\` | \`string\` | Judul tugas singkat & jelas. |
| \`description\` | \`string\` | Deskripsi teknis / acceptance criteria. |
| \`columnId\` | \`string\` | Harus salah satu dari: ${info.validColIds.length ? info.validColIds.map((c) => `\`${c}\``).join(', ') : '`backlog`, `todo`, `in_progress`, `review`, `done`'}. |
| \`priority\` | \`string\` | \`"urgent"\` \| \`"high"\` \| \`"medium"\` \| \`"low"\` \| \`"none"\`. |
| \`workType\` | \`string\` | \`"feature"\` \| \`"bug"\` \| \`"task"\` \| \`"spike"\`. |
| \`epic\` | \`string\` | Nama modul/epic (juga menerima \`module\` jika format ringkas). |
| \`assignee\` | \`object \\| string \\| null\` | Disarankan \`{ "name": "Nama", "initials": "NM" }\` (teks \`"Nama"\` atau \`null\` juga diterima). |
| \`labels\` | \`array\` | Daftar \`{ "id", "name", "color" }\` atau array string seperti \`["API", "backend"]\`. |
| \`checklist\` | \`array\` | Daftar \`{ "id": "cl-1", "text": "...", "completed": false }\`. |
| \`startDate\`, \`dueDate\` | \`string\` | Format tanggal \`YYYY-MM-DD\`. |
| \`blockedBy\` | \`string[]\` | Daftar \`id\` kartu lain yang memblokir kartu ini. |
| \`isMilestone\` | \`boolean\` | Tandai sebagai tonggak rilis (*diamond marker*) pada Gantt Chart. |
| \`recurrence\` | \`object\` | Pola ulang otomatis: \`{ "frequency": "none" \| "daily" \| "weekly" \| "monthly", "interval": 1 }\`. |
| \`customFields\` | \`object\` | Nilai *custom field* proyek (key -> string/number/boolean). |
| \`visibility\` | \`string\` | \`"internal"\` \| \`"shared"\` \| \`"confidential"\`. |

---

## 3. Apa yang BOLEH & TIDAK BOLEH Diubah

### BOLEH Diubah (hanya di dalam \`board\`)
- Mengubah \`board.cards[*].columnId\` untuk memindahkan progres kartu (wajib memakai ID kolom yang valid).
- Mengubah \`title\`, \`description\`, \`priority\`, \`workType\`, \`epic\`, \`assignee\`, \`labels\`, \`checklist\`, \`startDate\`, \`dueDate\`, \`blockedBy\`.
- Menambah kartu baru ke \`board.cards[]\` dengan \`id\` baru yang belum dipakai dan \`columnId\` yang valid.
- Menambah modul baru di \`board.modules\` atau label baru di \`board.labels\`.

### DILARANG Diubah
- **DILARANG mengubah \`baseBoard\`** — jika \`baseBoard\` ikut diubah, \`flowboard diff\` tidak bisa mendeteksi perubahan Anda dengan akurat.
- **DILARANG mengubah \`revision\`, \`format\`, \`project\`, \`pulledAt\`, atau \`pushedAt\`** — \`revision\` dipakai untuk *optimistic locking* agar tidak menimpa edit anggota tim lain secara diam-diam.
- **DILARANG mengubah \`id\` kartu yang sudah ada** — mengubah \`id\` dianggap menghapus kartu lama dan membuat kartu baru sehingga komentar, histori, serta laporan bug/QA terputus.
- **DILARANG menaruh secret / kredensial / API key / password / token** atau potongan source code sensitif di dalam \`backlog.json\`.
- **DILARANG mengedit \`project.json\` secara manual** kecuali lewat perintah \`flowboard link <project-key>\`.

---

## 4. Cara Mengubah \`backlog.json\` dengan Aman

### Opsi A — Cara Paling Aman (Lewat Perintah CLI, tanpa edit JSON mentah)
\`\`\`bash
flowboard pull                            # 1. Tarik versi terbaru
flowboard mv PP-001 review --local        # 2. Pindah kolom di backlog.json lokal secara aman
flowboard validate                        # 3. Cek validasi schema, kolom & bebas secret
flowboard diff                            # 4. Tinjau perubahan dibanding baseBoard
flowboard push                            # 5. Kirim ke server
\`\`\`
_(Atau ubah langsung ke server tanpa perlu \`backlog.json\`: \`flowboard mv PP-001 review\` / \`flowboard task new "..."\`)_

### Opsi B — Edit Langsung \`board.cards\` di \`backlog.json\` (atau oleh AI Agent)
1. Pastikan sudah menjalankan \`flowboard pull\` terlebih dahulu.
2. Edit **hanya** array \`board.cards\` (jangan sentuh \`baseBoard\` maupun \`revision\`).
3. Jika menambah kartu baru, gunakan format lengkap atau ringkas, pastikan \`id\` unik dan \`columnId\` ada di \`board.columns\`.
4. Wajib jalankan \`flowboard validate\` lalu \`flowboard diff\` sebelum \`flowboard push\`.
5. Jika \`push\` gagal dengan **Konflik revision (HTTP 409)**, jangan ubah angka \`revision\` manual — jalankan \`flowboard status\`, cadangkan editan Anda, jalankan \`flowboard pull --force\`, gabungkan editan di atas \`board.cards\` terbaru, lalu \`flowboard push\`.

---

## 5. Perintah CLI Nyaman untuk Peran Aktif (\`${activeRole}\`)

> Jalankan \`flowboard man <role>\` (mis. \`flowboard man devops\`, \`flowboard man qa\`, \`flowboard man developer\`) kapan saja untuk membuka panduan cepat per peran.

\`\`\`bash
${roleBook.dailyFlow.join('\n')}
\`\`\`
`;
}

export function buildKanbanAiContextMarkdown({ snapshot = null, projectMeta = null }) {
  const info = summarizeBoardForDocs(snapshot, projectMeta);
  const validColsText = info.validColIds.length
    ? info.validColIds.map((c) => `\`${c}\``).join(', ')
    : '`backlog`, `todo`, `in_progress`, `review`, `done`';

  return `# AI_CONTEXT.md — Panduan AI Membaca & Mengubah \`.kanban/\`

File ini adalah instruksi langsung untuk AI coding assistant (VS Code, Cursor, Claude, Copilot, Windsurf) saat bekerja dengan folder \`.kanban/\` pada proyek **${info.projectName}** (\`${info.projectKey}\`).

## Aturan Utama Baca Data
1. Untuk memahami daftar tugas, baca **\`backlog.json\` -> \`board.columns\` & \`board.cards\`** (JANGAN baca \`baseBoard\`).
2. Atau jalankan perintah terminal yang lebih hemat token:
   - \`flowboard stat\` (status revisi & proyek)
   - \`flowboard ls -l\` (daftar kartu ringkas)
   - \`flowboard ls -s in_progress -q\` (daftar ID kartu saja)
   - \`flowboard cat <CARD-ID>\` (detail lengkap 1 kartu)
   - \`flowboard grep "<kata>"\` (cari kartu)
3. Lihat \`README.md\` di folder ini untuk daftar modul, PIC, dan statistik proyek saat ini.

## Daftar Nilai Valid Proyek Ini
- **\`columnId\` valid**: ${validColsText}
- **\`priority\` valid**: \`urgent\`, \`high\`, \`medium\`, \`low\`, \`none\`
- **\`workType\` valid**: \`feature\`, \`bug\`, \`task\`, \`spike\`
- **Modul aktif**: ${info.modules.length ? info.modules.join(', ') : '(belum ada — boleh mengisi field epic sesuai nama modul)'}

## Matriks Hak Edit AI pada \`.kanban/\`
- **BOLEH diubah**:
  - \`board.cards[*].columnId\`, \`title\`, \`description\`, \`priority\`, \`workType\`, \`epic\`, \`assignee\`, \`labels\`, \`checklist\`, \`startDate\`, \`dueDate\`, \`blockedBy\`
  - Menambah item baru ke \`board.cards[]\` dengan \`id\` unik baru dan \`columnId\` valid
  - Menambah nama modul/label ke \`board.modules[]\` atau \`board.labels[]\`
- **DILARANG KERAS diubah**:
  - \`project.json\`
  - \`backlog.json\` root fields: \`format\`, \`project\`, \`revision\`, \`pulledAt\`, \`pushedAt\`, \`baseBoard\`
  - \`board.cards[*].id\` pada kartu yang sudah ada
  - Jangan pernah menuliskan password, token, API key, isi \`.env\`, atau source code ke dalam \`backlog.json\`

## Alur Kerja Wajib Setelah Mengubah \`.kanban/backlog.json\`
Selalu verifikasi hasil edit Anda sebelum meminta user push:
\`\`\`bash
flowboard verify <CARD-ID> # Cek schema, zero-secret, status blocker, checklist & git diff
flowboard validate         # Pastikan JSON, columnId, id unik, dan zero-secret lolos
flowboard diff             # Tampilkan perubahan terhadap baseBoard
flowboard push             # Sinkronkan ke server (atau serahkan ke user)
\`\`\`
Untuk menghasilkan prompt konteks AI terstruktur 1 kartu, jalankan \`flowboard handoff <CARD-ID>\`.
Untuk memindahkan status kartu tanpa menyentuh JSON mentah, prioritaskan:
\`\`\`bash
flowboard mv <CARD-ID> <columnId> --local
\`\`\`
`;
}

export function buildCliGitBranchSlug(cardId, title) {
  const safeId = String(cardId || 'task')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-|-$/g, '');
  const slug = String(title || 'update')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 36);
  return `feat/${safeId}${slug ? `-${slug}` : ''}`;
}

export function buildCliHandoffPrompt(
  card,
  snapshot = null,
  { projectKey = 'workspace', activeRole = 'developer' } = {}
) {
  const board = snapshot?.board || { columns: [], cards: [] };
  const columns = Array.isArray(board.columns) ? board.columns : [];
  const allCards = Array.isArray(board.cards) ? board.cards : [];
  const colName = columns.find((c) => c?.id === card?.columnId)?.name || card?.columnId || 'backlog';
  const branch = buildCliGitBranchSlug(card?.id, card?.title);
  const epic = cardEpicName(card) || '-';
  const assignee = cardAssigneeName(card);
  const labels = cardLabelNames(card);
  const checklistLines =
    Array.isArray(card?.checklist) && card.checklist.length > 0
      ? card.checklist
          .map(
            (i) =>
              `- [${i?.completed ? 'x' : ' '}] ${i?.text || ''}${
                i?.assignee ? ` (@${i.assignee})` : ''
              }${i?.priority ? ` [${i.priority}]` : ''}${i?.dueDate ? ` (due ${i.dueDate})` : ''}`
          )
          .join('\n')
      : '- (Tidak ada checklist subtugas)';

  const blockerLines =
    Array.isArray(card?.blockedBy) && card.blockedBy.length > 0
      ? card.blockedBy
          .map((bid) => {
            const b = allCards.find((c) => c?.id === bid);
            return `- ${bid}: ${b?.title || 'Card'} (${b?.columnId || '?'})`;
          })
          .join('\n')
      : '- Tidak ada blocker';

  const customFieldLines =
    card?.customFields && typeof card.customFields === 'object' && Object.keys(card.customFields).length > 0
      ? Object.entries(card.customFields)
          .map(([k, v]) => `- ${k}: ${String(v)}`)
          .join('\n')
      : '';

  return {
    branch,
    prompt: [
      `# AI Coding Task Handoff — [${card?.id}] ${card?.title || ''}`,
      '',
      `- **Project:** \`${snapshot?.project?.key || projectKey}\``,
      `- **Role Focus:** \`${activeRole}\``,
      `- **Suggested Git Branch:** \`git checkout -b ${branch}\``,
      `- **Stage:** ${colName} | **Priority:** ${card?.priority || 'medium'} | **Type:** ${card?.workType || 'task'}`,
      `- **Epic/Module:** ${epic} | **Assignee:** ${assignee}`,
      labels.length ? `- **Labels:** ${labels.join(', ')}` : '',
      `- **Schedule:** ${card?.startDate || '-'} -> ${card?.dueDate || '-'} | **Estimate:** ${card?.estimatedHours ?? '-'}h`,
      '',
      '## Specification & Acceptance Context',
      card?.description?.trim() || '_Belum ada deskripsi rinci._',
      '',
      '## Definition of Done / Checklist',
      checklistLines,
      '',
      '## Upstream Dependencies / Blockers',
      blockerLines,
      ...(customFieldLines ? ['', '## Custom Fields', customFieldLines] : []),
      '',
      '## Guardrails (.kanban/AI_CONTEXT.md)',
      '- Baca `.kanban/AI_CONTEXT.md` dan ikuti konvensi arsitektur repo saat ini.',
      `- Jalankan \`flowboard verify ${card?.id || '<CARD-ID>'}\` setelah selesai sebelum commit/push.`,
      '- Jangan ubah `baseBoard`, `revision`, atau `id` kartu secara manual, dan jangan sertakan API key/secret.',
    ]
      .filter((line) => line !== undefined && line !== '')
      .join('\n'),
  };
}

function isDoneCol(colId, colName = '') {
  return /(done|complete|selesai|closed|verified|launched)/i.test(`${colId || ''} ${colName || ''}`);
}

export function evaluateCliCardVerify({
  cardId = '',
  snapshot = null,
  gitStatusLines = [],
  gitDiffStat = '',
  strict = false,
} = {}) {
  const errors = [];
  const warnings = [];
  const validation = snapshot ? validateBacklogSnapshot(snapshot) : { ok: false, errors: ['Snapshot .kanban/backlog.json tidak ditemukan.'], warnings: [], stats: { cards: 0, columns: 0, modules: 0 } };
  if (!validation.ok) errors.push(...validation.errors);
  if (validation.warnings?.length) warnings.push(...validation.warnings);

  const cards = Array.isArray(snapshot?.board?.cards) ? snapshot.board.cards : [];
  const columns = Array.isArray(snapshot?.board?.columns) ? snapshot.board.columns : [];
  const colNameById = new Map(columns.map((c) => [c?.id, c?.name || c?.id]));

  let card = null;
  if (cardId) {
    const targetLow = cardId.trim().toLowerCase();
    card = cards.find((c) => String(c?.id || '').toLowerCase() === targetLow) || null;
    if (!card) {
      errors.push(`Kartu "${cardId}" tidak ditemukan pada backlog.`);
    }
  }

  let checklistDone = 0;
  let checklistTotal = 0;
  const pendingChecklist = [];
  const blockersPending = [];

  if (card) {
    const checklist = Array.isArray(card.checklist) ? card.checklist : [];
    checklistTotal = checklist.length;
    for (const item of checklist) {
      if (item?.completed) checklistDone += 1;
      else pendingChecklist.push(String(item?.text || '(Checklist item)'));
    }
    if (pendingChecklist.length > 0) {
      const msg = `${pendingChecklist.length}/${checklistTotal} checklist pada ${card.id} belum selesai.`;
      if (strict) errors.push(msg);
      else warnings.push(msg);
    }

    const blockers = Array.isArray(card.blockedBy) ? card.blockedBy : [];
    for (const bid of blockers) {
      const blockerCard = cards.find((c) => c?.id === bid);
      if (!blockerCard) {
        blockersPending.push({ id: bid, status: 'missing', title: 'Kartu tidak ditemukan' });
      } else if (!isDoneCol(blockerCard.columnId, colNameById.get(blockerCard.columnId) || '')) {
        blockersPending.push({ id: blockerCard.id, status: blockerCard.columnId, title: blockerCard.title });
      }
    }
    if (blockersPending.length > 0) {
      const msg = `${blockersPending.length} blocker belum selesai: ${blockersPending.map((b) => `${b.id} (${b.status})`).join(', ')}.`;
      if (strict) errors.push(msg);
      else warnings.push(msg);
    }
  }

  return {
    ok: errors.length === 0,
    strict,
    card: card
      ? {
          id: card.id,
          title: card.title,
          columnId: card.columnId,
          priority: card.priority || 'none',
          branchSlug: buildCliGitBranchSlug(card.id, card.title),
        }
      : null,
    validation,
    checklistDone,
    checklistTotal,
    pendingChecklist,
    blockersPending,
    gitStatusLines: Array.isArray(gitStatusLines) ? gitStatusLines : [],
    gitDiffStat: String(gitDiffStat || '').trim(),
    warnings,
    errors,
  };
}

export async function syncKanbanGuides({
  kanbanDir = path.join(process.cwd(), '.kanban'),
  snapshot = null,
  projectMeta = null,
  activeRole = 'developer',
} = {}) {
  await mkdir(kanbanDir, { recursive: true });
  const readme = buildKanbanReadmeMarkdown({ snapshot, projectMeta, activeRole });
  const aiContext = buildKanbanAiContextMarkdown({ snapshot, projectMeta });
  const readmePath = path.join(kanbanDir, 'README.md');
  const aiContextPath = path.join(kanbanDir, 'AI_CONTEXT.md');
  await Promise.all([
    writeFile(readmePath, readme, 'utf8'),
    writeFile(aiContextPath, aiContext, 'utf8'),
  ]);
  return { readmePath, aiContextPath };
}
