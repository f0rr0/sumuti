import type { NextRequest } from "next/server";
import { z } from "zod";

import { cookieName, getEvidenceFile } from "@/lib/store";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const key = z.uuid().safeParse(request.cookies.get(cookieName)?.value).data;
  const { id: requestedId } = await params;
  const id = z.coerce
    .number()
    .int()
    .min(1)
    .max(2_147_483_647)
    .safeParse(requestedId).data;
  let record: Awaited<ReturnType<typeof getEvidenceFile>> = null;
  try {
    record = key && id ? await getEvidenceFile(key, id) : null;
  } catch {
    return new Response("Unable to load the supplier file. Try again.", {
      status: 503,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  if (!record) {
    return new Response("Supplier file unavailable", {
      status: 404,
      headers: { "Cache-Control": "private, no-store" },
    });
  }
  const filename = record.name.replaceAll(/[^\w. -]/gu, "_");
  const utf8 = encodeURIComponent(record.name.toWellFormed()).replaceAll(
    /['()*]/gu,
    (character) => `%${character.codePointAt(0)?.toString(16)}`
  );
  return new Response(new Uint8Array(record.file), {
    headers: {
      "Content-Type": "application/octet-stream",
      "Content-Disposition": `attachment; filename="${filename}"; filename*=UTF-8''${utf8}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
