# Monitoring Akun Claude — Ngampus

Dashboard internal Ngampus untuk pencatatan jadwal akses pengguna, pengelolaan akun Claude (masing-masing 5 slot jadwal administratif), kalender monitoring harian/mingguan/bulanan, agenda logout, dan laporan okupansi dalam zona waktu **WIB (Asia/Jakarta)**.

> **Batas produk:** Aplikasi ini hanya mencatat jadwal administratif yang diinput admin untuk penggunaan yang diotorisasi. Aplikasi **tidak** mengakses sesi, cookie, token, atau API Claude, dan **tidak** melakukan auto-logout maupun pengiriman WhatsApp otomatis.

---

## Teknologi

- **Framework:** Next.js 16 (App Router), React 19, TypeScript strict
- **Styling:** Tailwind CSS v4 (Navy `#142B42`, Teal `#176970`, Background `#F8FAFC`)
- **Database & Auth:** Supabase PostgreSQL (`btree_gist` exclusion constraint) & Supabase Auth (`@supabase/ssr`)
- **Validasi & Form:** Zod, React Hook Form, `libphonenumber-js` (E.164 WhatsApp)
- **Visualisasi & Ekspor:** Recharts, ExcelJS (`.xlsx`), CSV aman dari formula injection
- **Testing:** Vitest

---

## Setup Lokal & Supabase

### 1. Prasyarat
- Node.js `>= 22` (diuji pada `v24.14.0`) dan `npm`
- Proyek Supabase (atau Supabase lokal)

### 2. Instalasi
```bash
npm ci
```

### 3. Konfigurasi Environment
Salin `.env.example` menjadi `.env.local`:
```bash
cp .env.example .env.local
```
Isi variabel berikut di `.env.local` (jangan commit `.env.local`):
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

### 4. Migration Database & RLS
Jalankan file migration secara berurutan pada SQL Editor Supabase (atau CLI `supabase db push`):
1. `supabase/migrations/0001_initial_schema.sql` — Skema tabel, index, dan `access_logs_no_overlap` (`EXCLUDE USING gist`).
2. `supabase/migrations/0002_rls_and_rpcs.sql` — RLS policies dan RPC transaksi atomik (`create_account_with_slots`, `create_access_log_safe`, `update_access_log_safe`, `archive_access_log_safe`, `owner_update_member`, `bootstrap_first_owner`).

### 5. Bootstrap Owner Pertama
1. Buat user admin pertama di **Supabase Dashboard → Authentication → Users** (tanpa public signup).
2. Salin `User UID` user tersebut, lalu jalankan di SQL Editor Supabase (sebagai `postgres` / `service_role`):
```sql
select public.bootstrap_first_owner(
  'PASTE-USER-UUID-DI-SINI'::uuid,
  'Nama Owner'
);
```
3. *(Opsional untuk pengembangan lokal)* Jalankan `supabase/seed.sql` untuk mengisi 2 akun dan 5 log contoh fiktif.

### 6. Menjalankan Aplikasi & Pengujian
```bash
npm run dev        # Jalankan development server (http://localhost:3000)
npm run typecheck  # Pemeriksaan TypeScript strict
npm run lint       # ESLint
npm test           # Unit test (waktu WIB, status, normalisasi WA, okupansi, keamanan CSV)
npm run build      # Production build
```

---

## Deploy ke Vercel

1. **Push proyek ke GitHub** (pastikan `.env.local` **tidak** ter-commit — sudah dilindungi oleh `.gitignore`):
   ```bash
   git init
   git branch -M main
   git add .
   git commit -m "feat: monitoring akun claude"
   git remote add origin https://github.com/<username>/<repo>.git
   git push -u origin main
   ```
2. **Import di Vercel Dashboard** (`https://vercel.com/new`):
   - Pilih repository GitHub Anda (Framework Preset: **Next.js**).
   - Pada bagian **Environment Variables**, tambahkan:
     - `NEXT_PUBLIC_SUPABASE_URL` = URL proyek Supabase Anda
     - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = Publishable / Anon key Supabase Anda
   - Klik **Deploy**.
3. **Update Auth Redirect di Supabase Dashboard**:
   - Buka **Authentication → URL Configuration**.
   - Atur **Site URL** ke domain Vercel Anda (misalnya `https://monitoring-akun-claude.vercel.app`).
   - Tambahkan `https://monitoring-akun-claude.vercel.app/**` ke **Redirect URLs**.

---

## Checklist Sebelum Produksi
- Aktifkan HTTPS dan atur **Site URL** serta **Redirect URLs** di Supabase Auth ke domain produksi (`/login`).
- Pastikan seluruh admin ditambahkan melalui **Supabase Auth** lalu diaktifkan perannya oleh Owner di `/settings` (atau SQL `profiles`).
- Tinjau kebijakan retensi dan backup database berkala.
- **Asumsi baseline v1:**
  - Kapasitas tetap **5 slot** per akun.
  - Paket: Harian (24 jam), Mingguan (168 jam), Bulanan (720 jam / 30 hari), Custom (manual).
  - Blok minggu laporan/kalender mengikuti Excel (1–7, 8–14, 15–21, 22–28, 29–akhir bulan).
  - Berakhirnya jadwal adalah pengingat administratif, bukan bukti sesi Claude sudah dicabut.
