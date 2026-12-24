import type { Metadata } from "next";
import { Toaster } from "sonner";
import "./globals.css";

export const metadata: Metadata = {
  title: "Sari Açaiteria · Mini-ERP",
  description:
    "Sistema de Gestão para Açaiteria: estoque em dois estágios, ficha técnica, ordens de produção e fechamento semanal na quarta-feira.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="font-sans">
        {children}
        <Toaster position="top-right" richColors closeButton />
      </body>
    </html>
  );
}
