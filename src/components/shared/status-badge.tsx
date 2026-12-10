import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Clock,
  PauseCircle,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import type { AccessStatus, AccountAdminStatus } from "@/types/domain";

const ACCESS_STATUS_META: Record<
  AccessStatus,
  { label: string; tone: BadgeTone; Icon: typeof CheckCircle2 }
> = {
  TERJADWAL: {
    label: "Terjadwal",
    tone: "scheduled",
    Icon: CalendarClock,
  },
  AKTIF: {
    label: "Aktif (Jadwal)",
    tone: "active",
    Icon: CheckCircle2,
  },
  LOGOUT_HARI_INI: {
    label: "Logout Hari Ini",
    tone: "logout",
    Icon: Clock,
  },
  MASA_AKSES_HABIS: {
    label: "Masa Akses Habis",
    tone: "warning",
    Icon: AlertTriangle,
  },
  LOGOUT_MANUAL: {
    label: "Logout Manual",
    tone: "warning",
    Icon: ShieldAlert,
  },
};

export function AccessStatusBadge({ status }: { status: AccessStatus }) {
  const meta = ACCESS_STATUS_META[status];
  const Icon = meta.Icon;
  return (
    <Badge tone={meta.tone}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{meta.label}</span>
    </Badge>
  );
}

const ACCOUNT_STATUS_META: Record<
  AccountAdminStatus,
  { tone: BadgeTone; Icon: typeof CheckCircle2 }
> = {
  Aktif: { tone: "active", Icon: CheckCircle2 },
  "Tidak Aktif": { tone: "empty", Icon: XCircle },
  "On Hold": { tone: "logout", Icon: PauseCircle },
  Restricted: { tone: "warning", Icon: ShieldAlert },
  Expired: { tone: "warning", Icon: AlertTriangle },
};

export function AccountStatusBadge({ status }: { status: AccountAdminStatus }) {
  const meta = ACCOUNT_STATUS_META[status];
  const Icon = meta.Icon;
  return (
    <Badge tone={meta.tone}>
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{status}</span>
    </Badge>
  );
}
