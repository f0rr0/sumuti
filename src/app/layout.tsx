import type { Metadata } from "next";
import "@fontsource-variable/manrope";

import { publicOrigin, shareMetadata } from "@/lib/share";

import "./globals.css";

export const metadata: Metadata = {
  metadataBase: publicOrigin,
  ...shareMetadata(
    "Sumuti | Live allergen and halal information",
    "Follow a kitchen shift from supplier checks to live guest menu updates.",
    "/"
  ),
  robots: { index: false, follow: false },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en-GB"
      data-hosted-demo={
        process.env.NEXT_PUBLIC_HOSTED_DEMO === "1" || undefined
      }
    >
      <body>{children}</body>
    </html>
  );
}
