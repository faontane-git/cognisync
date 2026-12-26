import type { Metadata } from "next";
import "@fontsource-variable/dm-sans/index.css";
import "./globals.css";
import "./workspace.css";

export const metadata: Metadata = {
  title: "CogniSync | Gestión Clínica de Salud Mental",
  description:
    "Sistema SaaS integral para clínicas de salud mental: expediente digital, notas SOAP/DAP con IA y mapas de calor longitudinales.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="min-h-screen antialiased">{children}</body>
    </html>
  );
}
