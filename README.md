# MyAgents HQ — Virtual AI Office & Autonomous Assistant

Aplikasi **Kantor Virtual AI** berbasis **Next.js 16 (App Router + Turbopack) + React 19 + TypeScript + Tailwind CSS 4** yang terletak di folder `app/`.

---

## Ringkasan Arsitektur & Fitur Aktif

- **Kantor Virtual 2D Isometrik & Room Chat** (`app/src/app/page.tsx`, `app/src/components/office/IsometricOffice2D.tsx`, `app/src/components/office/OfficeHUD.tsx`):
  - 7 karyawan AI dengan alur approval **✅ Lakukan / ✔ Selesai**, Projects Hub, tab **🔌 Koneksi**, dan bilingual **ID / EN**.
  - **Zero dummy data**: seluruh metrik, task, project, dan bukti tugas berasal dari data asli.
- **Hidayati — Owner Assistant** (`app/src/lib/agents/maya.ts`):
  - Mengelola rencana, task, memori jangka panjang, pengingat otomatis, riset web & perbandingan harga, delegasi nyata ke 6 spesialis Marketing, serta **mandiri membuat & meng-update project** (`create_project`, `update_project`, `delete_project`).
- **Tim Marketing (6 Spesialis)** (`app/src/lib/agents/specialist.ts`):
  - **Nadia (Threads)** — integrasi resmi **Meta Threads Graph API** (`app/src/lib/integrations/threads.ts`) dengan **Anti-Ban Guard** (maks 4 post/hari, 12 reply/hari, cooldown 90 menit, anti-duplikat), riset tren & algoritma Threads, pencarian prospek/klien dinamis (`find_threads_leads`), dan **bukti link + screenshot PNG otomatis**.
  - **Sarah (Instagram)**, **Raka (Reddit)**, **Bima (Facebook)**, **Kira (TikTok)**, **Dion (YouTube)** — sadar konteks project aktif Boss, riset web live, dan bukti link/screenshot.
- **Multi-LLM Free Router + Auto-Failover** (`app/src/lib/llm/router.ts`):
  - Mendukung Google Gemini, Groq, NVIDIA NIM, OpenRouter, Cerebras, GitHub Models, dan Ollama lokal dengan failover otomatis saat rate-limit (`429`).
- **Telegram 2-Arah + Check-In Proaktif Otomatis** (`app/src/lib/integrations/telegramPoller.ts`, `app/src/lib/scheduler/reminderScheduler.ts`):
  - Polling lokal 2-arah tanpa ngrok + check-in proaktif otomatis mengingatkan project & task pada jam WIB terjadwal (default `09:00`, `14:00`, `19:00` WIB).
- **Cloud Database Sync (Neon PostgreSQL HTTPS)** (`app/src/lib/db/postgres.ts`):
  - Otomatis memakai **`@neondatabase/serverless` via HTTPS (port 443)** untuk Neon (tembus Wi-Fi kantor/kafe yang memblokir port TCP `5432`), `pg` untuk PostgreSQL lain, dan fallback lokal ke `app/data/*.json` bila `DATABASE_URL` kosong.
  - Tabel (`myagents_projects`, `myagents_kv_store`, `myagents_channels`, `myagents_content_jobs`) dibuat otomatis saat pertama kali terkoneksi, plus auto-migrasi dari data JSON lokal.
- **Studio Control Tower (Multi-Channel Personal / Clipper / Animation)** (`app/src/components/office/StudioControlTower.tsx`, `app/src/app/api/studio/route.ts`):
  - Kelola banyak akun lintas niche & platform dalam 1 panel (filter per workspace & per channel dengan warna brand, mode **🛡️ 1 hari 1 post** anti-shadowban untuk akun baru, pipeline konten, serta kolom **✏️ Prompt Ulang / Revisi** langsung di tiap kartu video).
- **Remotion Code-to-Video Engine + Voiceover AI Gratis** (`video-engine/`, `app/src/app/api/studio/render/route.ts`, `app/src/app/api/renders/[filename]/route.ts`):
  - Engine Remotion terisolasi (`1080×1920`, 30fps, H.264) dengan **Dynamic Kurzgesagt Flat-Vector Scenes** (7 template universal + 22 ikon vektor + adegan anomali kustom), subtitle karaoke, BGM marimba bebas hak cipta, dan voiceover Bahasa Indonesia gratis (`edge-tts`: `id-ID-ArdiNeural` / `id-ID-GadisNeural`).
  - Streaming preview langsung di dashboard (HTTP Range 206) + tombol download `.mp4`.
- **Bukti Screenshot Otomatis** (`app/src/lib/tools/browserAutomation.ts`, `app/src/app/api/evidence/[filename]/route.ts`):
  - Menggunakan `playwright-core` + Chrome/Edge/Brave lokal (auto-detect macOS, Windows, Linux).

---

## Cara Running Project Ini (Untuk User & AI Agent di Laptop Lain)

### Prasyarat
- **Node.js 20+** (teruji di Node `v22`) dan **npm**.
- **Python 3** *(untuk voiceover gratis `edge-tts` pada fitur Code-to-Video Remotion)*.
- Browser **Google Chrome / Microsoft Edge / Brave** terpasang *(opsional, untuk fitur bukti screenshot Playwright)*.

### Langkah 1 — Clone atau Pull Repo
```bash
git clone https://github.com/jogels/myAgents.git
cd myAgents
```
*(Jika sudah pernah clone: cukup `git pull` pada branch aktif.)*

### Langkah 2 — Install Semua Dependencies (1 Perintah!)
Perintah ini otomatis meng-install `app/`, `video-engine/` (Remotion), sekaligus membuat Python virtualenv `video-engine/.venv` + `edge-tts` (lintas macOS, Windows, dan Linux):
```bash
cd app
npm run setup:all
```

### Langkah 3 — Siapkan File Environment (`app/.env.local`)
Pilih salah satu cara berikut:

- **Cara A (Jika file brankas terenkripsi `app/.env.vault` tersedia di repo):**
  ```bash
  npm run env:unlock
  ```
  Masukkan passphrase → `app/.env.local` otomatis pulih lengkap dengan `DATABASE_URL`, token Telegram, dan semua API key LLM.

- **Cara B (Setup manual dari template):**
  ```bash
  cp .env.example .env.local
  ```
  Lalu isi di `app/.env.local`:
  - **Minimal 1 API key LLM gratis** (`GEMINI_API_KEY`, `GROQ_API_KEY`, `NVIDIA_API_KEY`, `OPENROUTER_API_KEY`, `CEREBRAS_API_KEY`, atau `OLLAMA_BASE_URL`).
  - **`DATABASE_URL`** dari Neon PostgreSQL *(opsional — wajib diisi jika ingin sinkronisasi cloud lintas laptop; pastikan password asli `npg_...`, bukan `********`)*.
  - **`TELEGRAM_BOT_TOKEN`** *(opsional — untuk chat 2-arah & pengingat project proaktif di Telegram)*.
  - **`THREADS_ACCESS_TOKEN`** *(opsional — untuk baca insight akun asli & auto-publish Threads aman via Meta Graph API)*.

### Langkah 4 — Jalankan Server Development
```bash
npm run dev
```
Buka di browser: **http://localhost:3000**

*(Untuk mode production: `npm run build && npm run start`)*

### Langkah 5 — Verifikasi Kesehatan Sistem (Khusus AI Agent / Troubleshooting)
Setelah `npm run dev` berjalan, verifikasi dengan:
```bash
curl -sI http://localhost:3000
curl -s http://localhost:3000/api/integrations/status
```
Pastikan:
- `GET /` mengembalikan `HTTP/1.1 200 OK`.
- `integrations.database.connected` bernilai `true` (jika `DATABASE_URL` diisi).
- `integrations.telegram.pollingActive` bernilai `true` (jika `TELEGRAM_BOT_TOKEN` diisi).
- `integrations.browserAutomation.available` bernilai `true` (jika Chrome/Edge terpasang).

---

## Sinkronisasi `.env.local` Antar Laptop Secara Aman

> **PENTING:** Jangan pernah meng-commit `app/.env.local` teks biasa ke GitHub (sudah di-ignore di `.gitignore`) agar tidak diblokir GitHub Push Protection dan mencegah API key di-revoke otomatis.

Gunakan skrip Encrypted Env Vault (`app/scripts/env-vault.mjs`):
1. **Kunci & simpan ke Git** (setiap kali ada perubahan token di `app/.env.local`):
   ```bash
   cd app
   npm run env:lock
   git add .env.vault
   git commit -m "chore: update encrypted env vault"
   git push origin main
   ```
2. **Buka di laptop lain**:
   ```bash
   git pull origin main
   cd app
   npm run env:unlock
   ```

---

## Catatan Khusus untuk AI Agent (Troubleshooting Cepat)

1. **Direktori kerja**: semua perintah `npm` (`install`, `dev`, `build`, `env:lock`, `env:unlock`) harus dijalankan di dalam folder `app/` (atau gunakan `--prefix app`).
2. **Restart setelah edit `.env.local`**: Next.js membaca `.env.local` saat startup — selalu restart `npm run dev` setelah mengubah environment variables.
3. **Jika Turbopack error 500 pada CSS / cache rusak**: hapus folder cache lalu jalankan ulang:
   ```bash
   rm -rf app/.next
   npm run dev --prefix app
   ```
4. **Firewall port `5432` PostgreSQL**: tidak perlu khawatir untuk Neon — `app/src/lib/db/postgres.ts` otomatis memakai `@neondatabase/serverless` via **HTTPS (port 443)**.
5. **Browser Playwright tidak terdeteksi**: isi `BROWSER_EXECUTABLE_PATH` di `app/.env.local` dengan path binary Chrome/Edge/Chromium lokal.
6. **Typecheck sebelum commit**:
   ```bash
   npx --prefix app tsc --noEmit -p app/tsconfig.json
   ```
