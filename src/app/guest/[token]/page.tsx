import type { Metadata } from "next";

import GuestMenu from "@/components/sumuti/guest-menu";
import { venue } from "@/lib/menu";
import { shareMetadata } from "@/lib/share";

type GuestPageProps = { params: Promise<{ token: string }> };

export async function generateMetadata({
  params,
}: GuestPageProps): Promise<Metadata> {
  const { token } = await params;
  return shareMetadata(
    `Allergens and halal | ${venue}`,
    "View the demo menu, allergen declarations and kitchen updates for Table 4.",
    `/guest/${encodeURIComponent(token)}`
  );
}

export default async function GuestPage({ params }: GuestPageProps) {
  const { token } = await params;
  return <GuestMenu token={token} />;
}
