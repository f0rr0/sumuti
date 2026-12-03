import "server-only";
import { createHash, randomUUID } from "node:crypto";

import { and, asc, desc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import { getEnv } from "@/env";
import { suggestAllergens, halalFlags } from "@/lib/evidence";
import { batches, demoSetup, publicMenu, ukDate } from "@/lib/menu";
import type { AuditEvent, StaffWorkspace } from "@/lib/menu";
import { auditEvents, workspaces } from "@/lib/schema";

type Database = ReturnType<typeof makeDatabase>;
type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
type Connection = Database | Transaction;
type Workspace = { id: string; staffKey: string; guestToken: string };
type EventRow = Omit<AuditEvent, "payload"> & { payload: string };
type Payload = AuditEvent["payload"];

const connections = globalThis as typeof globalThis & { sumutiDb?: Database };

function makeDatabase() {
  return drizzle(
    postgres(getEnv().DATABASE_URL, {
      max: 4,
      prepare: false,
      connect_timeout: 8,
      idle_timeout: 20,
    })
  );
}

function database() {
  connections.sumutiDb ??= makeDatabase();
  return connections.sumutiDb;
}

export function sha256(bytes: string | Buffer) {
  return createHash("sha256").update(bytes).digest("hex");
}

const actor = "Samira Patel · Shift supervisor";
export const cookieName = "sumuti_staff_digbeth";

function hashEvent(workspace: string, event: Omit<EventRow, "hash">) {
  return sha256(
    JSON.stringify([
      workspace,
      event.id,
      event.at,
      event.actor,
      event.payload,
      event.previousHash,
    ])
  );
}

const eventFields = {
  id: auditEvents.id,
  at: auditEvents.at,
  actor: auditEvents.actor,
  payload: auditEvents.payload,
  previousHash: auditEvents.previousHash,
  hash: auditEvents.hash,
};

function eventsFor(connection: Connection, workspace: string) {
  return connection
    .select(eventFields)
    .from(auditEvents)
    .where(eq(auditEvents.workspaceId, workspace))
    .orderBy(asc(auditEvents.id));
}

function projectStaff(workspace: Workspace, rows: EventRow[]): StaffWorkspace {
  const chainValid = rows.every(
    (row, index) =>
      row.id === index + 1 &&
      row.previousHash === (rows[index - 1]?.hash ?? "") &&
      hashEvent(workspace.id, row) === row.hash
  );
  const events = rows.map((row) => ({
    ...row,
    payload: JSON.parse(row.payload) as Payload,
  }));
  return {
    auditId: workspace.id,
    guestToken: workspace.guestToken,
    events,
    chainValid,
    menu: publicMenu(events),
  };
}

function buildEvent(
  workspace: string,
  tail: EventRow | undefined,
  payload: Payload,
  who = actor,
  at = new Date().toISOString()
): EventRow {
  const event = {
    id: (tail?.id ?? 0) + 1,
    at,
    actor: who,
    payload: JSON.stringify(payload),
    previousHash: tail?.hash ?? "",
  };
  return { ...event, hash: hashEvent(workspace, event) };
}

function sampleSource(name: string, text: string) {
  return { name, text, sha256: sha256(text), file: false };
}

function sampleEvents(now: Date): Payload[] {
  const samples = [
    {
      batch: "chicken-a",
      ingredients:
        "Chicken breast (66%), WHEAT flour, water, buttermilk (MILK), rapeseed oil, sea salt, black pepper.",
      precaution: "",
    },
    {
      batch: "halloumi-a",
      ingredients:
        "Sheep’s MILK, goat’s MILK, cow’s MILK, salt, dried mint, microbial coagulant.",
      precaution: "",
    },
    {
      batch: "cauliflower-a",
      ingredients:
        "Cauliflower, chickpea flour, rice flour, rapeseed oil, red pepper, cumin, coriander, salt.",
      precaution: "",
    },
  ] as const;
  const start = new Date(now.getTime() - 62 * 86_400_000);
  const end = new Date(start.getTime() + 364 * 86_400_000);
  const certificate = {
    issuer: "HMC" as const,
    reference: "DEMO-HMC-401",
    validFrom: ukDate(start),
    expires: ukDate(end),
    scope:
      "Northfield Foods, Coventry · frozen buttermilk chicken breast strips, product NF-BC10 (batch RC-401)",
    issuerChecked: true,
  };
  return [
    ...samples.map(({ batch, ingredients, precaution }) => ({
      kind: "ingredient" as const,
      batch,
      check: {
        ingredients,
        contains: suggestAllergens(ingredients),
        mayContain: suggestAllergens(precaution),
        flags: halalFlags(ingredients),
      },
      source: sampleSource(
        `${batches[batch].supplier} · ${batches[batch].lot} product specification`,
        `Ingredients: ${ingredients}\nMay contain: ${precaution || "None declared"}`
      ),
    })),
    {
      kind: "certificate",
      batch: "chicken-a",
      check: certificate,
      source: sampleSource(
        "Northfield · sample certificate",
        `HMC demo certificate\nCertificate no: ${certificate.reference}\nValid from: ${certificate.validFrom}\nExpires: ${certificate.expires}\nScope: ${certificate.scope}`
      ),
    },
    demoSetup,
  ];
}

export async function createWorkspace() {
  const workspace = {
    id: randomUUID(),
    staffKey: randomUUID(),
    guestToken: randomUUID(),
  };
  const now = new Date();
  return await database().transaction(async (tx) => {
    await tx.insert(workspaces).values(workspace);
    const rows: EventRow[] = [];
    for (const [index, event] of sampleEvents(now).entries()) {
      const at = new Date(
        now.getTime() - (4 - index) * 86_400_000
      ).toISOString();
      const who =
        event.kind === "setup" ? actor : "Ellis Morgan · Kitchen manager";
      rows.push(buildEvent(workspace.id, rows.at(-1), event, who, at));
    }
    await tx
      .insert(auditEvents)
      .values(rows.map((row) => ({ ...row, workspaceId: workspace.id })));
    return {
      staffKey: workspace.staffKey,
      data: projectStaff(workspace, rows),
    };
  });
}

export async function getStaff(staffKey: string) {
  const db = database();
  const [workspace] = await db
    .select()
    .from(workspaces)
    .where(eq(workspaces.staffKey, staffKey));
  return workspace
    ? projectStaff(workspace, await eventsFor(db, workspace.id))
    : null;
}

export async function getGuest(token: string) {
  const kind = sql`${auditEvents.payload}::jsonb ->> 'kind'`;
  const batch = sql`case when (${kind}) in ('ingredient', 'certificate') then ${auditEvents.payload}::jsonb ->> 'batch' end`;
  // The public menu only needs the latest evidence per batch and the latest shift choices.
  const rows = await database()
    .selectDistinctOn([kind, batch], {
      id: auditEvents.id,
      at: auditEvents.at,
      payload: auditEvents.payload,
    })
    .from(workspaces)
    .innerJoin(auditEvents, eq(workspaces.id, auditEvents.workspaceId))
    .where(eq(workspaces.guestToken, token))
    .orderBy(asc(kind), asc(batch), desc(auditEvents.id));
  if (!rows.length) {
    return null;
  }
  return publicMenu(
    rows
      .toSorted((left, right) => left.id - right.id)
      .map((row) => ({ ...row, payload: JSON.parse(row.payload) as Payload }))
  );
}

export async function appendEvent(
  staffKey: string,
  expected: number,
  payload: Payload,
  file: Buffer | null
) {
  return await database().transaction(async (tx) => {
    const [workspace] = await tx
      .select()
      .from(workspaces)
      .where(eq(workspaces.staffKey, staffKey))
      .for("update");
    if (!workspace) {
      return { status: 401 as const };
    }
    const rows = await eventsFor(tx, workspace.id);
    const tail = rows.at(-1);
    if (tail?.id !== expected) {
      const applied = rows.find((row) => row.id === expected + 1);
      if (applied?.payload === JSON.stringify(payload)) {
        return { status: 200 as const, data: projectStaff(workspace, rows) };
      }
      return { status: 409 as const };
    }
    const row = buildEvent(workspace.id, tail, payload);
    await tx
      .insert(auditEvents)
      .values({ ...row, workspaceId: workspace.id, fileBytes: file });
    rows.push(row);
    return { status: 200 as const, data: projectStaff(workspace, rows) };
  });
}

export async function getEvidenceFile(staffKey: string, id: number) {
  const [row] = await database()
    .select({ file: auditEvents.fileBytes, payload: auditEvents.payload })
    .from(workspaces)
    .innerJoin(auditEvents, eq(workspaces.id, auditEvents.workspaceId))
    .where(and(eq(workspaces.staffKey, staffKey), eq(auditEvents.id, id)));
  if (!row?.file) {
    return null;
  }
  const payload = JSON.parse(row.payload) as Payload;
  if (!("source" in payload) || sha256(row.file) !== payload.source.sha256) {
    return null;
  }
  return { file: row.file, name: payload.source.name };
}
