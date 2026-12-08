import { parsePhoneNumberFromString } from "libphonenumber-js";

export type WhatsappNormalizeResult =
  | { ok: true; value: string }
  | { ok: false; message: string };

/**
 * Normalisasi dan validasi nomor WhatsApp ke format E.164 canonical.
 * - `08...` -> `+628...`
 * - `62...` -> `+62...`
 * - Nomor internasional wajib diawali `+` dan kode negara.
 */
export function normalizeWhatsappNumber(raw: string): WhatsappNormalizeResult {
  const cleaned = raw.trim().replace(/[\s\-().]/g, "");
  if (!cleaned) {
    return { ok: false, message: "Nomor WhatsApp wajib diisi." };
  }

  let candidate = cleaned;
  if (cleaned.startsWith("08")) {
    candidate = `+62${cleaned.slice(1)}`;
  } else if (cleaned.startsWith("62")) {
    candidate = `+${cleaned}`;
  } else if (!cleaned.startsWith("+")) {
    return {
      ok: false,
      message:
        "Nomor Indonesia awali dengan 08/+62, atau gunakan format internasional dengan + dan kode negara.",
    };
  }

  const parsed = parsePhoneNumberFromString(candidate);
  if (!parsed || !parsed.isValid()) {
    return {
      ok: false,
      message: "Format nomor WhatsApp tidak valid.",
    };
  }

  return { ok: true, value: parsed.number };
}

export function formatWaLink(canonicalWa: string): string {
  const digits = canonicalWa.replace(/\D/g, "");
  return `https://wa.me/${digits}`;
}
