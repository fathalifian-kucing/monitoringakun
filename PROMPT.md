# Prompt implementasi — Monitoring Akun Claude

Salin bagian **Prompt untuk Claude Code** ke sesi Claude Code di direktori proyek. Letakkan `CLAUDE.md` di root dan `PROJECT_SPEC.md` di `docs/` terlebih dahulu. Spreadsheet `Ngampus_Tracking_Akun_5_Slot_WA.xlsx` bersifat referensi tambahan; spesifikasi sudah memuat aturan yang dibutuhkan.

## Prompt untuk Claude Code

Anda adalah Senior Full-Stack Engineer, Database Engineer dan UI/UX Designer. Bangun aplikasi Next.js bernama **Monitoring Akun Claude**, dashboard internal Ngampus untuk pencatatan jadwal akses pengguna, pengelolaan beberapa akun, kalender lima slot per akun, log pengguna, jadwal logout, serta laporan harian, mingguan dan bulanan.

Baca `CLAUDE.md` dan bagian relevan dari `docs/PROJECT_SPEC.md`. Jadikan spesifikasi tersebut sumber kebenaran kebutuhan proyek. Jangan membangun sekadar UI dummy. Pertahankan data nyata di database dan buat seluruh alur inti berfungsi. Jangan menghubungkan aplikasi dengan sesi login, cookie, token, password, atau API akun Claude. Aplikasi hanya mencatat jadwal yang diinput admin, untuk penggunaan akun yang diotorisasi dan sesuai ketentuan penyedia layanan.

### Teknologi

Gunakan Next.js App Router, TypeScript strict, Tailwind CSS, shadcn/ui, Lucide, Supabase PostgreSQL dan Auth, React Hook Form, Zod, date-fns dengan dukungan zona waktu, Recharts bila diperlukan, dan pustaka XLSX/CSV yang sesuai. Pilih versi stabil yang kompatibel dengan proyek aktual; gunakan package manager yang sudah tersedia, dan pertahankan lockfile. Jangan mengganti stack yang sudah berjalan tanpa alasan dan persetujuan. Gunakan server components untuk data awal dan client components hanya untuk interaksi.

### Hasil yang harus diwujudkan

- Dashboard dengan statistik jadwal akses, kapasitas slot, login/logout hari ini, dan agenda logout terdekat.
- Daftar akun Claude beserta detail akun, email akun milik admin, paket, masa berlaku, dan status administratif.
- Lima slot per akun dengan kalender timeline harian, mingguan, bulanan; filter akun dan periode, event login/logout, status MULTI untuk beberapa akses pada hari yang sama, serta tampilan responsif.
- Log pengguna: nama, nomor WhatsApp, lokasi, akun, slot, jenis paket, tanggal dan jam login, satu tanggal dan jam logout, catatan, status dan durasi otomatis. Tidak ada email customer, logout rencana atau logout aktual terpisah.
- Paket harian 24 jam, mingguan 7 hari, bulanan 30 hari, dan custom; tanggal/jam akhir dapat diedit.
- Validasi konflik interval `[login_at, logout_at)` pada slot yang sama di frontend, server, dan database. Akses yang saling bersebelahan diperbolehkan; tumpang tindih ditolak secara atomik, termasuk request bersamaan.
- Jadwal logout dengan countdown dan pengingat di aplikasi; label jelas bahwa berakhirnya jadwal bukan bukti sesi sudah dicabut. Ketersediaan slot hanya berdasarkan jadwal, bukan keadaan sesi sebenarnya.
- Riwayat dan laporan agregat dengan okupansi slot-hari, ekspor Excel/CSV, filter dan pagination.
- Auth admin, role Owner/Admin, RLS, validasi server, audit perubahan, soft delete, dan perlindungan data customer.
- UI Bahasa Indonesia yang rapi, dominan navy #142B42 dan teal #176970, font hitam/putih, border tabel jelas, whitespace proporsional, tanpa gradient dan shadow berlebihan.
- Semua input dan tampilan jam dalam WIB (Asia/Jakarta); penyimpanan timestamp dalam UTC/timestamptz. Jangan bergantung pada timezone browser.

### Cara kerja

1. Periksa direktori, git status (jika repo Git), package.json, dan konfigurasi yang ada. Jangan menimpa pekerjaan pengguna. Jika direktori kosong, scaffold aplikasi Next.js. Jika ada konflik dengan proyek lama, laporkan dan jangan melakukan perubahan destruktif.
2. Buat `PROGRESS.md` berisi fase, checklist, keputusan teknis, blocker dan langkah berikutnya. Tulis ringkas; perbarui setelah setiap fase.
3. Setup foundation, design system, app shell dan komponen reusable; lalu migration database, Auth, RLS dan bootstrap Owner secara aman.
4. Implementasi CRUD akun/slot dan log pengguna dengan constraint bentrok atomik. Buat test logika interval dan timezone sebelum melanjutkan.
5. Implementasi kalender, dashboard, jadwal logout, riwayat, laporan, notifikasi internal dan ekspor.
6. Jalankan pengujian sesuai spesifikasi, lint, typecheck, dan production build. Uji integrasi database/RLS bila lingkungan tersedia. Jangan mengklaim berhasil jika belum diuji.
7. Siapkan `.env.example`, README setup, migration, seed data fiktif, serta catatan pengujian. Jangan commit `.env.local` atau rahasia.

Kerjakan secara bertahap pada satu agent utama. Hindari subagent, browser, MCP, penelusuran jaringan dan refactor yang tidak diperlukan. Baca file relevan saja. Gunakan test terfokus tiap fase; jalankan pemeriksaan penuh sebelum rilis. Jangan mengulang seluruh spesifikasi ke chat. Jika konteks mulai panjang, perbarui `PROGRESS.md` dan ringkas progres agar sesi dapat dilanjutkan. Jangan mengurangi keamanan atau pengujian penting demi penghematan token.

Jika belum tersedia credential Supabase, buat migration, kode integrasi, `.env.example`, dan panduan setup; gunakan pengujian lokal bila tersedia. Jangan mengarang credential, membuat akun cloud, atau menjalankan migration terhadap production tanpa persetujuan. Tampilkan blocker dengan jelas. Jika terdapat batasan lingkungan, selesaikan bagian yang dapat diuji dan bedakan hasil nyata dari yang belum diverifikasi.

**Mulai implementasi sekarang dari fase 0–1 dalam spesifikasi. Lanjutkan fase berikutnya sesuai dependensi dan kondisi lingkungan, jangan berhenti hanya pada rencana. Pada akhir pekerjaan, berikan ringkasan perubahan, hasil test yang benar-benar dijalankan, langkah menjalankan aplikasi dan blocker yang tersisa.**

## Prompt lanjutan ketika membuka sesi baru

Baca `CLAUDE.md`, `PROGRESS.md`, dan bagian `docs/PROJECT_SPEC.md` yang relevan dengan fase selanjutnya. Periksa git status dan perubahan terakhir. Lanjutkan dari checklist yang belum selesai tanpa mengulang pekerjaan. Jalankan tes yang relevan, perbarui PROGRESS.md, dan jelaskan hasil serta blocker secara singkat.

## Prompt untuk revisi fitur

Implementasikan perubahan berikut: [jelaskan kebutuhan]. Periksa aturan bisnis dan acceptance criteria terkait dalam `docs/PROJECT_SPEC.md`. Ubah hanya bagian yang diperlukan, pertahankan kontrak database dan fitur yang sudah berfungsi, tambahkan pengujian regresi, dan perbarui spesifikasi bila saya secara eksplisit menyetujui perubahan kebutuhan. Laporkan file yang berubah dan hasil pengujian nyata.
