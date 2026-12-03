import { ChevronDown, CookingPot } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import type { StaffWorkspace } from "@/lib/menu";

export type SaveChange = (
  change: Record<string, unknown>,
  file?: File,
  expected?: number
) => Promise<StaffWorkspace>;

export function Wordmark({ linked = true }: { linked?: boolean }) {
  const mark = (
    <>
      <span className="brand-icon">
        <CookingPot aria-hidden="true" strokeWidth={1.7} size={20} />
      </span>
      <span>Sumuti</span>
    </>
  );
  return linked ? (
    <Link className="brand" href="/" aria-label="Sumuti service">
      {mark}
    </Link>
  ) : (
    <span className="brand" aria-label="Sumuti">
      {mark}
    </span>
  );
}

export function Status({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "good" | "warning";
}) {
  return (
    <Badge variant="outline" data-tone={tone}>
      {children}
    </Badge>
  );
}

export function Disclosure({
  children,
  className,
  label,
  icon: Icon,
}: {
  children: React.ReactNode;
  className?: string;
  label: string;
  icon?: LucideIcon;
}) {
  return (
    <div className={className}>
      <Collapsible>
        <CollapsibleTrigger
          render={
            <Button
              variant="ghost"
              className="w-full justify-start text-start"
            />
          }
        >
          {Icon && <Icon data-icon="inline-start" />}
          <span>{label}</span>
          <ChevronDown
            data-icon="inline-end"
            className="ms-auto transition-transform group-aria-expanded/button:rotate-180"
          />
        </CollapsibleTrigger>
        <CollapsibleContent>{children}</CollapsibleContent>
      </Collapsible>
    </div>
  );
}

export class RequestError extends Error {
  readonly status: number;
  constructor(message: string, status: number) {
    super(message);
    this.name = "RequestError";
    this.status = status;
  }
}

export async function getJson<T>(url: string, init?: RequestInit): Promise<T> {
  const timeout = init?.method === "POST" ? 120_000 : 10_000;
  const response = await fetch(url, {
    cache: "no-store",
    signal: AbortSignal.timeout(timeout),
    ...init,
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as {
      error?: string;
    } | null;
    throw new RequestError(
      body?.error ?? "Unable to connect. Try again.",
      response.status
    );
  }
  return (await response.json()) as T;
}
