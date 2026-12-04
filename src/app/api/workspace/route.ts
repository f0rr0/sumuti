import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { z } from "zod";

import {
  documentType,
  maxPdfBytes,
  maxPdfMb,
  maxPhotoMb,
  sizeLimit,
} from "@/lib/document-file";
import { allergenNames, halalFlags, readEvidence } from "@/lib/evidence";
import { batches } from "@/lib/menu";
import type { BatchId } from "@/lib/menu";
import {
  appendEvent,
  cookieName,
  createWorkspace,
  getStaff,
  sha256,
} from "@/lib/store";

const privateHeaders = { "Cache-Control": "private, no-store" };
const batchIds = Object.keys(batches) as [BatchId, ...BatchId[]];
const extracted = z.string().trim().max(16_000);
const changes = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("fryer"),
    fryer: z.enum(["dedicated", "shared"]),
  }),
  z.object({
    kind: z.literal("grill"),
    grill: z.enum(["dedicated", "shared"]),
  }),
  z.object({
    kind: z.literal("batch"),
    batch: z.enum(["chicken-a", "chicken-b"]),
  }),
  z.object({
    kind: z.literal("ingredient"),
    batch: z.enum(batchIds),
    raw: extracted,
    reviewed: z.literal(true),
    check: z.object({
      ingredients: z.string().trim().min(1).max(5000),
      contains: z.array(z.enum(allergenNames)).max(14),
      mayContain: z.array(z.enum(allergenNames)).max(14),
    }),
  }),
  z.object({
    kind: z.literal("certificate"),
    batch: z.enum(batchIds),
    raw: extracted,
    reviewed: z.literal(true),
    check: z
      .object({
        issuer: z.enum(["HMC", "HFA"]),
        reference: z.string().trim().min(1).max(100),
        validFrom: z.iso.date(),
        expires: z.iso.date(),
        scope: z.string().trim().min(1).max(500),
        issuerChecked: z.boolean(),
      })
      .refine(
        ({ validFrom, expires }) => validFrom <= expires,
        "Choose an end date on or after the start date."
      ),
  }),
]);

const requestSchema = z.object({
  expected: z.number().int().positive(),
  change: changes,
});

function reply(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: privateHeaders });
}

function databaseErrorCode(error: unknown) {
  const cause = error instanceof Error ? error.cause : undefined;
  return typeof cause === "object" && cause !== null && "code" in cause
    ? cause.code
    : "Database error";
}

function staffKey(request: NextRequest) {
  return z.uuid().safeParse(request.cookies.get(cookieName)?.value).data;
}

export async function GET(request: NextRequest) {
  try {
    const key = staffKey(request);
    const existing = key ? await getStaff(key) : null;
    if (existing) {
      return reply(existing);
    }
    const workspace = await createWorkspace();
    const response = reply(workspace.data);
    response.cookies.set(cookieName, workspace.staffKey, {
      httpOnly: true,
      path: "/",
      sameSite: "strict",
      maxAge: 60 * 60 * 24 * 30,
      secure:
        request.nextUrl.protocol === "https:" ||
        request.headers.get("x-forwarded-proto") === "https",
    });
    return response;
  } catch (error) {
    console.error("Unable to open workspace", databaseErrorCode(error));
    return reply(
      {
        error:
          "Unable to open the demo. Check the database connection and try again.",
      },
      503
    );
  }
}

const uploadTooLarge = `Choose a PDF up to ${maxPdfMb} MB or a photo up to ${maxPhotoMb} MB.`;

function boundedBody(request: NextRequest, limit: number) {
  let received = 0;
  const limiter = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, stream) {
      received += chunk.byteLength;
      if (received > limit) {
        throw new RangeError("Body size limit exceeded");
      }
      stream.enqueue(chunk);
    },
  });
  return new Response(request.body?.pipeThrough(limiter), {
    headers: request.headers,
  });
}

async function readUpdate(request: NextRequest) {
  const multipart = request.headers
    .get("content-type")
    ?.startsWith("multipart/form-data");
  const limit = (multipart ? maxPdfBytes : 0) + 150_000;
  if (Number(request.headers.get("content-length")) > limit) {
    return reply(
      { error: multipart ? uploadTooLarge : "The update is too large." },
      413
    );
  }

  let payload: unknown;
  let file: FormDataEntryValue | null = null;
  try {
    const body = boundedBody(request, limit);
    if (multipart) {
      const form = await body.formData();
      payload = JSON.parse(String(form.get("payload")));
      file = form.get("file");
    } else {
      payload = await body.json();
    }
  } catch (cause) {
    if (cause instanceof RangeError) {
      return reply(
        { error: multipart ? uploadTooLarge : "The update is too large." },
        413
      );
    }
    return reply(
      { error: "Unable to read the update. Choose the file again and retry." },
      400
    );
  }

  return { payload, file };
}

export async function POST(request: NextRequest) {
  const key = staffKey(request);
  if (!key || request.headers.get("sec-fetch-site") === "cross-site") {
    return reply({ error: "Reload the kitchen workspace and try again." }, 401);
  }
  const body = await readUpdate(request);
  if (body instanceof Response) {
    return body;
  }
  const { payload, file } = body;

  const parsed = requestSchema.safeParse(payload);
  if (!parsed.success) {
    return reply(
      {
        error:
          "Check the required fields, confirmation and certificate dates, then try again.",
      },
      400
    );
  }

  const { expected, change } = parsed.data;
  try {
    let result: Awaited<ReturnType<typeof appendEvent>>;
    if (change.kind === "ingredient" || change.kind === "certificate") {
      if (!(file instanceof File) || !file.size) {
        return reply({ error: "Choose a supplier file." }, 400);
      }
      if (file.size > sizeLimit(file.type)) {
        return reply({ error: uploadTooLarge }, 413);
      }
      const bytes = Buffer.from(await file.arrayBuffer());
      if (documentType(bytes) !== file.type) {
        return reply(
          {
            error: "Choose a PDF, JPEG, PNG, WebP or HEIC file.",
          },
          400
        );
      }
      if (
        change.kind === "certificate" &&
        readEvidence(change.raw).unsupportedIssuer
      ) {
        return reply(
          { error: "Choose an HMC or HFA certificate for this batch." },
          400
        );
      }
      const source = {
        name: file.name.slice(0, 200),
        text: change.raw,
        sha256: sha256(bytes),
        file: true,
      };
      const { batch } = change;
      const evidence =
        change.kind === "ingredient"
          ? {
              kind: change.kind,
              batch,
              source,
              check: {
                ...change.check,
                flags: halalFlags(change.check.ingredients),
              },
            }
          : { kind: change.kind, batch, source, check: change.check };
      result = await appendEvent(key, expected, evidence, bytes);
    } else {
      result = await appendEvent(key, expected, change, null);
    }
    if (result.status === 409) {
      return reply(
        {
          error:
            "The kitchen changed while you were working. Check the latest details and try again.",
        },
        409
      );
    }
    if (result.status === 401) {
      return reply(
        { error: "Reload the kitchen workspace and try again." },
        401
      );
    }
    return reply(result.data);
  } catch (error) {
    console.error("Unable to save workspace update", databaseErrorCode(error));
    return reply(
      {
        error:
          "Unable to save the update. Check your connection and try again.",
      },
      503
    );
  }
}
