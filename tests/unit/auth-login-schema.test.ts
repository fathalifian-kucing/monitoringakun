import { describe, expect, it } from "vitest";
import {
  loginSchema,
  resolveInternalAuthEmail,
} from "@/lib/validation/schemas";

describe("Validasi Login Berbasis Username", () => {
  it("Menerima username tanpa email dan password pendek seperti kucing / 123", () => {
    const parsed = loginSchema.safeParse({
      username: "kucing",
      password: "123",
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.username).toBe("kucing");
      expect(parsed.data.password).toBe("123");
    }
  });

  it("Menolak username kosong, terlalu pendek, atau mengandung spasi/@", () => {
    expect(loginSchema.safeParse({ username: "", password: "123" }).success).toBe(
      false
    );
    expect(loginSchema.safeParse({ username: "a", password: "123" }).success).toBe(
      false
    );
    expect(
      loginSchema.safeParse({
        username: "kucing@gmail.com",
        password: "123",
      }).success
    ).toBe(false);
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

  it("Memetakan username menjadi email internal konsisten", () => {
    expect(resolveInternalAuthEmail("  Kucing ")).toBe(
      "kucing@ngampus.internal"
    );
    expect(resolveInternalAuthEmail("admin.ngampus_1")).toBe(
      "admin.ngampus_1@ngampus.internal"
    );
  });
});
