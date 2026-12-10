import { formatWibDateTime } from "@/lib/time/wib";
import { normalizeWhatsappNumber } from "@/lib/validation/whatsapp";

export const DEFAULT_WA_NOTIFY_TARGET = "+6281389198792";

export const DEFAULT_WA_TEMPLATE_SINGLE = [
  "*[Notifikasi Monitoring Akun Claude]*",
  "Jadwal akses pengguna telah melewati batas waktu logout:",
  "",
  "• *Pengguna:* {nama}",
  "• *Akun / Slot:* {akun} ({user})",
  "• *Login (WIB):* {login}",
  "• *Logout (WIB):* {logout}",
  "• *WA Pengguna:* {wa}",
  "",
  "Dicek pada {waktu_cek}. Mohon cabut/cek akses akun terkait.",
].join("\n");

export const DEFAULT_WA_TEMPLATE_BATCH = [
  "*[Notifikasi Monitoring Akun Claude]*",
  "Ada *{jumlah} jadwal akses* yang telah melewati batas waktu logout:",
  "",
  "{daftar}",
  "",
  "Dicek pada {waktu_cek}. Mohon cabut/cek akses akun terkait.",
].join("\n");

export type WhatsappGatewayProvider = "fonnte" | "wablas" | "webhook";

export interface WhatsappGatewayStatus {
  configured: boolean;
  provider: WhatsappGatewayProvider | null;
  defaultTarget: string;
  hasServiceRoleKey: boolean;
  hasCronSecret: boolean;
}

export interface ExpiredAccessWaItem {
  id: string;
  customerName: string;
  customerWhatsapp: string;
  accountName: string;
  slotNumber: number;
  loginAt: string;
  logoutAt: string;
}

export type WhatsappSendResult =
  | { ok: true; provider: WhatsappGatewayProvider; summary: string }
  | { ok: false; provider: WhatsappGatewayProvider | "none"; error: string };

export function resolveDefaultWaTarget(): string {
  const envTarget = process.env.WHATSAPP_NOTIFY_TO?.trim();
  if (envTarget) {
    const normalized = normalizeWhatsappNumber(envTarget);
    if (normalized.ok) return normalized.value;
  }
  return DEFAULT_WA_NOTIFY_TARGET;
}

export function getWhatsappGatewayStatus(): WhatsappGatewayStatus {
  const rawProvider = process.env.WHATSAPP_PROVIDER?.trim().toLowerCase();
  const apiToken = process.env.WHATSAPP_API_TOKEN?.trim() ?? "";
  const webhookUrl = process.env.WHATSAPP_WEBHOOK_URL?.trim() ?? "";

  let provider: WhatsappGatewayProvider | null = null;
  let configured = false;

  if (rawProvider === "webhook" || (!rawProvider && webhookUrl)) {
    if (webhookUrl) {
      provider = "webhook";
      configured = true;
    }
  } else if (rawProvider === "wablas") {
    if (apiToken) {
      provider = "wablas";
      configured = true;
    }
  } else if (rawProvider === "fonnte" || (!rawProvider && apiToken)) {
    if (apiToken) {
      provider = "fonnte";
      configured = true;
    }
  }

  return {
    configured,
    provider,
    defaultTarget: resolveDefaultWaTarget(),
    hasServiceRoleKey: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()),
    hasCronSecret: Boolean(process.env.CRON_SECRET?.trim()),
  };
}

export function renderWaTemplate(
  template: string,
  vars: Record<string, string>
): string {
  return template.replace(/\{([a-z0-9_]+)\}/gi, (full, key: string) => {
    const k = key.toLowerCase();
    return k in vars ? vars[k] : full;
  });
}

export function formatExpiredAccessWaMessage(
  items: ExpiredAccessWaItem[],
  now: Date = new Date(),
  templates?: {
    single?: string | null;
    batch?: string | null;
  }
): string {
  if (items.length === 0) return "";

  const checkedAt = formatWibDateTime(now);

  if (items.length === 1) {
    const item = items[0];
    const tpl = templates?.single?.trim() || DEFAULT_WA_TEMPLATE_SINGLE;
    return renderWaTemplate(tpl, {
      nama: item.customerName,
      akun: item.accountName,
      user: `User ${item.slotNumber}`,
      login: formatWibDateTime(item.loginAt),
      logout: formatWibDateTime(item.logoutAt),
      wa: item.customerWhatsapp,
      waktu_cek: checkedAt,
    });
  }

  const daftar = items
    .map(
      (item, idx) =>
        `${idx + 1}. *${item.customerName}* — ${item.accountName} (User ${item.slotNumber})\n   Logout: ${formatWibDateTime(item.logoutAt)} | WA: ${item.customerWhatsapp}`
    )
    .join("\n");

  const tpl = templates?.batch?.trim() || DEFAULT_WA_TEMPLATE_BATCH;
  return renderWaTemplate(tpl, {
    jumlah: String(items.length),
    daftar,
    waktu_cek: checkedAt,
  });
}

export async function sendWhatsappMessage(params: {
  targetNumber: string;
  message: string;
  metadata?: Record<string, unknown>;
}): Promise<WhatsappSendResult> {
  const status = getWhatsappGatewayStatus();
  if (!status.configured || !status.provider) {
    return {
      ok: false,
      provider: "none",
      error:
        "WA Gateway belum dikonfigurasi. Tambahkan WHATSAPP_API_TOKEN (Fonnte/Wablas) atau WHATSAPP_WEBHOOK_URL di environment server.",
    };
  }

  const normalized = normalizeWhatsappNumber(params.targetNumber);
  if (!normalized.ok) {
    return {
      ok: false,
      provider: status.provider,
      error: normalized.message,
    };
  }

  const targetE164 = normalized.value;
  const targetDigits = targetE164.replace(/\D/g, "");
  const apiToken = process.env.WHATSAPP_API_TOKEN?.trim() ?? "";

  try {
    if (status.provider === "fonnte") {
      const endpoint =
        process.env.WHATSAPP_API_URL?.trim() || "https://api.fonnte.com/send";
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: apiToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          target: targetDigits,
          message: params.message,
          countryCode: "62",
        }),
        signal: AbortSignal.timeout(10000),
      });
      const text = await res.text();
      if (!res.ok) {
        return {
          ok: false,
          provider: "fonnte",
          error: `HTTP ${res.status}: ${text.slice(0, 200)}`,
        };
      }
      try {
        const json = JSON.parse(text) as { status?: boolean; reason?: string };
        if (json.status === false) {
          return {
            ok: false,
            provider: "fonnte",
            error: json.reason || text.slice(0, 200),
          };
        }
      } catch {
        // Non-JSON response with 2xx treated as sent
      }
      return {
        ok: true,
        provider: "fonnte",
        summary: text.slice(0, 200) || "OK",
      };
    }

    if (status.provider === "wablas") {
      const baseUrl = (
        process.env.WHATSAPP_API_URL?.trim() || "https://solo.wablas.com"
      ).replace(/\/$/, "");
      const res = await fetch(`${baseUrl}/api/send-message`, {
        method: "POST",
        headers: {
          Authorization: apiToken,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          phone: targetDigits,
          message: params.message,
        }),
        signal: AbortSignal.timeout(10000),
      });
      const text = await res.text();
      if (!res.ok) {
        return {
          ok: false,
          provider: "wablas",
          error: `HTTP ${res.status}: ${text.slice(0, 200)}`,
        };
      }
      return {
        ok: true,
        provider: "wablas",
        summary: text.slice(0, 200) || "OK",
      };
    }

    // Generic webhook provider
    const webhookUrl = process.env.WHATSAPP_WEBHOOK_URL!.trim();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (apiToken) {
      headers.Authorization = `Bearer ${apiToken}`;
    }
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers,
      body: JSON.stringify({
        event: "access_expired",
        target: targetE164,
        targetDigits,
        message: params.message,
        ...(params.metadata ?? {}),
      }),
      signal: AbortSignal.timeout(10000),
    });
    const text = await res.text();
    if (!res.ok) {
      return {
        ok: false,
        provider: "webhook",
        error: `HTTP ${res.status}: ${text.slice(0, 200)}`,
      };
    }
    return {
      ok: true,
      provider: "webhook",
      summary: text.slice(0, 200) || "OK",
    };
  } catch (err) {
    return {
      ok: false,
      provider: status.provider,
      error: err instanceof Error ? err.message : "Gagal menghubungi WA Gateway.",
    };
  }
}
