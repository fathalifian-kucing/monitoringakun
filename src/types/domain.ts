export type UserRole = "owner" | "admin";

export type AccountPlan = "Pro" | "Max 5x" | "Max 20x" | "Lainnya";

export type AccountAdminStatus =
  | "Aktif"
  | "Tidak Aktif"
  | "On Hold"
  | "Restricted"
  | "Expired";

export type PackageType = "daily" | "weekly" | "monthly" | "custom";

export type AccessStatus =
  | "TERJADWAL"
  | "AKTIF"
  | "LOGOUT_HARI_INI"
  | "MASA_AKSES_HABIS"
  | "LOGOUT_MANUAL";

export type NotificationType = "24h" | "6h" | "1h" | "expired";

export interface Profile {
  id: string;
  full_name: string;
  username?: string | null;
  role: UserRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Account {
  id: string;
  name: string;
  email: string;
  plan: AccountPlan;
  activation_date: string; // YYYY-MM-DD
  expiration_date: string; // YYYY-MM-DD
  slot_capacity: number; // always 5 in v1
  status: AccountAdminStatus;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

export interface AccountSlot {
  id: string;
  account_id: string;
  slot_number: number; // 1..5
  created_at: string;
}

export interface AccessLog {
  id: string;
  slot_id: string;
  customer_name: string;
  whatsapp_number: string;
  location: string;
  package_type: PackageType;
  login_at: string; // ISO UTC timestamptz
  logout_at: string; // ISO UTC timestamptz
  notes: string | null;
  created_by: string | null;
  updated_by: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
  deleted_by: string | null;
  deletion_reason: string | null;
  manual_logout_at?: string | null;
  manual_logout_by?: string | null;
  manual_logout_reason?: string | null;
  original_logout_at?: string | null;
}

export interface AccessLogWithRelation extends AccessLog {
  slot_number: number;
  account_id: string;
  account_name: string;
  account_email: string;
  account_status: AccountAdminStatus;
  account_expiration_date: string;
  account_archived_at: string | null;
}

export interface AppNotification {
  id: string;
  user_id: string;
  access_log_id: string;
  scheduled_logout_at: string;
  notification_type: NotificationType;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  changed_fields: Record<string, unknown> | null;
  metadata_redacted: Record<string, unknown> | null;
  created_at: string;
  actor_name?: string | null;
}

export type MutationErrorCode =
  | "VALIDATION"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "STALE"
  | "SERVER_ERROR";

export type MutationResult<T> =
  | { ok: true; data: T }
  | {
      ok: false;
      code: MutationErrorCode;
      message: string;
      fieldErrors?: Record<string, string>;
    };
