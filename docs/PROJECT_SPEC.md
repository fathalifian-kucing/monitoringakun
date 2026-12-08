# Monitoring Akun Claude — Project Specification

**Produk:** Dashboard internal Ngampus  
**Versi spesifikasi:** 1.0 / baseline implementasi  
**Bahasa antarmuka:** Indonesia  
**Zona waktu operasional:** Asia/Jakarta (WIB)  
**Target:** Next.js full-stack, database persisten, penggunaan admin yang diotorisasi

---

## 1. Latar belakang, tujuan, dan sumber kebutuhan

Dashboard menggantikan pencatatan manual menggunakan `Ngampus_Tracking_Akun_5_Slot_WA.xlsx`. Admin membutuhkan satu tempat untuk mengetahui jadwal pengguna, kapan akses dimulai dan berakhir, slot mana yang kosong berdasarkan jadwal, serta riwayat penggunaan tanpa menghapus catatan lama.

### 1.1 Pemetaan Excel ke web (hasil pemeriksaan workbook)

| Sheet Excel | Struktur/aturan yang ditemukan | Implementasi web |
|---|---|---|
| Kalender | C3 bulan; lima baris slot; tanggal 1–31 sesuai bulan; Minggu 1–5; LOGIN, AKTIF, LOGOUT, MULTI | Kalender dengan filter akun, tanggal/bulan, mode harian, mingguan dan bulanan; detail event |
| Log Pengguna | ID, Slot, Nama pengguna, No. WhatsApp, Lokasi, Tanggal login, Jam login, Tanggal logout, Jam logout, Status akses, Validasi jadwal, Catatan, Durasi (jam); kolom bantu mulai/akhir | CRUD access logs dengan timestamp, validasi server/DB, durasi dan status dinamis |
| Ringkasan | Bulanan, mingguan, monitoring hari ini; login, logout, slot-hari terisi/kosong, okupansi; bentrok dan data belum valid | Dashboard, reports, agenda logout dan validasi input |

Excel menyediakan 200 baris log dan memakai satu akun/lima slot. Web tidak perlu membatasi jumlah log ke 200; gunakan pagination. Email pengguna tidak ada di log sumber. Satu jadwal logout terdiri dari tanggal dan jam. Data customer contoh bukan data operasional.

### 1.2 Keputusan pengembangan (tambahan dari prompt sebelumnya)

- Multi-account, email akun, paket akun, status administratif, autentikasi admin, countdown, pengingat internal, audit dan ekspor.
- Lima slot tetap per akun pada v1. Kapasitas kustom dapat dikembangkan setelah desain histori kapasitas disepakati; jangan menawarkan kontrol kapasitas yang belum berfungsi.
- Paket akses harian/mingguan/bulanan/custom membantu mengisi akhir jadwal; durasi bulanan berarti 30 hari, bukan satu bulan kalender.
- Minggu rekap mengikuti Excel: tanggal 1–7, 8–14, 15–21, 22–28, 29–akhir bulan. Ini bukan ISO week Senin–Minggu. Mode kalender mingguan terikat pada blok tersebut.
- Penyesuaian batas tengah malam: formula kalender Excel menampilkan event logout di hari akhir walau pukul 00:00; formula slot-hari Excel menggunakan irisan positif. Web memisahkan event dan okupansi secara eksplisit agar konsisten.
- Tidak ada fungsi pembacaan sesi nyata, pembatasan model/effort, pengukuran token, sharing kredensial, otomatisasi login/logout atau bypass pembatasan layanan. Gunakan hanya untuk akun dan akses yang diotorisasi sesuai ketentuan penyedia.

### 1.3 Sasaran keberhasilan

Admin dapat memilih akun, melihat lima slot, membuat akses valid, mendeteksi konflik, memeriksa agenda logout, dan melihat statistik yang sama pada kalender/dashboard/laporan. Data tersimpan setelah reload. Pengguna tanpa otorisasi tidak dapat mengakses data. Semua status dijelaskan sebagai status jadwal.

## 2. Scope dan prioritas

| Prioritas | Cakupan |
|---|---|
| P0 — wajib | Auth/RLS, akun dan slot, log CRUD, validasi overlap atomik, status dan waktu, kalender bulanan/harian/mingguan, dashboard, jadwal logout, histori, laporan dasar, audit, test |
| P1 — penyempurnaan | Notifikasi in-app, export XLSX/CSV, filter lanjutan, grafik, responsive polishing, pengaturan anggota |
| Di luar v1 | Auto logout, WhatsApp otomatis, pengambilan usage/token Claude, browser extension, akses cookie/session/password, billing/payment, portal customer, impor massal, kapasitas slot dinamis |

P1 tetap bagian target implementasi; dahulukan P0 untuk mengurangi risiko. Jangan membuat fitur di luar scope tanpa permintaan baru. Jika tahap belum selesai, catat di PROGRESS.md.

## 3. Persona, akses dan alur admin

### 3.1 Role

| Aksi | Owner | Admin | Anon/nonaktif |
|---|---|---|---|
| Dashboard, kalender, log, laporan | Ya | Ya | Tidak |
| Tambah/edit akun dan log | Ya | Ya | Tidak |
| Arsip/soft delete log | Ya | Ya, dengan konfirmasi | Tidak |
| Ubah status akun / arsip akun | Ya | Ya, aturan validasi berlaku | Tidak |
| Ekspor data | Ya | Ya | Tidak |
| Kelola anggota/role | Ya | Tidak | Tidak |
| Lihat audit administratif | Ya | Tidak | Tidak |

Satu workspace internal Ngampus pada v1. Keanggotaan aktif wajib. Akun Supabase Auth yang valid saja tidak cukup untuk akses data. Tidak ada public signup sebagai admin. Bootstrap Owner pertama secara aman oleh operator DB; jangan menyediakan endpoint publik yang memberi role Owner. Owner terakhir tidak dapat dinonaktifkan/dihapus/didemote. Role bukan input yang dapat ditetapkan admin untuk dirinya sendiri.

### 3.2 Alur normal

1. Admin login ke dashboard.
2. Tambahkan akun Claude dengan email akun dan metadata; sistem membuat Slot 1–5 dalam satu transaksi.
3. Pilih akun dan bulan pada Kalender; klik area slot kosong atau tombol Tambah Pengguna.
4. Isi nama, WA, lokasi, paket, tanggal/jam mulai; cek akhir otomatis atau isi manual.
5. Simpan; server memvalidasi akun, slot, waktu dan konflik; database menjamin tidak ada overlap.
6. Kalender, dashboard, log dan laporan membaca data yang sama. Admin melihat agenda logout.
7. Admin melakukan tindakan pencabutan akses yang diotorisasi di luar aplikasi bila diperlukan. Aplikasi tidak mengonfirmasi hasil tindakan tersebut.
8. Buat periode akses baru di baris log baru; jangan mengganti nama customer pada log historis untuk merepresentasikan customer baru.

## 4. Technology dan arsitektur

- Next.js App Router, TypeScript strict, Tailwind CSS, shadcn/ui, Lucide Icons.
- Supabase PostgreSQL dan Supabase Auth; gunakan library SSR yang kompatibel dengan versi Next.js yang dipilih. Jangan menebak API library; cek package dan dokumentasi resmi saat implementasi.
- Zod untuk schema bersama, React Hook Form untuk form; date-fns + dukungan timezone; Recharts untuk chart ringkas; library ekspor Excel/CSV yang sesuai.
- Server Components untuk pembacaan data; Client Components untuk date/time picker, timeline, dialog, countdown dan chart. Server Actions atau Route Handlers untuk mutasi. Pilih satu pola konsisten per domain; jangan duplikasi mutasi.
- User-scoped server Supabase client dengan RLS. Service role tidak boleh ada pada browser dan jangan dijadikan bypass rutin. Batasi operasi administratif yang membutuhkan elevated role.
- Single source of truth: Postgres. Hindari menyalin seluruh data ke localStorage. Gunakan URL query parameters untuk filter yang dapat dibagikan; jangan menaruh nomor WA di URL bila tidak perlu.
- Setelah mutasi, invalidate/revalidate data terkait; countdown diperbarui dengan timer satu menit (atau detik jika perlu) dan refresh pada fokus. Untuk multi-admin, refresh berkala/realtime yang aman opsional; DB tetap penentu konflik. Jangan menjanjikan sinkronisasi real-time tanpa mengimplementasikannya.

### 4.1 Struktur folder usulan

```text
monitoring-akun-claude/
├── CLAUDE.md
├── PROGRESS.md
├── README.md
├── .env.example
├── docs/
│   └── PROJECT_SPEC.md
├── src/
│   ├── app/
│   │   ├── (auth)/login/page.tsx
│   │   ├── (admin)/layout.tsx
│   │   ├── (admin)/dashboard/page.tsx
│   │   ├── (admin)/accounts/page.tsx
│   │   ├── (admin)/accounts/[id]/page.tsx
│   │   ├── (admin)/calendar/page.tsx
│   │   ├── (admin)/users/page.tsx
│   │   ├── (admin)/logout-schedule/page.tsx
│   │   ├── (admin)/history/page.tsx
│   │   ├── (admin)/reports/page.tsx
│   │   ├── (admin)/settings/page.tsx
│   │   ├── api/exports/...
│   │   ├── layout.tsx
│   │   └── globals.css
│   ├── components/{ui,layout,shared}/
│   ├── features/{accounts,access-logs,calendar,dashboard,reports,notifications,auth}/
│   ├── lib/{supabase,validation,time,permissions,errors}/
│   └── types/
├── supabase/
│   ├── migrations/
│   └── seed.sql
└── tests/{unit,integration,e2e}/
```

Sesuaikan pola src dan routing dengan repo existing. File middleware/proxy mengikuti versi framework yang terpasang; otorisasi data tidak bergantung pada middleware/proxy saja.

### 4.2 Environment dan scripts

`.env.example` mendokumentasikan `NEXT_PUBLIC_SUPABASE_URL` dan public/publishable key Supabase (nama variable disesuaikan implementasi). Jika legacy anon key dipakai, jelaskan alternatifnya. Secret service role hanya jika benar-benar diperlukan pada server, tanpa prefix NEXT_PUBLIC. Tidak ada API key Claude karena tidak diperlukan. Sediakan scripts dev, lint, typecheck, test, build, dan petunjuk test integration/E2E. Dokumentasikan package manager, versi runtime yang kompatibel, konfigurasi redirect Auth, migration lokal, seed, bootstrap admin, serta deploy opsional. Jangan mengisi nilai rahasia palsu sebagai credential aktif.

## 5. Design system dan navigasi

### 5.1 Warna dan layout

| Token | Nilai | Penggunaan |
|---|---|---|
| Navy | #142B42 | Sidebar/header, judul dengan teks putih |
| Teal | #176970 | Primary action, header tabel, elemen navigasi |
| Background | #F8FAFC | Canvas dashboard |
| Surface | #FFFFFF | Card, tabel, dialog |
| Border | #CBD5E1 | Border tabel dan form yang jelas |
| Input highlight | #FFF2D2 | Indikator input bila perlu, mengikuti Excel |
| Text | #000000 / #FFFFFF | Teks isi / teks pada latar gelap |
| Login | #DCEAFF | Marker awal akses |
| Aktif | #BCE6CA | Blok akses / status aktif |
| Logout | #FFD39E | Marker batas akses |
| Peringatan | #F9C9C9 | Validasi konflik atau masa akses habis |
| Terjadwal | #E8D9F9 | Jadwal mendatang |
| Kosong | #E5E7EB | Slot tanpa jadwal |

Font Inter atau fallback sans-serif, ukuran isi 14–16 px, heading 20–28 px, radius 8–12 px. Margin halaman 24–32 px desktop, 12–16 px mobile, analog dengan satu baris/kolom kosong pada Excel. Border tabel seluruh grid terutama kalender; header sticky. Hindari gradient, shadow berat, warna teks dekoratif, dan animasi berlebih. Gunakan status dengan label teks dan ikon sehingga tidak bergantung warna. Focus ring terlihat, navigasi keyboard, label form yang jelas, kontras memadai. Nomor WA disamarkan pada dashboard umum; detail hanya untuk admin berizin.

### 5.2 Route dan navigation

| Route | Halaman | Keterangan |
|---|---|---|
| /login | Login | Email/password Auth admin; reset via alur resmi Supabase bila diaktifkan |
| /dashboard | Dashboard | Overview, agenda, chart |
| /accounts | Daftar Akun | Search/filter, tambah/edit akun |
| /accounts/[id] | Detail Akun | Metadata, lima slot, kalender dan riwayat |
| /calendar | Kalender Monitoring | Filter akun, periode dan mode |
| /users | Log Pengguna | CRUD akses dan validasi |
| /logout-schedule | Jadwal Logout | Agenda dan countdown |
| /history | Riwayat | Akses berakhir; arsip terpisah sesuai izin |
| /reports | Laporan | Rekap dan ekspor |
| /settings | Pengaturan | Profil, preferensi, anggota (Owner), audit |

Root `/` redirect berdasarkan sesi dan keanggotaan. Sidebar collapsible, topbar dengan WIB, profil dan notifikasi. Pada mobile gunakan drawer, card ringkas dan tabel yang dapat di-scroll horizontal. Jangan mengecilkan grid kalender hingga tidak terbaca.

## 6. Rincian fitur dan UI

### 6.1 Dashboard

KPI: total akun, akun aktif, total slot akun aktif, slot aktif berdasarkan jadwal, slot tersedia berdasarkan jadwal, login hari ini, logout hari ini, masa akses habis, okupansi periode. Jelaskan cakupan filter pada setiap angka. Total kapasitas operasional saat ini hanya akun berstatus Aktif dan masih berlaku; laporan periode mengikuti definisi di §9. Jangan mencampur denominator historical dan kapasitas saat ini.

Tampilkan agenda logout terdekat, tabel ringkas akun dan slot, grafik login/logout per hari dan okupansi per blok minggu. Grafik harus memakai query data asli; empty state saat belum ada data. Tautkan KPI ke halaman terfilter. Dashboard default menampilkan hari ini dan bulan berjalan WIB.

### 6.2 Daftar akun

Fields: ID UUID internal, nama akun, email akun Claude, paket (Pro / Max 5x / Max 20x / Lainnya), tanggal aktivasi, tanggal akhir langganan, kapasitas 5 read-only, status administratif (Aktif / Tidak Aktif / On Hold / Restricted / Expired), catatan. Status bukan hasil polling Anthropic. Tanggal akhir langganan diinterpretasi sebagai hari terakhir berlaku WIB; batas eksklusif pukul 00:00 hari berikutnya. Tanggal akhir >= aktivasi. Email unik case-insensitive untuk akun nonarsip. Buat lima slot secara atomik; kegagalan pembuatan slot membatalkan akun baru.

Daftar dapat dicari berdasarkan nama/email, filter paket/status, sorting masa berlaku. Tampilkan status efektif Expired jika tanggal akhir telah lewat meskipun status administratif masih Aktif. Status On Hold/Restricted/Nonaktif tidak ditimpa oleh label Expired; tampilkan peringatan masa berlaku secara terpisah. Hanya akun berstatus Aktif efektif yang menerima periode baru; jadwal harus berada dalam masa berlaku akun. Perubahan akun yang membuat jadwal aktif/masa depan tidak valid harus menampilkan dampak dan menolak perubahan yang tidak konsisten (atau status darurat On Hold/Restricted boleh disimpan dengan penanda jadwal terdampak, tanpa menghapus log).

Arsip akun hanya jika tidak ada jadwal aktif/masa depan; riwayat tetap dapat dibaca sesuai izin. Jangan hard delete slot/log. Jika Owner/Admin perlu mengoreksi tanggal historis, lakukan mutasi terkontrol dengan audit dan validasi agar laporan tidak rusak.

### 6.3 Detail akun

Header informasi akun, paket, email, masa berlaku, status. Lima kartu Slot 1–5: pengguna terjadwal saat ini, WA terotorisasi, lokasi, awal/akhir akses, countdown, jadwal berikutnya, atau label `Tersedia berdasarkan jadwal`. Tampilkan warning `Pastikan akses sebelumnya telah dicabut sebelum memberikan akses berikutnya.` Klik kartu membuka detail log/form. Kalender dan riwayat dibatasi akun tersebut. Akun On Hold/Restricted/Expired menampilkan warning dan melarang alokasi baru.

### 6.4 Kalender

Default bulan berjalan, filter akun wajib bila ada banyak akun; pilih akun pertama yang tersedia atau empty state. Mode bulanan berupa lima baris slot dan 28–31 kolom hari; kelompok tanggal 1–7, 8–14, 15–21, 22–28, 29–akhir bulan. Tanggal di luar bulan tidak dibuat. Mode mingguan memakai salah satu blok tanggal tersebut; mode harian timeline 00:00–24:00 dengan jam WIB dan zoom/scroll. Tombol sebelumnya/berikutnya/hari ini, month/year picker, legenda dan sticky header/first column. Highlight tanggal sekarang.

```
                   Minggu 1          Minggu 2 ...
Slot      01 02 03 04 05 06 07 | 08 09 10 ...
Slot 1             [ Nama A ---------- ]
Slot 2          [ Nama B ] [ Nama C ]
Slot 3    -- kosong --
Slot 4                         [ Nama D ...
Slot 5    -- kosong --
Terisi    0  0  ...
Kosong    5  5  ...
Login     0  0  ...
Logout    0  0  ...
```

Blok bulanan menampilkan nama dan jam login/logout saat event jatuh pada tanggal tersebut; tooltip/detail menyimpan timestamp penuh. Jika login dan logout pada tanggal sama, keduanya terlihat. Jika ada dua akses pada satu slot-hari, tampilkan beberapa blok atau `MULTI (n)` yang bisa diklik; ini bukan bentrok. Pada hari di tengah periode, label `AKTIF` berarti ada jadwal pada tanggal tersebut, bukan status sesi real-time. Event logout pada 00:00 ditampilkan sebagai marker pada hari baru tanpa blok terisi/penambahan okupansi. Jadwal lintas bulan dipotong visual di tepi dengan indikator kelanjutan. Kalender query semua interval yang beririsan dengan range plus event logout tepat pada batas awal. Jangan render semua histori tanpa filter.

Klik sel kosong memprefill akun, slot, tanggal/jam yang dipilih. Klik event membuka detail; jika beberapa event, tampilkan daftar. Kolom rekap harian mencakup jumlah slot terisi/kosong, login dan logout. Jika akun tidak aktif, kalender masih dapat dibaca namun penambahan diblokir. Sediakan tombol filter reset dan keyboard-accessible dialog.

### 6.5 Log pengguna dan form

| Field | Tipe/aturan |
|---|---|
| ID | UUID internal; nomor urut tampilan bukan primary key |
| Akun Claude | Select, email/nama akun; hanya akun eligible untuk log baru |
| Slot | Select 1–5, sesuai akun |
| Nama pengguna | String wajib, trim, max 120 |
| No. WhatsApp | String wajib, bukan number; simpan bentuk canonical +62... untuk Indonesia atau format E.164 internasional yang valid |
| Lokasi | Kota/kabupaten, string wajib, max 120; bukan GPS/alamat detail |
| Jenis paket | Harian/Mingguan/Bulanan/Custom |
| Tanggal login | Date picker, format dd/MM/yyyy |
| Jam login | Time picker HH:mm, 24 jam, termasuk 00:00 |
| Tanggal logout | Date picker tunggal |
| Jam logout | Time picker HH:mm tunggal |
| Durasi (jam) | Derived, (akhir-awal)/3600000; tampilkan desimal atau hari/jam/menit |
| Status akses | Derived dari sekarang |
| Validasi jadwal | Valid/konflik; konflik tidak disimpan |
| Catatan | Optional, max 1000; plain text, tanpa rahasia |
| Aksi | Detail, edit, arsip dengan konfirmasi |

Normalisasi nomor WA: hapus spasi/pemisah umum; awalan `08...` -> `+628...`, `62...` -> `+62...`; format negara lain wajib `+` dan kode negara. Validasi dengan parser nomor telepon yang sesuai, tidak menebak negara lain. Nomor WA bukan unique key (satu customer dapat memiliki beberapa log). Tautan `https://wa.me/<digits>` dibuka hanya setelah klik admin; tidak mengirim otomatis. Jangan memasukkan nama/nomor customer ke log error. Tabel: filter akun, slot, status, paket, lokasi, rentang, pencarian nama/WA, sort, pagination 25/50/100. Query filter di server; sort whitelist dan parameterized query. Form edit mempertahankan ID dan audit; jika slot dipindah, cek konflik pada slot tujuan. Arsip/soft delete dengan alasan; tidak boleh mengarsipkan jadwal yang sedang berjalan hanya untuk membebaskan slot tanpa proses koreksi yang sah dan peringatan eksplisit.

### 6.6 Agenda logout dan riwayat

Agenda menampilkan `Dalam 1 jam`, `Dalam 6 jam`, `Dalam 24 jam`, `Hari ini`, `Masa akses habis`. Filter interval 1/6/24 jam bersifat kumulatif; jika ditampilkan sebagai kelompok eksklusif, label harus `0–1`, `>1–6`, `>6–24 jam`. Default daftar jadwal aktif yang akan berakhir, urut waktu paling dekat; pilihan tampilkan semua jadwal yang berakhir dalam window termasuk akses belum mulai, dengan status jelas. Masa akses habis ditampilkan dengan filter tanggal agar histori lama tidak menumpuk. Countdown clamp ke nol, format hari/jam/menit. Tabel berisi akun, slot, nama, WA terotorisasi, waktu logout, status, countdown dan link WA. Tidak ada tombol `Sudah logout` yang menyatakan sesi nyata terverifikasi. Riwayat menunjukkan log berakhir dan arsip dengan filter, pagination, detail dan audit sesuai izin. Log berakhir tetap tersimpan tanpa perlu pemindahan tabel.

### 6.7 Notifikasi internal

P0: agenda dinamis pada dashboard. P1: bell dengan notifikasi mendekati logout (24/6/1 jam) dan batas terlewati, read/unread per admin. Default peringatan hanya ketika aplikasi dibuka/refreshed; jangan klaim reminder saat app tertutup kecuali scheduler benar-benar dipasang. Gunakan dedup key unik per admin, log, jadwal logout versi timestamp, jenis threshold. Jika jadwal berubah, jangan tampilkan notifikasi lama sebagai agenda aktif. Tidak ada notifikasi berisi nomor WA lengkap di luar detail terotorisasi. Tidak ada pengiriman WA/email otomatis. Bila scheduler dibutuhkan kemudian, desain terpisah dengan persetujuan.

## 7. Aturan waktu, paket dan status

### 7.1 Timezone dan interval

- Terima tanggal/jam lokal `Asia/Jakarta` melalui form, parse secara eksplisit, validasi kalender, ubah menjadi instant UTC. Jangan menggunakan `new Date(localString)` tanpa zona waktu yang pasti.
- Database: `timestamptz` untuk login/logout; `date` untuk aktivasi/akhir langganan; tampilkan WIB secara eksplisit, format `dd MMM yyyy, HH:mm WIB`.
- Interval akses half-open `[login_at, logout_at)`. Awal termasuk, akhir tidak termasuk. Logout wajib > login, tanpa durasi nol.
- Gunakan waktu server sebagai acuan status dan validasi. Client countdown menggunakan referensi server saat fetch dan refresh berkala; jangan mengandalkan jam browser untuk keputusan database.
- Hari WIB D adalah `[D 00:00, D+1 00:00)`. Bulan adalah `[hari pertama, hari pertama bulan berikutnya)`. Gunakan date utility bersama agar semua halaman konsisten.

### 7.2 Paket akses

| Paket | Durasi standar | Contoh mulai 8 Des 2026 10:30 WIB |
|---|---:|---|
| Harian | 24 jam | 9 Des 2026 10:30 |
| Mingguan | 168 jam | 15 Des 2026 10:30 |
| Bulanan | 720 jam | 7 Jan 2027 10:30 |
| Custom | Akhir manual | Sesuai input |

Autofill saat jenis paket atau login berubah. Jika admin sudah mengubah akhir secara manual, jangan menimpa diam-diam: tandai durasi disesuaikan dan tawarkan hitung ulang. Simpan jenis paket yang dipilih dan timestamp final; durasi aktual jadwal selalu dihitung dari timestamp. Tidak ada kolom logout rencana/aktual tambahan.

### 7.3 Status akses

Pseudocode:

```ts
function accessStatus(now, start, end, todayWib) {
  if (now < start) return 'TERJADWAL';
  if (now >= end) return 'MASA_AKSES_HABIS';
  if (wibDate(end) === todayWib) return 'LOGOUT_HARI_INI';
  return 'AKTIF';
}
```

`LOGOUT_HARI_INI` merupakan substatus akses aktif; KPI slot aktif harus menghitung keduanya dengan kondisi `start <= now && now < end`. Event logout hari ini mencakup seluruh log dengan akhir dalam hari ini, termasuk yang telah berakhir. `BENTROK` adalah validasi, bukan status waktu. Untuk record arsip, tampilkan label Arsip terpisah dan keluarkan dari agregat operasional. Status akun dan status jadwal akses tidak boleh dicampur.

### 7.4 Pencegahan konflik

Konflik jika dua log nonarsip berada pada slot sama dan:

```text
existing.login_at < candidate.logout_at
AND existing.logout_at > candidate.login_at
AND existing.id != candidate.id (saat edit)
```

Frontend preview konflik hanya membantu UX. Server selalu mengulangi validasi. Constraint PostgreSQL adalah perlindungan terhadap race condition. Contoh: A 08:00–10:00, B 10:00–12:00 valid; B 09:59–12:00 konflik; interval sama pada slot berbeda valid. Pesan kesalahan: `Slot 2 sudah memiliki jadwal pada 08 Des 2026, 08:00–10:00 WIB. Pilih slot atau waktu lain.` Jangan membocorkan detail ke user tanpa izin. HTTP/action conflict yang jelas, preserve isi form, refresh slot availability. Tidak boleh memaksa simpan melewati constraint.

## 8. Data model, migration dan keamanan

### 8.1 Tabel inti

Gunakan UUID primary key, foreign key dan `created_at`/`updated_at` sesuai kebutuhan. Field tambahan teknis berikut adalah rekomendasi implementasi, bukan kolom input customer.

| Tabel | Kolom utama | Constraint/catatan |
|---|---|---|
| profiles | id (FK auth.users), full_name, role, is_active, created_at, updated_at | role owner/admin; tidak bisa self-escalate |
| accounts | id, name, email, plan, activation_date, expiration_date, slot_capacity, status, notes, created_by, created_at, updated_at, archived_at | slot_capacity=5 v1; email unik nonarsip, valid date range |
| account_slots | id, account_id, slot_number, created_at | UNIQUE(account_id,slot_number), 1–5, tidak boleh dipindah akun |
| access_logs | id, slot_id, customer_name, whatsapp_number, location, package_type, login_at, logout_at, notes, created_by, updated_by, created_at, updated_at, deleted_at, deleted_by, deletion_reason | akhir > awal; overlap exclusion; slot menentukan akun, tidak ada account_id redundan |
| notifications | id, user_id, access_log_id, scheduled_logout_at, notification_type, title, message, is_read, created_at | dedup per user/log/waktu/jenis; user hanya baca/mark miliknya |
| audit_logs | id, actor_id, action, entity_type, entity_id, changed_fields, metadata_redacted, created_at | append-only untuk app role; Owner baca; tanpa secret/raw WA |

Enums atau CHECK constraints untuk plan, status, role, package_type. Gunakan text dengan constraint bila lebih mudah dimigrasi. Audit tidak boleh menjadi penyimpanan salinan data pribadi yang tidak perlu. Jangan menyimpan status akses, countdown, durasi atau occupancy sebagai kolom mutabel. `deleted_at`/`archived_at` adalah lifecycle record, bukan waktu logout.

### 8.2 Constraint bentrok — contoh migration SQL

Contoh berikut menunjukkan invariant inti; integrasikan dengan migration aktual, jangan jalankan pada database production tanpa izin. Pastikan ekstensi tersedia di lingkungan Postgres target.

```sql
create extension if not exists btree_gist;

alter table public.access_logs
  add constraint access_logs_positive_duration
    check (logout_at > login_at);

alter table public.access_logs
  add constraint access_logs_no_overlap
  exclude using gist (
    slot_id with =,
    tstzrange(login_at, logout_at, '[)') with &&
  ) where (deleted_at is null);

create unique index accounts_live_email_unique
  on public.accounts (lower(email)) where archived_at is null;

create index access_logs_slot_login_idx
  on public.access_logs (slot_id, login_at) where deleted_at is null;

create index access_logs_logout_idx
  on public.access_logs (logout_at) where deleted_at is null;
```

`slot_id`, `login_at`, `logout_at` NOT NULL. Jika btree_gist tidak tersedia, gunakan mekanisme transaksi server-side yang setara dan serialisasi per slot (misalnya row lock pada slot dan pengecekan overlap dalam satu transaksi); jangan mengganti dengan pengecekan client saja. Tangani SQLSTATE `23P01` sebagai konflik jadwal. Pengujian dua insert paralel harus membuktikan maksimal satu commit.

### 8.3 Transaksi lintas tabel

- Create account dan lima slot adalah satu transaksi (RPC/function atau mekanisme DB yang sah).
- Create/update log harus memverifikasi role, akun, slot, tanggal berlaku, dan status administratif. Constraint/trigger/procedure harus melindungi invariant jika user memanggil API DB secara langsung.
- Serialisasi perubahan status/masa berlaku akun dan alokasi jadwal menggunakan locking yang konsisten pada akun terkait; hindari race antara deactivate dan create log. Saat pindah slot lintas akun, lock akun dalam urutan stabil untuk mengurangi deadlock.
- Audit mutasi bisnis dalam transaksi yang sama. Gunakan timestamp database; jangan mengizinkan client mengatur actor_id sembarang.
- Soft delete menghapus record dari jadwal/agregat, tetapi menyimpan histori sesuai kebijakan retensi. Restore (jika dibuat) harus memvalidasi ulang bentrok dan akun. Tidak ada cascade hard delete histori dari tindakan normal UI.

### 8.4 Auth dan RLS

1. Aktifkan RLS pada semua tabel aplikasi. Default deny untuk anon dan authenticated tanpa membership aktif.
2. Auth login via Supabase SSR sesuai versi; verifikasi identitas server-side. Protected layout hanya UX, bukan satu-satunya perlindungan.
3. Policies memeriksa profile aktif dan role. Owner/Admin membaca dan memutasi domain bisnis sesuai aturan. Role/keanggotaan hanya Owner melalui procedure yang divalidasi; tidak boleh update role sendiri lewat profile API.
4. Notifications read/update hanya milik user; audit insert melalui mutasi server/trigger, bukan direct client. Audit tidak dapat diubah/dihapus oleh role biasa.
5. Jika memakai SECURITY DEFINER, tetapkan `search_path` aman, fully-qualified objects, revoke EXECUTE dari PUBLIC dan grant minimal, verifikasi `auth.uid()` serta membership dalam fungsi. Hindari recursive RLS profiles; gunakan helper yang ditinjau.
6. Pilih RPC untuk operasi multi-table dan aturan sensitif; cabut hak direct write yang bisa melewati validasi. Jangan mengandalkan RLS saja untuk overlap dan invariant bisnis.
7. Lindungi setiap Route Handler, Server Action, export dan detail by ID dari IDOR. Validasi input Zod di server, batasi ukuran request, gunakan query parameterized. Tidak ada data customer pada response publik atau cache shared lintas user.
8. Gunakan Auth session cookie dengan konfigurasi library yang benar, CSRF/origin checks sesuai framework, signout yang menghapus sesi. Terapkan rate limit wajar untuk login dan ekspor; tidak tampilkan raw database error ke UI.

### 8.5 Privasi, retensi, dan operasi

Data pribadi minimum: nama, WA, kota/kabupaten, jadwal. Tidak ada alamat GPS, dokumen identitas, kredensial Claude, cookie atau token. Informasikan tujuan pencatatan dan batasi akses staf. Kebijakan retensi dan penghapusan permanen harus diputuskan Owner sebelum produksi; jangan menganggap soft delete memenuhi permintaan penghapusan data pribadi. Jangan simpan data customer di fixture, screenshot publik atau console. Backup, restore, dan ekspor berada dalam akses terotorisasi. Gunakan HTTPS production. Catatan plain text, escape output, jangan render HTML dari catatan.

## 9. Analytics, laporan dan definisi KPI

### 9.1 Rumus

Untuk periode `[P_start, P_end)` WIB:

- Login: count log nonarsip dengan `login_at >= P_start AND login_at < P_end`.
- Logout: count log nonarsip dengan `logout_at >= P_start AND logout_at < P_end`.
- Jumlah periode akses: count distinct log dengan irisan positif pada periode.
- Slot-hari terisi: jumlah pasangan unik `(slot_id, tanggal WIB)` dengan `login_at < day_end AND logout_at > day_start`.
- Kapasitas slot-hari: untuk setiap akun yang dipilih, 5 × jumlah hari periode. Untuk menjaga kesesuaian Excel, ini adalah **kapasitas kalender nominal**, bukan kapasitas efektif berdasarkan downtime/masa berlaku. Akun yang diarsipkan tetap dapat dipilih pada laporan historis. Filter akun harus eksplisit; tampilkan daftar cakupan agar agregat dapat dibandingkan.
- Slot-hari kosong = kapasitas nominal - slot-hari terisi.
- Okupansi (%) = slot-hari terisi / kapasitas slot-hari × 100. Jika kapasitas 0, tampilkan `—`, bukan 0% palsu.
- Rata-rata durasi: rata-rata durasi penuh log yang mulai di periode; beri label cakupan. Distribusi paket/lokasi berdasarkan log yang mulai dalam periode agar kategori dapat dijumlahkan dengan login.
- KPI slot aktif sekarang: distinct slot pada akun eligible dengan `login_at <= now AND logout_at > now`. Pisahkan log aktif pada akun bermasalah sebagai peringatan, jangan menyembunyikannya. Slot tersedia sekarang = kapasitas akun eligible - slot aktif sekarang.

Jangan gunakan rata-rata persentase mingguan untuk menghitung okupansi bulanan. Hitung dari total numerator dan denominator. Dua akses berbeda pada slot/hari sama hanya dihitung satu slot-hari. Jika akses hanya satu menit, tetap satu slot-hari. Ini bukan utilisasi jam dan bukan token usage Claude.

### 9.2 Contoh perhitungan

Satu akun, Desember 2026 (31 hari): kapasitas = 5 × 31 = 155 slot-hari. Jika 100 slot-hari terisi, kosong 55, okupansi 64,52%. Jika dua log pada Slot 1 tanggal 8 Des masing-masing 08:00–10:00 dan 10:00–12:00, login 2, logout 2, slot-hari terisi 1. Jika log 8 Des 20:00–9 Des 00:00, event logout tercatat 9 Des, tetapi hanya 8 Des yang terisi.

### 9.3 Tampilan laporan dan ekspor

Filter akun (satu/semua/selected), tanggal, bulan dan tahun. Rekap harian dan per blok minggu 1–5 mengikuti Excel, lalu bulanan. Tampilkan total, tabel, chart okupansi dan login/logout. Query agregasi di server/database; batasi rentang maksimum yang wajar, gunakan index dan pagination. Untuk ekspor, gunakan filter yang sama dan data terotorisasi; nama file menyertakan periode, header WIB, dan timestamp export. XLSX minimal sheet Ringkasan dan Log; nomor WA harus tipe text. CSV harus mencegah formula injection untuk semua input teks (misalnya awalan =,+,-,@ atau tab/CR); escape dengan benar. Jangan mengekspor hidden credentials atau audit rahasia. Batasi volume; ekspor gagal harus menghasilkan pesan yang jelas, bukan file kosong yang terlihat sukses.

## 10. Kontrak data dan error handling

Gunakan schema bersama untuk form dan server. Contoh shape mutasi (sesuaikan nama implementasi):

```ts
type AccessLogInput = {
  slotId: string;
  customerName: string;
  whatsappNumber: string;
  location: string;
  packageType: 'daily' | 'weekly' | 'monthly' | 'custom';
  loginDate: string; // YYYY-MM-DD lokal WIB
  loginTime: string; // HH:mm
  logoutDate: string;
  logoutTime: string;
  notes?: string;
};

type MutationResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: 'VALIDATION' | 'UNAUTHENTICATED' | 'FORBIDDEN' |
      'NOT_FOUND' | 'CONFLICT' | 'STALE' | 'SERVER_ERROR';
      message: string; fieldErrors?: Record<string, string> };
```

Jangan percaya accountId atau actorId dari client tanpa verifikasi. Gunakan updated_at/version sebagai optimistic concurrency check saat edit untuk menghindari menimpa perubahan admin lain. HTTP status sesuai jenis error (400/401/403/404/409/500) jika memakai API; Server Actions memakai result terstruktur. Tidak ada secret/PII di stacktrace publik. Form preserve value jika gagal, disable submit sementara, cegah double submit, tampilkan toast sukses hanya setelah commit. Loading skeleton, empty state dengan CTA, error state dengan retry. Semua tabel menampilkan format tanggal konsisten dan tooltip untuk field panjang.

## 11. Test plan dan acceptance criteria

### 11.1 Unit dan integration cases

| ID | Kasus | Hasil wajib |
|---|---|---|
| T01 | Harian mulai 8 Des 10:30 WIB | Akhir 9 Des 10:30 WIB |
| T02 | Mingguan mulai waktu yang sama | Akhir 15 Des 10:30 WIB |
| T03 | Bulanan 30 hari lintas tahun | Akhir 7 Jan 2027 10:30 WIB |
| T04 | Login 08:00, logout 08:00 / sebelum login | Ditolak |
| T05 | A 08:00–10:00; B 10:00–12:00 satu slot | Valid, MULTI hari itu |
| T06 | B mulai 09:59 pada slot A | Ditolak conflict |
| T07 | Interval sama pada slot/akun berbeda | Valid |
| T08 | Dua request paralel pada slot/jadwal sama | Maksimal satu commit |
| T09 | Edit tanpa ubah waktu | Tidak bentrok dengan diri sendiri |
| T10 | Edit ke slot yang sudah terisi | Ditolak, data asli utuh |
| T11 | Sekarang tepat login | Aktif atau Logout Hari Ini |
| T12 | Sekarang tepat logout | Masa akses habis, tidak aktif |
| T13 | Browser timezone UTC/negara lain | UI dan agregat tetap WIB |
| T14 | Logout tepat 00:00 | Event hari baru, tanpa okupansi hari baru |
| T15 | Lintas bulan/tahun | Blok terpotong benar; laporan konsisten |
| T16 | Feb 2027 / Feb 2028 | 28 / 29 kolom hari; minggu 5 hanya jika ada |
| T17 | Dua log tidak overlap pada satu slot-hari | Slot-hari = 1, event masing-masing 2 |
| T18 | Kapasitas 155, terisi 100 | Kosong 55; okupansi 64,52% |
| T19 | Tidak ada akun | Empty state; okupansi — |
| T20 | Akun nonaktif/on hold/expired | Alokasi baru ditolak; histori tetap terlihat |
| T21 | Jadwal melebihi akhir langganan | Ditolak |
| T22 | Akun baru | Tepat 5 slot dalam satu transaksi |
| T23 | Gagal membuat slot | Akun tidak tersimpan setengah jadi |
| T24 | Arsip log terjadwal yang valid | Hilang dari kalender/agregat, audit tetap ada |
| T25 | Nomor WA 081234567890 | Normalisasi +6281234567890, tipe text |
| T26 | CSV input diawali =/+/-/@ | Tidak dieksekusi sebagai formula |
| T27 | Anon membuka halaman, API, ekspor | Ditolak |
| T28 | User Auth tanpa membership aktif | Ditolak oleh server dan RLS |
| T29 | Admin mencoba mengubah role dirinya | Ditolak termasuk direct DB API |
| T30 | Admin membaca audit Owner / notifikasi user lain | Ditolak |
| T31 | Dua admin edit log sama | Perubahan stale ditolak, tidak lost update |
| T32 | Login/logout dan status setelah reload | Data persisten, status dihitung ulang |
| T33 | Jadwal diubah setelah notifikasi muncul | Notifikasi lama tidak dianggap agenda aktif |
| T34 | Laporan total minggu vs bulanan | Login/logout/slot-hari sama jika cakupan sama |
| T35 | Perubahan expiry bersamaan dengan log baru | Tidak menghasilkan jadwal di luar masa berlaku |

Gunakan unit test untuk time utils, status, overlap, normalisasi dan agregasi. Integration test dengan PostgreSQL/Supabase lokal untuk constraint, transaksi, RLS dan role. E2E (misalnya Playwright) untuk login, tambah akun, tambah log, bentrok, kalender, agenda, filter, ekspor, mobile. Waktu test harus deterministic (fixed clock), tidak bergantung tanggal runtime.

### 11.2 Definition of done

- Fitur utama tersambung DB, semua route terlindungi, tidak ada mock tersamar.
- Seluruh kasus wajib terkait fitur yang dibuat lulus; test yang belum dijalankan dicatat sebagai belum diverifikasi.
- Lint, TypeScript typecheck, production build berhasil pada lingkungan yang dikonfigurasi.
- Kalender 5 slot benar, waktu WIB konsisten, tanpa email customer atau kolom logout ganda.
- UI menyatakan jadwal, bukan sesi aktual; tidak ada kredensial Claude dan tidak ada auto logout.
- RLS dan constraint konflik diuji, termasuk concurrent insert.
- Responsive desktop/mobile, loading/empty/error states, accessibility dasar.
- README, migration, `.env.example`, seed data fiktif, catatan deployment dan PROGRESS.md tersedia.

## 12. Roadmap implementasi dan deliverables

| Fase | Deliverable | Gate |
|---|---|---|
| 0 — Audit repo | Struktur existing, stack, PROGRESS.md, catatan blocker | Tidak overwrite pekerjaan lama |
| 1 — Foundation | Scaffold, dependencies, app shell, theme, UI primitives | Dev server dan typecheck dasar |
| 2 — Data/Auth | Migrations, constraints, Auth, RLS, bootstrap Owner, seed | Test role dan DB invariant |
| 3 — Akun/Log | CRUD akun + slot, CRUD log, form & validation | Test overlap, concurrent insert, waktu |
| 4 — Kalender | Mode harian, mingguan, bulanan dan event detail | Test lintas hari/bulan, MULTI, midnight |
| 5 — Dashboard/Agenda | KPI, detail slot, logout countdown, histori | Konsistensi status dan data |
| 6 — Reports | Aggregation, charts, filters, export | Test numerator/denominator dan keamanan ekspor |
| 7 — P1 + QA | Notifikasi in-app, pengaturan anggota, responsive, audit review | E2E, security tests, lint/typecheck/build |
| 8 — Handoff | README, setup, catatan testing, known limitations | Owner dapat menjalankan aplikasi dengan panduan |

Urutan ini boleh disesuaikan untuk repo existing, tetapi perubahan scope dan keputusan arsitektur signifikan dicatat. Gunakan satu agent utama, baca file yang relevan, batasi output, dan simpan progres setiap milestone. Jangan menginstal dependency yang tidak diperlukan. Jangan mengulang test suite penuh untuk setiap perubahan kecil; jalankan test relevan dan full suite pada gate akhir.

### 12.1 Template PROGRESS.md (buat dalam repo)

```md
# Progress — Monitoring Akun Claude
- Fase sekarang:
- Checklist selesai:
- Checklist berikutnya:
- Keputusan teknis (singkat):
- File penting yang berubah:
- Test dijalankan dan hasil:
- Belum diuji / blocker:
- Langkah berikutnya:
```

### 12.2 Handoff checklist

- Instalasi dari clean checkout menggunakan lockfile.
- Setup `.env.local` berdasarkan `.env.example`, Supabase Auth, migration, bootstrap Owner pertama, seed lokal opsional.
- Cara menjalankan dev, lint, typecheck, test, build dan integration test.
- Konfigurasi production auth redirect, HTTPS, backup, retensi, dan akses Owner/Admin.
- Daftar asumsi yang perlu dikonfirmasi sebelum produksi (durasi paket, fixed five slots, masa berlaku, retensi, scheduler opsional).
- Ringkasan hasil pengujian aktual dan blocker. Jangan mengklaim deployment berhasil tanpa bukti.

---

**Batas produk:** Monitoring Akun Claude merupakan alat pencatatan internal jadwal akses yang diotorisasi. Status jadwal, okupansi, dan agenda logout bukan verifikasi aktivitas atau konsumsi token Claude. Pastikan tindakan pengelolaan akun sesuai kebijakan penyedia dan privasi pengguna.
