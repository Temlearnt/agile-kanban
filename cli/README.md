# FlowBoard CLI (v0.3.0)

FlowBoard CLI menghubungkan backlog FlowBoard di website dengan folder proyek lokal yang dibuka di VS Code atau terminal Ubuntu Linux (Bash/Zsh) / Windows / macOS—dengan perintah bergaya Linux, panduan khusus per peran, dan dokumentasi `.kanban/*.md` otomatis untuk manusia maupun AI coding assistant.

## Instalasi Cepat di Ubuntu Linux (Disarankan)

### Opsi 1 — Memakai Node.js (Ubuntu 22.04 / 24.04+)

```bash
# 1. Pastikan Node.js >= 20 & jq terpasang (opsional jq untuk olah JSON)
sudo apt update && sudo apt install -y nodejs npm jq

# 2. Pasang perintah global `flowboard` dari folder cli/
sudo npm install --global ./cli

# 3. Aktifkan autocomplete Bash di Ubuntu
flowboard completion bash >> ~/.bashrc && source ~/.bashrc
```

### Opsi 2 — Binary Standalone Ubuntu (`flowboard-ubuntu-x64`)

```bash
chmod +x flowboard-ubuntu-x64
sudo mv flowboard-ubuntu-x64 /usr/local/bin/flowboard
flowboard --version
```

## Gambaran alur kerja

1. Login ke FlowBoard atau simpan PAT (`FLOWBOARD_TOKEN`).
2. Tautkan folder proyek lokal ke project key (`flowboard link <key>`).
3. Atur peran kerja Anda (`flowboard role devops|developer|qa|security|pm_po|designer|analyst`).
4. Tarik backlog ke `.kanban/` (`flowboard pull`) — CLI otomatis menghasilkan `.kanban/README.md` dan `.kanban/AI_CONTEXT.md`.
5. Baca, filter, atau ubah task dengan perintah Linux-style (`ls`, `cat`, `grep`, `mv`, `ps`, `stat`, `tail`, `deploy`) atau biarkan AI membaca `.kanban/AI_CONTEXT.md`.
6. Validasi & cek diff (`flowboard validate && flowboard diff`), lalu kirim kembali ke server (`flowboard push`).

---

## Perintah Bergaya Linux (Cepat & Ramah Scripting)

```bash
flowboard ls                           # Daftar semua kartu di .kanban/backlog.json
flowboard ls -s todo -p high -l        # Filter status & prioritas, tampilan panjang
flowboard ls --me -s in_progress -q    # Ambil ID kartu milik Anda saja (cocok untuk pipe)
flowboard ls cols                      # Lihat kolom valid, jumlah kartu & batas WIP
flowboard ls modules                   # Lihat progres selesai per modul/epic
flowboard ls envs | releases | incidents | projects

flowboard cat PP-001                   # Detail lengkap kartu (deskripsi, checklist, PIC, relasi)
flowboard cat PP-001 --json            # Output JSON terstruktur untuk jq / script
flowboard handoff PP-001               # Hasilkan prompt AI Task Handoff + saran branch Git
flowboard handoff PP-001 --out PROMPT.md # Simpan prompt AI ke file Markdown lokal
flowboard verify PP-001                # Cek schema, bebas secret, checklist, blocker & git diff
flowboard verify PP-001 --strict       # Gagal (exit 1) bila checklist atau blocker belum tuntas

flowboard grep "Midtrans" -s todo      # Cari kata kunci pada judul, deskripsi, modul, checklist
flowboard grep "bug" -c                # Hitung jumlah kartu yang cocok

flowboard mv PP-001 review --local     # Pindah kolom di .kanban/backlog.json (aman & refresh .md)
flowboard mv PP-001 review             # Pindah kolom langsung ke server API

flowboard stat                         # Ringkasan project, peran, revision lokal/server, diff & .kanban/*.md
flowboard ps                           # Daftar task aktif (in_progress/review), environment & insiden
flowboard tail -n 20                   # 20 aktivitas audit terbaru
flowboard tail -f                      # Pantau audit log real-time setiap 3 detik (Ctrl+C berhenti)
flowboard deploy production 1.4.2 -s succeeded -c $(git rev-parse --short HEAD)
flowboard validate                     # Cek schema, columnId valid, ID unik, dan bebas secret
flowboard guide                        # Buat/perbarui .kanban/README.md & .kanban/AI_CONTEXT.md offline
```

Mendukung pipe stdin (memakai `-` atau pipe langsung):

```bash
cat flow.mmd | flowboard diagram push DIAG-1 -
cat spec.md | flowboard doc push DOC-1 -
echo "Verified di staging" | flowboard task comment PP-037 -
flowboard handoff PP-001 | xclip -selection clipboard   # Ubuntu X11 salin prompt ke clipboard
```

---

## Mode Peran (`role` & `man`)

Atur peran Anda agar `flowboard man`, `flowboard init`, `flowboard context`, dan `.kanban/README.md` otomatis menampilkan alur perintah yang paling relevan:

```bash
flowboard role devops                  # Alias: ops, sre, infra
flowboard role developer               # Alias: dev
flowboard role qa                      # Alias: tester
flowboard role security                # Alias: sec, secops
flowboard role pm_po                   # Alias: pm, po, owner
flowboard role designer                # Alias: ui, ux
flowboard role analyst                 # Alias: ba

flowboard man                          # Buka cheat-sheet peran aktif Anda
flowboard man devops                   # Buka cheat-sheet khusus DevOps / SRE
```

---

## Isi & Aturan Folder `.kanban/`

Setiap kali menjalankan `link`, `pull`, `push`, `mv --local`, `role`, `init`, atau `guide`, CLI membuat/memperbarui folder `.kanban/`:

| File | Fungsi | Boleh Diedit Manual? |
| :--- | :--- | :--- |
| `.kanban/project.json` | Menyimpan `key` dan `name` proyek tertaut | **Jangan** — ubah melalui `flowboard link <key>` |
| `.kanban/backlog.json` | Snapshot `baseBoard` (pembanding) + `board` (kerja) | **Terbatas** — hanya di dalam `board` (`cards`, `columns`, `modules`, `labels`) |
| `.kanban/README.md` | Konteks proyek aktif, tabel kolom/WIP, modul, PIC, cara baca `backlog.json`, & aturan edit | Diperbarui otomatis oleh CLI |
| `.kanban/AI_CONTEXT.md` | Guardrail ringkas khusus AI agent (VS Code, Cursor, Claude, Copilot) | Diperbarui otomatis oleh CLI |

Ringkasan aturan edit `.kanban/backlog.json`:
- **Selalu baca** `board.columns` & `board.cards` (jangan membaca `baseBoard` untuk status terkini).
- **BOLEH diubah**: `board.cards[*]` (`columnId`, `title`, `description`, `priority`, `workType`, `epic`, `assignee`, `labels`, `checklist`, `startDate`, `dueDate`, `blockedBy`, `isMilestone`, `recurrence`, `customFields`), menambah kartu baru dengan `id` unik & `columnId` valid, atau menambah `board.modules` / `board.labels`.
- **DILARANG diubah**: `baseBoard`, `revision`, `format`, `project`, `pulledAt`, `pushedAt`, `id` kartu yang sudah ada, serta dilarang menulis secret/credential atau source code ke dalam `backlog.json`.
- Setelah mengedit `.kanban/backlog.json`, jalankan `flowboard verify <CARD-ID>` atau `flowboard validate && flowboard diff` sebelum `flowboard push`.

---

## Context Pack per Item (`.flowboard/`)

```bash
npm run flowboard -- init --role developer
npm run flowboard -- pull
npm run flowboard -- context FB-123 --budget 4000 --role qa
npm run flowboard -- context --stats
npm run flowboard -- doctor
```

`init` membuat `.flowboard/INDEX.md`, brief/glossary lokal, konteks peran, folder task, `.state.json`, serta `AGENTS.md`/`CLAUDE.md` jika belum ada (merujuk ke `.kanban/AI_CONTEXT.md`). `context` meminta satu item berdasarkan key stabil ke API dan menyimpannya ke `.flowboard/tasks/`.

## Akses dan keamanan

- Admin dan Developer dapat menarik serta mengirim perubahan backlog.
- Viewer hanya dapat menarik dan membaca backlog.
- Login memakai email dan kata sandi FlowBoard melalui domain `https://agilekanban.vercel.app` (atau `--site <url>` / `FLOWBOARD_SITE_URL`) atau token PAT (`FLOWBOARD_TOKEN=fb_pat_...`).
- CLI berkomunikasi dengan backend website; service role key tidak diperlukan di CLI.
- Push memakai `revision` yang terakhir di-pull. Jika ada konflik revision (`HTTP 409`), snapshot lokal tetap aman; jalankan `flowboard stat`, cadangkan edit lokal, lalu `flowboard pull --force` dan gabungkan sebelum `push` lagi.

## Membuat file executable (Ubuntu Linux / Windows / macOS)

```bash
cd cli
npm run build:ubuntu # Ubuntu Linux -> cli/dist/flowboard-ubuntu-x64
npm run build:exe    # Windows      -> cli/dist/flowboard.exe
npm run build:mac    # macOS        -> cli/dist/flowboard-macos-arm64
```

Pastikan versi di `cli/package.json` dan `cliVersion` di `cli/bin/flowboard.mjs` selalu sama sebelum membuat tag release (`git tag cli-v0.3.0`).

## Menjalankan dari root folder proyek

```bash
npm run flowboard -- login
npm run flowboard -- link primeteam-wahana-459f7b20
npm run flowboard -- role devops
npm run flowboard -- pull
npm run flowboard -- stat
npm run flowboard -- ls -l
npm run flowboard -- validate
npm run flowboard -- push
```
