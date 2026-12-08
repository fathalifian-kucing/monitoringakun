import type { Metadata } from "next";
import { ToastProvider } from "@/components/shared/toast";
import "./globals.css";

export const metadata: Metadata = {
  title: "Monitoring Akun Claude — Ngampus",
  description:
    "Dashboard internal Ngampus untuk pencatatan jadwal akses, slot akun Claude, agenda logout, dan laporan penggunaan.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" className="h-full antialiased">
      <body className="min-h-full flex flex-col bg-white text-[#18181B]">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
