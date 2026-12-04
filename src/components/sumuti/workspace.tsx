"use client";

import {
  ArrowDownToLine,
  ArrowUpRight,
  BookOpen,
  CircleAlert,
  ClipboardList,
  FileText,
  Flame,
  Grid2X2,
  LayoutGrid,
  QrCode,
  Repeat2,
  ShieldCheck,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRef, useState } from "react";
import useSWR from "swr";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { batches, dateLabel, eventTitle, timeLabel, venue } from "@/lib/menu";
import type { Change, StaffWorkspace } from "@/lib/menu";

import { Disclosure, getJson, RequestError, Status, Wordmark } from "./shared";
import type { SaveChange } from "./shared";

const EvidencePanel = dynamic(() => import("./evidence-panel"), {
  loading: () => <output className="loading-line">Loading evidence…</output>,
});
const GuestQr = dynamic(() => import("./guest-qr"), {
  loading: () => <output className="loading-line">Loading QR code…</output>,
});

const navigation = [
  { key: "service", label: "Service", href: "/", Icon: LayoutGrid },
  {
    key: "evidence",
    label: "Evidence",
    href: "/?view=evidence",
    Icon: FileText,
  },
  {
    key: "audit",
    label: "Audit trail",
    href: "/?view=audit",
    Icon: ClipboardList,
  },
  { key: "guest", label: "Guest QR", href: "/?view=guest", Icon: QrCode },
] as const;

export type WorkspaceView = (typeof navigation)[number]["key"];

const titles = {
  service: "Service",
  evidence: "Supplier evidence",
  audit: "Audit trail",
  guest: "Guest QR",
} as const;

export default function Workspace({ view }: { view: WorkspaceView }) {
  const { data, error, mutate } = useSWR<StaffWorkspace>(
    "/api/workspace",
    getJson,
    {
      refreshInterval: 8000,
      errorRetryCount: 2,
    }
  );
  const [notice, setNotice] = useState("");

  const save: SaveChange = async (
    change,
    file,
    expected = data?.events.at(-1)?.id
  ) => {
    if (expected === undefined) {
      throw new Error("Reload the workspace and try again.");
    }
    const payload = JSON.stringify({ expected, change });
    const form = new FormData();
    if (file) {
      form.set("payload", payload);
      form.set("file", file);
    }
    try {
      const updated = await getJson<StaffWorkspace>("/api/workspace", {
        method: "POST",
        body: file ? form : payload,
        headers: file ? undefined : { "Content-Type": "application/json" },
      });
      await mutate(updated, { revalidate: false });
      setNotice("Saved to the guest menu and audit trail.");
      return updated;
    } catch (cause) {
      if (cause instanceof RequestError && cause.status === 409) {
        await mutate().catch(() => null);
      }
      throw cause;
    }
  };

  return (
    <div className="workspace">
      <a href="#main" className="skip-link">
        Skip to content
      </a>
      <aside className="rail">
        <div className="rail-brand">
          <Wordmark />
        </div>
        <nav className="workspace-nav" aria-label="Workspace">
          {navigation.map(({ key, label, href, Icon }) => (
            <Link
              href={href}
              key={key}
              aria-current={view === key ? "page" : undefined}
            >
              <Icon aria-hidden="true" size={21} strokeWidth={1.8} />
              <span>{label}</span>
            </Link>
          ))}
        </nav>
      </aside>

      <div className="workspace-body">
        <header className="topbar">
          <div className="topbar-inner">
            <div className="top-brand">
              <Wordmark />
            </div>
            <span className="workspace-venue">
              {venue}
              {data?.menu.location && <small>{data.menu.location}</small>}
            </span>
            <Status>Demo</Status>
          </div>
        </header>

        <main id="main" className="workspace-main" tabIndex={-1}>
          <div className="page-heading">
            <h1>{titles[view]}</h1>
            {data && view === "service" && (
              <Link
                className={buttonVariants({ variant: "outline" })}
                href={`/guest/${data.guestToken}`}
                target="_blank"
                rel="noreferrer"
                aria-label="Open guest menu"
              >
                <ArrowUpRight data-icon="inline-start" />
                Guest menu
              </Link>
            )}
          </div>
          <output className="sr-only">{notice}</output>
          {error && (
            <Alert variant="destructive">
              <CircleAlert />
              <AlertTitle>Workspace unavailable</AlertTitle>
              <AlertDescription>
                Reconnect to see the latest service details.
                <div>
                  <Button variant="outline" onClick={() => void mutate()}>
                    Try again
                  </Button>
                </div>
              </AlertDescription>
            </Alert>
          )}
          {!data && !error && (
            <output className="loading-line">Loading workspace…</output>
          )}
          {data && view === "service" && (
            <ServiceBoard data={data} save={save} />
          )}
          {data && view === "evidence" && (
            <EvidencePanel data={data} save={save} />
          )}
          {data && view === "audit" && <AuditPanel data={data} />}
          {data && view === "guest" && <GuestQr token={data.guestToken} />}
        </main>
      </div>
    </div>
  );
}

type Prompt = {
  button: string;
  title: string;
  description: string;
  change: Change;
};

function ServiceBoard({
  data,
  save,
}: {
  data: StaffWorkspace;
  save: SaveChange;
}) {
  const { menu } = data;
  const [prompt, setPrompt] = useState<(Prompt & { expected: number }) | null>(
    null
  );
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState("");
  const [stale, setStale] = useState(false);
  const trigger = useRef<HTMLButtonElement | null>(null);
  const shared = menu.fryer === "shared";
  const grillShared = menu.grill === "shared";
  const replacement = Boolean(menu.dishes[0]?.replacement);
  const batch = batches[replacement ? "chicken-b" : "chicken-a"];
  const controls: {
    name: string;
    value: string;
    Icon: typeof Flame;
    warning: boolean;
    action: Prompt;
  }[] = [
    {
      name: "Fryer in use",
      value: shared ? "Shared standby fryer" : "Dedicated fryer",
      Icon: Flame,
      warning: shared,
      action: shared
        ? {
            button: "Restore dedicated fryer",
            title: "Restore dedicated fryer?",
            description:
              "The chicken’s shared-fryer warning will clear from the guest menu.",
            change: { kind: "fryer", fryer: "dedicated" },
          }
        : {
            button: "Use standby fryer",
            title: "Use the standby fryer?",
            description: `The fryer also cooks ${menu.standbyFryer.foods}. Guests will see this on the chicken dish.`,
            change: { kind: "fryer", fryer: "shared" },
          },
    },
    {
      name: "Grill in use",
      value: grillShared ? "Shared grill" : "Dedicated grill",
      Icon: Grid2X2,
      warning: grillShared,
      action: grillShared
        ? {
            button: "Restore dedicated grill",
            title: "Restore dedicated grill?",
            description:
              "The beef burger’s shared-grill warning will clear from the guest menu.",
            change: { kind: "grill", grill: "dedicated" },
          }
        : {
            button: "Use shared grill",
            title: "Use the shared grill?",
            description: `The grill also cooks ${menu.sharedGrill?.foods ?? "pork"}. Guests will see this on the beef burger.`,
            change: { kind: "grill", grill: "shared" },
          },
    },
    {
      name: "Chicken batch",
      value: `${batch.name} · ${batch.lot}`,
      Icon: Repeat2,
      warning: replacement,
      action: replacement
        ? {
            button: "Restore original batch",
            title: "Restore original chicken?",
            description: `Guests will see the supplier evidence for ${batches["chicken-a"].lot}.`,
            change: { kind: "batch", batch: "chicken-a" },
          }
        : {
            button: "Use replacement batch",
            title: "Use replacement chicken?",
            description: `Switch to ${batches["chicken-b"].supplier}, lot ${batches["chicken-b"].lot}. The guest menu will update to match.`,
            change: { kind: "batch", batch: "chicken-b" },
          },
    },
  ];

  async function publish() {
    if (!prompt) {
      return;
    }
    setBusy(true);
    setIssue("");
    try {
      await save(prompt.change, undefined, prompt.expected);
      setOpen(false);
    } catch (cause) {
      if (cause instanceof RequestError && cause.status === 409) {
        setStale(true);
        setIssue("Service changed. Close this and check the current setting.");
      } else {
        setIssue(
          cause instanceof Error ? cause.message : "Couldn’t save. Try again."
        );
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="service-grid">
        <section className="panel grouped-panel" aria-labelledby="shift-title">
          <div className="panel-heading">
            <h2 id="shift-title">Shift controls</h2>
            <p className="fine-print">
              Changes go straight to the guest menu and audit trail.
            </p>
          </div>
          <div className="control-list">
            {controls.map(({ action, name, value, Icon, warning }) => (
              <div key={name} className="control-row">
                <span
                  className="item-icon"
                  data-warning={warning ? "" : undefined}
                >
                  <Icon size={20} aria-hidden="true" />
                </span>
                <div className="control-label">
                  <h3>{name}</h3>
                  <p>{value}</p>
                </div>
                <div className="control-action">
                  <Button
                    variant="secondary"
                    onClick={(event) => {
                      trigger.current = event.currentTarget;
                      setIssue("");
                      setStale(false);
                      setPrompt({
                        ...action,
                        expected: data.events.at(-1)?.id ?? 0,
                      });
                      setOpen(true);
                    }}
                  >
                    {action.button}
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="panel grouped-panel" aria-labelledby="menu-title">
          <div className="panel-heading">
            <h2 id="menu-title">On the menu</h2>
          </div>
          <ul className="menu-list">
            {menu.dishes.map((dish) => {
              const batchStatus = dish.replacement ? "Batch changed" : null;
              const status = dish.sharedEquipment
                ? `Shared ${dish.sharedEquipment}`
                : batchStatus;
              return (
                <li key={dish.id}>
                  <div>
                    <h3>{dish.name}</h3>
                    <p>
                      {dish.ingredientReview
                        ? dish.contains.join(", ") || "No allergens declared"
                        : "Supplier review pending"}
                    </p>
                    {dish.halalNote && <p>{dish.halalNote}</p>}
                    {dish.replacement && !dish.ingredientReview && (
                      <Link className="review-link" href="/?view=evidence">
                        Review the replacement spec
                      </Link>
                    )}
                  </div>
                  {status && <Status tone="warning">{status}</Status>}
                </li>
              );
            })}
          </ul>
        </section>
      </div>

      <Disclosure
        className="panel walkthrough event-details"
        label="Demo walkthrough"
        icon={BookOpen}
      >
        <ol>
          <li>
            <Link
              href={`/guest/${data.guestToken}`}
              target="_blank"
              rel="noreferrer"
            >
              Open the guest menu
            </Link>{" "}
            on another screen.
          </li>
          <li>
            Use the standby fryer and the shared grill. Check the chicken and
            beef burger for pork cross-contact.
          </li>
          <li>
            Find the pork gelatine in the Camembert glaze and the dark rum in
            the tiramisu.
          </li>
          <li>
            Switch the chicken batch and{" "}
            <Link href="/?view=evidence">scan the sample spec</Link>. Check how
            the allergen list changes.
          </li>
          <li>
            Save the sample certificate and{" "}
            <Link href="/?view=audit">check the audit trail</Link>.
          </li>
        </ol>
      </Disclosure>

      <Dialog
        open={open}
        onOpenChange={(nextOpen, details) => {
          if (!nextOpen && busy) {
            details.cancel();
            return;
          }
          setOpen(nextOpen);
        }}
      >
        {prompt && (
          <DialogContent finalFocus={trigger} showCloseButton={false}>
            <DialogTitle>{prompt.title}</DialogTitle>
            <DialogDescription>{prompt.description}</DialogDescription>
            {issue && (
              <p className="form-error" role="alert">
                {issue}
              </p>
            )}
            <DialogFooter>
              <DialogClose
                render={<Button variant="outline" />}
                disabled={busy}
              >
                {stale ? "Close" : "Cancel"}
              </DialogClose>
              {!stale && (
                <Button onClick={() => void publish()} disabled={busy}>
                  {busy ? "Saving…" : prompt.button}
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}

const eventIcons = {
  setup: ClipboardList,
  certificate: ShieldCheck,
  fryer: Flame,
  grill: Grid2X2,
  batch: Repeat2,
  ingredient: BookOpen,
};
const pageSize = 20;

function AuditPanel({ data }: { data: StaffWorkspace }) {
  const [visible, setVisible] = useState(pageSize);
  function exportAudit() {
    const file = new Blob(
      [
        JSON.stringify(
          {
            workspace: data.auditId,
            venue,
            chainValid: data.chainValid,
            events: data.events,
          },
          null,
          2
        ),
      ],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sumuti-audit.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <section className="panel grouped-panel" aria-label="Audit events">
      <div className="audit-toolbar">
        <Status tone={data.chainValid ? "good" : "warning"}>
          <ShieldCheck aria-hidden="true" />
          {data.chainValid ? "Hash chain verified" : "Hash chain mismatch"}
        </Status>
        <Button variant="outline" onClick={exportAudit}>
          <ArrowDownToLine data-icon="inline-start" />
          Export JSON
        </Button>
      </div>
      <ol className="event-list">
        {data.events
          .slice(-visible)
          .toReversed()
          .map((event) => {
            const { payload } = event;
            const Icon = eventIcons[payload.kind];
            return (
              <li key={event.id} className="event-item">
                <span className="item-icon is-stone">
                  <Icon size={18} aria-hidden="true" />
                </span>
                <div>
                  <h2>{eventTitle(event, data.events)}</h2>
                  <p>
                    {event.actor} ·{" "}
                    <time dateTime={event.at}>
                      {dateLabel(event.at)}, {timeLabel(event.at)}
                    </time>
                  </p>
                  <Disclosure
                    className="event-details"
                    label={`Record #${event.id}`}
                  >
                    {payload.kind === "setup" && (
                      <p>
                        {payload.location} · Standby fryer also cooks{" "}
                        {payload.standbyFryer.foods}.
                        {payload.sharedGrill &&
                          ` Shared grill also cooks ${payload.sharedGrill.foods}.`}
                      </p>
                    )}
                    {"source" in payload && (
                      <>
                        <p>
                          {payload.source.file ? (
                            <a href={`/api/evidence/${event.id}`}>
                              Download {payload.source.name}
                            </a>
                          ) : (
                            payload.source.name
                          )}
                        </p>
                        <p>
                          Source SHA-256 <code>{payload.source.sha256}</code>
                        </p>
                      </>
                    )}
                    <p>
                      Event SHA-256 <code>{event.hash}</code>
                    </p>
                  </Disclosure>
                </div>
              </li>
            );
          })}
      </ol>
      {data.events.length > visible && (
        <div className="list-footer">
          <Button
            variant="outline"
            onClick={() => setVisible(visible + pageSize)}
          >
            Show older events
          </Button>
        </div>
      )}
    </section>
  );
}
