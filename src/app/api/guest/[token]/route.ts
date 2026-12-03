import { z } from "zod";

import { getGuest } from "@/lib/store";

const headers = { "Cache-Control": "private, no-store" };

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string }> }
) {
  const { token } = await params;
  if (!z.uuid().safeParse(token).success) {
    return Response.json(
      { error: "Menu unavailable" },
      { status: 404, headers }
    );
  }
  try {
    const menu = await getGuest(token);
    return menu
      ? Response.json(menu, { headers })
      : Response.json({ error: "Menu unavailable" }, { status: 404, headers });
  } catch {
    return Response.json(
      { error: "Live updates unavailable" },
      { status: 503, headers }
    );
  }
}
