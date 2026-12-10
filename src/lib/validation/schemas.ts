import { z } from "zod";
import {
  isValidCalendarDate,
  isValidTime24,
  parseWibToUtc,
} from "@/lib/time/wib";
import { normalizeWhatsappNumber } from "@/lib/validation/whatsapp";

export const ACCOUNT_PLANS = ["Pro", "Max 5x", "Max 20x", "Lainnya"] as const;
export const ACCOUNT_STATUSES = [
  "Aktif",
  "Tidak Aktif",
  "On Hold",
  "Restricted",
  "Expired",
] as const;
export const PACKAGE_TYPES = ["daily", "weekly", "monthly", "custom"] as const;

export const accountSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Nama akun minimal 2 karakter.")
      .max(120, "Nama akun maksimal 120 karakter."),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email("Format email akun tidak valid.")
      .max(255, "Email maksimal 255 karakter."),
    plan: z.enum(ACCOUNT_PLANS, {
      error: "Pilih paket akun yang valid.",
    }),
    activationDate: z
      .string()
      .refine(isValidCalendarDate, "Tanggal aktivasi tidak valid."),
    expirationDate: z
      .string()
      .refine(isValidCalendarDate, "Tanggal akhir langganan tidak valid."),
    slotCapacity: z
      .number({ error: "Kapasitas user harus berupa angka." })
      .int("Kapasitas user harus bilangan bulat.")
      .min(1, "Minimal 1 user per akun.")
      .max(50, "Maksimal 50 user per akun."),
    status: z.enum(ACCOUNT_STATUSES, {
      error: "Status akun tidak valid.",
    }),
    notes: z
      .string()
      .trim()
      .max(1000, "Catatan maksimal 1000 karakter.")
      .optional(),
  })
  .refine((data) => data.expirationDate >= data.activationDate, {
    message: "Tanggal akhir langganan harus >= tanggal aktivasi.",
    path: ["expirationDate"],
  });

export type AccountFormValues = z.infer<typeof accountSchema>;

export const accessLogSchema = z
  .object({
    slotId: z.string().uuid("Slot tidak valid."),
    customerName: z
      .string()
      .trim()
      .min(2, "Nama pengguna minimal 2 karakter.")
      .max(120, "Nama pengguna maksimal 120 karakter."),
    whatsappNumber: z
      .string()
      .trim()
      .min(8, "Nomor WhatsApp minimal 8 digit.")
      .max(25, "Nomor WhatsApp terlalu panjang."),
    location: z
      .string()
      .trim()
      .min(2, "Lokasi minimal 2 karakter.")
      .max(120, "Lokasi maksimal 120 karakter."),
    packageType: z.enum(PACKAGE_TYPES, {
      error: "Pilih jenis paket.",
    }),
    loginDate: z
      .string()
      .refine(isValidCalendarDate, "Tanggal login tidak valid."),
    loginTime: z
      .string()
      .refine(isValidTime24, "Jam login tidak valid (HH:mm)."),
    logoutDate: z
      .string()
      .refine(isValidCalendarDate, "Tanggal logout tidak valid."),
    logoutTime: z
      .string()
      .refine(isValidTime24, "Jam logout tidak valid (HH:mm)."),
    notes: z
      .string()
      .trim()
      .max(1000, "Catatan maksimal 1000 karakter.")
      .optional(),
    expectedUpdatedAt: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const wa = normalizeWhatsappNumber(data.whatsappNumber);
    if (!wa.ok) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: wa.message,
        path: ["whatsappNumber"],
      });
    }

    if (
      isValidCalendarDate(data.loginDate) &&
      isValidTime24(data.loginTime) &&
      isValidCalendarDate(data.logoutDate) &&
      isValidTime24(data.logoutTime)
    ) {
      const loginUtc = parseWibToUtc(data.loginDate, data.loginTime);
      const logoutUtc = parseWibToUtc(data.logoutDate, data.logoutTime);
      if (logoutUtc.getTime() <= loginUtc.getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "Waktu logout harus lebih besar dari waktu login.",
          path: ["logoutTime"],
        });
      }
    }
  });

export type AccessLogFormValues = z.infer<typeof accessLogSchema>;

export const archiveLogSchema = z.object({
  logId: z.string().uuid("ID log tidak valid."),
  reason: z
    .string()
    .trim()
    .min(3, "Alasan arsip minimal 3 karakter.")
    .max(500, "Alasan arsip maksimal 500 karakter."),
  confirmActiveOverride: z.boolean().optional().default(false),
});

export const manualLogoutSchema = z.object({
  logId: z.string().uuid("ID log tidak valid."),
  reason: z
    .string()
    .trim()
    .min(3, "Alasan logout manual minimal 3 karakter.")
    .max(500, "Alasan logout manual maksimal 500 karakter."),
});

export const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .min(2, "Username atau email minimal 2 karakter.")
    .max(255, "Username atau email terlalu panjang.")
    .regex(
      /^[a-zA-Z0-9._@+-]+$/,
      "Username atau email tidak boleh mengandung spasi atau karakter khusus."
    ),
  password: z
    .string()
    .min(1, "Password wajib diisi.")
    .max(128, "Password terlalu panjang."),
});

export type LoginFormValues = z.infer<typeof loginSchema>;

export function resolveInternalAuthEmail(usernameOrEmail: string): string {
  const clean = usernameOrEmail.trim().toLowerCase();
  if (clean.includes("@")) return clean;
  return `${clean.replace(/[^a-z0-9._-]/g, "")}@ngampus.internal`;
}
