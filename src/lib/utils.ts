import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function maskWhatsapp(wa: string): string {
  const clean = wa.trim();
  if (clean.length <= 7) return "****";
  const prefix = clean.slice(0, 5);
  const suffix = clean.slice(-4);
  return `${prefix}****${suffix}`;
}
