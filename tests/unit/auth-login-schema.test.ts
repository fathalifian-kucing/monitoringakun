import { describe, expect, it } from "vitest";
import {
  loginSchema,
  resolveInternalAuthEmail,
} from "@/lib/validation/schemas";

describe("Validasi Login Berbasis Username / Email", () => {
  it("Menerima username tanpa email maupun email lengkap", () => {
    const u = loginSchema.safeParse({
      username: "kucing",
      password: "123",
    });
    expect(u.success).toBe(true);

    const e = loginSchema.safeParse({
      username: "fathalifian@gmail.com",
      password: "12345Sapii",
    });
    expect(e.success).toBe(true);
  });

  it("Menolak username kosong, terlalu pendek, atau mengandung spasi", () => {
    expect(loginSchema.safeParse({ username: "", password: "123" }).success).toBe(
      false
    );
    expect(loginSchema.safeParse({ username: "a", password: "123" }).success).toBe(
      false
    );
    expect(
      loginSchema.safeParse({
        username: "kucing manis",
        password: "123",
      }).success
    ).toBe(false);
  });

  it("Menolak password kosong", () => {
    expect(
      loginSchema.safeParse({ username: "kucing", password: "" }).success
    ).toBe(false);
  });

  it("Memetakan username menjadi email internal dan mempertahankan email asli", () => {
    expect(resolveInternalAuthEmail("  Kucing ")).toBe(
      "kucing@ngampus.internal"
    );
    expect(resolveInternalAuthEmail("fathalifian@gmail.com")).toBe(
      "fathalifian@gmail.com"
    );
  });
});
