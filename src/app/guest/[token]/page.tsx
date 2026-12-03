import type { Metadata } from "next";

import GuestMenu from "@/components/sumuti/guest-menu";
import { venue } from "@/lib/menu";

export const metadata: Metadata = {
  title: `Allergens and halal | ${venue}`,
  description: "Live dietary information for the Sumuti demo kitchen.",
  robots: { index: false, follow: false },
};

export default async function GuestPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return <GuestMenu token={token} />;
}
