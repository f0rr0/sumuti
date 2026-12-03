import {
  customType,
  integer,
  pgSchema,
  primaryKey,
  text,
  uuid,
} from "drizzle-orm/pg-core";

const schema = pgSchema("sumuti");
const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

export const workspaces = schema.table("workspaces", {
  id: uuid("id").primaryKey(),
  staffKey: uuid("staff_key").notNull().unique(),
  guestToken: uuid("guest_token").notNull().unique(),
});

export const auditEvents = schema.table(
  "audit_events",
  {
    workspaceId: uuid("workspace_id")
      .notNull()
      .references(() => workspaces.id),
    id: integer("id").notNull(),
    at: text("at").notNull(),
    actor: text("actor").notNull(),
    payload: text("payload").notNull(),
    previousHash: text("previous_hash").notNull(),
    hash: text("hash").notNull(),
    fileBytes: bytea("file_bytes"),
  },
  (table) => [primaryKey({ columns: [table.workspaceId, table.id] })]
);
