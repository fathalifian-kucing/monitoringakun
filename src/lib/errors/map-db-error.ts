import type { MutationErrorCode } from "@/types/domain";

interface PgLikeError {
  code?: string;
  message?: string;
}

export function mapDbError(err: unknown): {
  code: MutationErrorCode;
  message: string;
} {
  const pgErr = (err ?? {}) as PgLikeError;
  const code = pgErr.code ?? "";
  const msg = pgErr.message ?? "";

  if (code === "23P01") {
    return {
      code: "CONFLICT",
      message:
        "Jadwal bentrok pada slot yang sama. Pilih slot atau rentang waktu lain.",
    };
  }
  if (code === "23505") {
    return {
      code: "CONFLICT",
      message: "Data duplikat terdeteksi (email akun sudah terdaftar).",
    };
  }
  if (code === "40001") {
    return {
      code: "STALE",
      message:
        "Data telah diubah oleh admin lain. Muat ulang halaman sebelum menyimpan kembali.",
    };
  }
  if (code === "42501") {
    const clean = msg.replace(/^FORBIDDEN:\s*/i, "").trim();
    return {
      code: "FORBIDDEN",
      message: clean || "Anda tidak memiliki izin untuk aksi ini.",
    };
  }
  if (code === "P0002") {
    const clean = msg.replace(/^NOT_FOUND:\s*/i, "").trim();
    return {
      code: "NOT_FOUND",
      message: clean || "Data tidak ditemukan.",
    };
  }
  if (code === "23514" || code === "22023") {
    const clean = msg.replace(/^(CONFLICT|VALIDATION):\s*/i, "").trim();
    return {
      code: code === "23514" ? "CONFLICT" : "VALIDATION",
      message: clean || "Input atau aturan bisnis tidak valid.",
    };
  }

  return {
    code: "SERVER_ERROR",
    message: "Terjadi kesalahan server saat memproses permintaan.",
  };
}
