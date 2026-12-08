-- seed.sql — Data contoh fiktif untuk pengembangan lokal (bukan data customer operasional)
-- Jalankan setelah user Owner dibuat di Supabase Auth & bootstrap_first_owner dipanggil.

do $$
declare
  v_acc1 uuid := gen_random_uuid();
  v_acc2 uuid := gen_random_uuid();
  v_slot1 uuid;
  v_slot2 uuid;
  v_slot3 uuid;
  v_slot6 uuid;
begin
  -- Akun 1: Max 20x Aktif
  insert into public.accounts (id, name, email, plan, activation_date, expiration_date, slot_capacity, status, notes)
  values (v_acc1, 'Ngampus Claude A', 'claude-a@ngampus.example.com', 'Max 20x', '2026-12-01', '2026-12-31', 5, 'Aktif', 'Akun utama batch Desember');

  insert into public.account_slots (account_id, slot_number)
  select v_acc1, generate_series(1, 5);

  select id into v_slot1 from public.account_slots where account_id = v_acc1 and slot_number = 1;
  select id into v_slot2 from public.account_slots where account_id = v_acc1 and slot_number = 2;
  select id into v_slot3 from public.account_slots where account_id = v_acc1 and slot_number = 3;

  -- Akun 2: Pro Aktif
  insert into public.accounts (id, name, email, plan, activation_date, expiration_date, slot_capacity, status, notes)
  values (v_acc2, 'Ngampus Claude B', 'claude-b@ngampus.example.com', 'Pro', '2026-12-01', '2026-12-31', 5, 'Aktif', 'Akun cadangan');

  insert into public.account_slots (account_id, slot_number)
  select v_acc2, generate_series(1, 5);

  select id into v_slot6 from public.account_slots where account_id = v_acc2 and slot_number = 1;

  -- Log fiktif pada WIB Desember 2026
  insert into public.access_logs (slot_id, customer_name, whatsapp_number, location, package_type, login_at, logout_at, notes)
  values
    (v_slot1, 'Budi Santoso (Contoh)', '+6281234560001', 'Jakarta Selatan', 'weekly',
      '2026-12-05 10:00:00+07'::timestamptz, '2026-12-12 10:00:00+07'::timestamptz, 'Paket mingguan contoh'),
    (v_slot2, 'Siti Aminah (Contoh)', '+6281234560002', 'Bandung', 'daily',
      '2026-12-08 08:00:00+07'::timestamptz, '2026-12-08 10:00:00+07'::timestamptz, 'Sesi pagi'),
    (v_slot2, 'Andi Wijaya (Contoh)', '+6281234560003', 'Surabaya', 'daily',
      '2026-12-08 10:00:00+07'::timestamptz, '2026-12-09 10:00:00+07'::timestamptz, 'Bersebelahan valid (MULTI 8 Des)'),
    (v_slot3, 'Dewi Lestari (Contoh)', '+6281234560004', 'Yogyakarta', 'custom',
      '2026-12-09 09:00:00+07'::timestamptz, '2026-12-11 00:00:00+07'::timestamptz, 'Logout tepat 00:00 WIB'),
    (v_slot6, 'Rudi Hartono (Contoh)', '+6281234560005', 'Medan', 'monthly',
      '2026-12-01 09:00:00+07'::timestamptz, '2026-12-31 09:00:00+07'::timestamptz, 'Paket bulanan 30 hari');
end $$;
