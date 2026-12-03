import type { Metadata } from "next";
import "@fontsource-variable/manrope";

import "./globals.css";

export const metadata: Metadata = {
  title: "Sumuti | Kitchen workspace",
  description:
    "Supplier evidence, kitchen updates and live dietary information.",
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-GB">
      <body>{children}</body>
    </html>
  );
}
