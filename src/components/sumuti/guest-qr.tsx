"use client";

import {
  ArrowDownToLine,
  ArrowUpRight,
  Check,
  Copy,
  QrCode,
  TextSelect,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { toDataURL } from "qrcode";
import { useEffect, useRef, useState } from "react";

import { Button, buttonVariants } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { table } from "@/lib/menu";
import { cn } from "@/lib/utils";

const copyStates = {
  idle: { label: "Copy link", Icon: Copy, announcement: "" },
  copied: { label: "Copied", Icon: Check, announcement: "Guest link copied." },
  selected: {
    label: "Selected",
    Icon: TextSelect,
    announcement: "Link selected. Copy it from the field.",
  },
};

export default function GuestQr({ token }: { token: string }) {
  const path = `/guest/${token}`;
  const [generated, setGenerated] = useState<{ link: string; qr: string }>();
  const [qrError, setQrError] = useState(false);
  const [feedback, setFeedback] = useState<{ state: "copied" | "selected" }>();
  const linkInput = useRef<HTMLInputElement>(null);
  const copyState = feedback?.state ?? "idle";
  const { Icon: CopyIcon, announcement } = copyStates[copyState];

  useEffect(() => {
    let active = true;
    const link = new URL(path, window.location.origin).href;
    async function generate() {
      try {
        const qr = await toDataURL(link, {
          width: 360,
          margin: 4,
          errorCorrectionLevel: "M",
        });
        if (active) {
          setGenerated({ link, qr });
        }
      } catch {
        if (active) {
          setQrError(true);
        }
      }
    }
    void generate();
    return () => {
      active = false;
    };
  }, [path]);

  useEffect(() => {
    if (feedback) {
      const timer = window.setTimeout(() => setFeedback(undefined), 2000);
      return () => window.clearTimeout(timer);
    }
  }, [feedback]);

  async function copyLink() {
    if (!generated) {
      return;
    }
    try {
      await navigator.clipboard.writeText(generated.link);
      setFeedback({ state: "copied" });
    } catch {
      linkInput.current?.focus();
      linkInput.current?.select();
      setFeedback({ state: "selected" });
    }
  }

  return (
    <section className="panel table-card" aria-labelledby="qr-title">
      {generated ? (
        <Image
          src={generated.qr}
          width={240}
          height={240}
          unoptimized
          alt={`Guest menu QR code · ${table}`}
          className="table-qr"
        />
      ) : (
        <div className="qr-placeholder">
          <QrCode aria-hidden="true" size={24} />
        </div>
      )}
      <div className="table-information">
        <h2 id="qr-title">{table}</h2>
        <Link
          className={buttonVariants()}
          href={path}
          target="_blank"
          rel="noreferrer"
        >
          Open guest menu
          <ArrowUpRight data-icon="inline-end" />
        </Link>
        {generated && (
          <>
            <Field>
              <FieldLabel htmlFor="guest-link" className="sr-only">
                Guest link
              </FieldLabel>
              <Input
                ref={linkInput}
                id="guest-link"
                readOnly
                value={generated.link}
              />
            </Field>
            <div className="row-actions">
              <Button
                variant={copyState === "copied" ? "secondary" : "outline"}
                onClick={() => void copyLink()}
              >
                <CopyIcon aria-hidden="true" data-icon="inline-start" />
                <span className="grid text-start whitespace-nowrap">
                  {Object.entries(copyStates).map(([state, { label }]) => (
                    <span
                      key={state}
                      aria-hidden={state !== copyState}
                      className={cn(
                        "col-start-1 row-start-1",
                        state !== copyState && "invisible"
                      )}
                    >
                      {label}
                    </span>
                  ))}
                </span>
              </Button>
              <a
                className={buttonVariants({ variant: "outline" })}
                href={generated.qr}
                download="sumuti-table-04.png"
              >
                <ArrowDownToLine data-icon="inline-start" />
                Download QR
              </a>
            </div>
            {["localhost", "127.0.0.1", "[::1]"].includes(
              new URL(generated.link).hostname
            ) && (
              <p className="fine-print">
                For another device, open the workspace on its local network
                address.
              </p>
            )}
          </>
        )}
        {qrError && (
          <p role="alert" className="fine-print">
            Unable to make a QR image. Open the guest menu instead.
          </p>
        )}
        <output className="sr-only">{announcement}</output>
      </div>
    </section>
  );
}
