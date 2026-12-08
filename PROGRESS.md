# Progress — Monitoring Akun Claude

- **Fase sekarang:** Fase 8 — Handoff & Verifikasi Akhir (Aplikasi siap dijalankan setelah konfigurasi Supabase)
- **Checklist selesai:**
  - [x] Fase 0: Audit repo, pindahkan scaffold Next.js 16.5.1 ke root, inisialisasi `PROGRESS.md`.
  - [x] Fase 1: Foundation (design system Navy `#142B42` & Teal `#176970`, app shell collapsible, mobile drawer, topbar WIB, UI primitives).
  - [x] Fase 2: Migration database (`0001_initial_schema.sql`, `0002_rls_and_rpcs.sql`), `btree_gist` exclusion constraint (`access_logs_no_overlap`), RLS policies, RPC transaksi atomik, `bootstrap_first_owner`, dan `supabase/seed.sql`.
  - [x] Fase 3: Utilitas waktu WIB (`Asia/Jakarta`), paket 24/168/720 jam, status akses dinamis, normalisasi E.164 WhatsApp (`libphonenumber-js`), validasi bentrok, CRUD Akun & 5 Slot (`/accounts`, `/accounts/[id]`), CRUD Log Pengguna (`/users`) dengan optimistic concurrency (`updated_at`) & soft delete.
  - [x] Fase 4: Kalender Monitoring 5 Slot (`/calendar`) mode Bulanan (blok Minggu 1–5 sesuai Excel), Mingguan, dan Harian (timeline 00:00–24:00 WIB), marker `LOGIN`/`AKTIF`/`LOGOUT`/`TERJADWAL`/`MULTI`, serta logout `00:00` tanpa mengisi hari baru.
  - [x] Fase 5: Dashboard (`/dashboard`) dengan KPI operasional, grafik Recharts, agenda logout terdekat, dan ringkasan akun; Jadwal Logout (`/logout-schedule`) dengan countdown WIB; Riwayat (`/history`) tab akses berakhir & arsip.
  - [x] Fase 6: Laporan (`/reports`) dengan rumus okupansi slot-hari & ekspor `/api/exports` (CSV aman dari formula injection & XLSX multi-sheet dengan kolom WA bertipe teks).
  - [x] Fase 7: Notifikasi internal in-app (`NotificationBell`), Pengaturan (`/settings`) dengan manajemen anggota & audit log khusus Owner.
  - [x] Fase 8: `.env.example`, `README.md`, `typecheck`, `lint`, unit test, dan production build.
- **Keputusan teknis (singkat):**
  - Optimasi performa navigasi tab: `React.cache()` pada `getAuthContext()` (menghindari 4–5x `auth.getUser()` per request), `getSession()` ringan pada middleware/proxy, sinkronisasi notifikasi dipindah ke background non-blocking di client (`fetchNotificationsFast` di layout), dan penambahan `loading.tsx` skeleton.
  - Kapasitas User fleksibel per akun (`1–50`, mis. 3/4/5/dst.) melalui `supabase/migrations/0003_flexible_slot_capacity.sql`, input kapasitas pada form akun, dan kalkulasi laporan/okupansi dinamis.
  - Istilah antarmuka "Slot" diubah menjadi **"User"** (`User 1..N`, `Kalender User`, `User-Hari`, dll.) dengan tetap mempertahankan nama kolom database internal.
  - Tema UI/UX mengikuti gaya Admin `ngampus.co.id` dengan warna **Oren & Putih** (`#F9531E` / `#EA580C`, `#FFF7ED`, `#FFFFFF`, `#E4E4E7`).
  - Pemilihan rentang tanggal memakai `CalendarRangePicker` 2-klik (awal → akhir, mis. 1–6) baik di dialog Tambah/Edit Log maupun di Kalender 5 Slot.
  - Saat menambah pengguna baru, `fetchAccountSlotsStatus` dan `createAccessLogAction` mengunci slot yang berstatus **Terisi** (sedang aktif atau beririsan) sehingga tidak dapat diinput kembali hingga selesai.
  - Menggunakan `next build --webpack` pada Windows/OneDrive karena Turbopack mengalami `Access is denied (os error 5)` saat membuat NTFS junction point di `.next/node_modules`.
  - Menggunakan font sans-serif sistem agar build tidak bergantung pada fetch jaringan `fonts.googleapis.com`.
  - Menggunakan `exceljs` untuk ekspor `.xlsx` dan `libphonenumber-js` untuk validasi nomor WA E.164.
  - Menggunakan `src/proxy.ts` sesuai konvensi Next.js 16.
- **File penting yang berubah:**
  - `supabase/migrations/0001_initial_schema.sql`, `supabase/migrations/0002_rls_and_rpcs.sql`, `supabase/seed.sql`
  - `src/lib/time/wib.ts`, `src/lib/validation/whatsapp.ts`, `src/lib/validation/schemas.ts`, `src/lib/auth/session.ts`
  - `src/components/shared/calendar-range-picker.tsx`
  - `src/features/{accounts,access-logs,calendar,dashboard,logout-schedule,reports,notifications,settings,auth}/`
  - `src/app/(auth)/login/page.tsx`, `src/app/(admin)/**`, `src/app/api/exports/route.ts`, `src/proxy.ts`
  - `tests/unit/time-and-status.test.ts`, `tests/unit/whatsapp-and-reports.test.ts`
  - `.env.example`, `README.md`, `PROGRESS.md`
- **Test dijalankan dan hasil:**
  - `npm run typecheck`: Lulus (0 error).
  - `npm run lint`: Lulus (0 error, 1 warning dari `watch()` React Hook Form).
  - `npm test`: Lulus — 3 file test, 19/19 unit test (`T01`–`T07`, `T11`–`T19`, `T20`–`T21`, `T25`–`T26`, `T34`, kapasitas User fleksibel 3 & 4, serta validasi login berbasis username).
  - `npm run build` (`next build --webpack`): Lulus — semua 12 route & proxy terkompilasi.
  - Verifikasi browser: Halaman `/users`, `/calendar`, `/dashboard`, dan `/accounts` terverifikasi berjalan pada viewport desktop dan smartphone (`390×844` tanpa overflow horizontal, kartu mobile aktif, dan popover kalender pas di layar).
- **Belum diuji / blocker:**
  - `vercel` CLI tidak terpasang dan repository Git belum diinisialisasi/terhubung ke GitHub, sehingga proses push ke GitHub dan deploy ke Vercel perlu dijalankan dari akun GitHub/Vercel Anda (panduan lengkap tersedia di `README.md`).
  - Pengujian integrasi otomatis penuh untuk insert paralel `23P01` (`T08`), RLS non-member/Owner-only (`T27`–`T30`), dan optimistic concurrency DB (`T31`) belum diotomatisasi dalam suite test.
- **Langkah berikutnya:**
  1. Buat proyek Supabase dan jalankan `0001_initial_schema.sql` + `0002_rls_and_rpcs.sql`.
  2. Isi `.env.local` dari `.env.example`, buat user Owner pertama di Supabase Auth, dan jalankan `bootstrap_first_owner`.
  3. Jalankan `npm run dev` dan verifikasi alur end-to-end (login, tambah akun, tambah log, uji bentrok, kalender, laporan & ekspor).
