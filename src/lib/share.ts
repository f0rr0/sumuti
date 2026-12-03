import type { Metadata } from "next";

export const publicOrigin = new URL("https://sumuti.netlify.app");

const image = {
  url: "/sumuti-share.png",
  width: 1200,
  height: 630,
  alt: "Sumuti showing a shared-fryer warning on the guest menu",
};

export function shareMetadata(
  title: string,
  description: string,
  path: string
): Metadata {
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      url: path,
      type: "website",
      siteName: "Sumuti",
      locale: "en_GB",
      images: [image],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image],
    },
  };
}
