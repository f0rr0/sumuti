"use client";

import {
  BadgeCheck,
  Camera,
  CircleAlert,
  FileText,
  RotateCw,
} from "lucide-react";
import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import type { FormEvent } from "react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import {
  documentAccept,
  documentType,
  maxPdfMb,
  maxPhotoMb,
  photoAccept,
  scanWindow,
  sizeLimit,
} from "@/lib/document-file";
import {
  allergenNames,
  halalFlags,
  issuerLinks,
  readEvidence,
  suggestAllergens,
} from "@/lib/evidence";
import type { Allergen } from "@/lib/evidence";
import {
  batches,
  certificateStatus,
  dateLabel,
  orderAllergens,
} from "@/lib/menu";
import type { StaffWorkspace, BatchId } from "@/lib/menu";
import type { SupplierScan } from "@/lib/read-file";

import { Disclosure, RequestError, Status } from "./shared";
import type { SaveChange } from "./shared";

type Kind = "ingredient" | "certificate";
type Issuer = keyof typeof issuerLinks;
type Scan = SupplierScan & {
  file: File;
  raw: string;
  setup: ReturnType<typeof readEvidence>;
  turn: number;
  url: string;
  revision: number | undefined;
  sample: boolean;
};
const samples = {
  ingredient: { name: "cedar-vale-spec.png", type: "image/png" },
  certificate: { name: "cedar-vale-certificate.pdf", type: "application/pdf" },
};
const documentTypes = {
  ingredient: "Label, invoice or spec",
  certificate: "Halal certificate",
};
const batchOptions = Object.entries(batches).map(([value, item]) => ({
  value,
  label: `${item.name} · ${item.lot}`,
}));
const issuerOptions = { HMC: "HMC", HFA: "HFA" };
const issuerError = "Choose the certificate issuer.";
const dateError = "Choose a valid-until date on or after the start date.";
const reviewError = "Check the original before saving.";

export default function EvidencePanel({
  data,
  save,
}: {
  data: StaffWorkspace;
  save: SaveChange;
}) {
  const input = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const reviewHeading = useRef<HTMLHeadingElement>(null);
  const [kind, setKind] = useState<Kind>("ingredient");
  const [batch, setBatch] = useState<BatchId>("chicken-b");
  const [scan, setScan] = useState<Scan>();
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [visible, setVisible] = useState(12);
  const batchLocked = busy || Boolean(scan?.sample);

  async function read(
    file: File,
    { firstPage = 1, turn = 0, sample = false } = {}
  ) {
    setError("");
    setStatus("Opening document…");
    setScan(undefined);
    setBusy(true);
    try {
      const header = new Uint8Array(await file.slice(0, 128).arrayBuffer());
      const type = documentType(header);
      if (!type) {
        setError("Choose a PDF, JPEG, PNG, WebP or HEIC file.");
        setStatus("");
        return;
      }
      if (file.size > sizeLimit(type)) {
        setError(
          type === "application/pdf"
            ? `Choose a PDF up to ${maxPdfMb} MB.`
            : `Choose a photo up to ${maxPhotoMb} MB.`
        );
        setStatus("");
        return;
      }
      const original =
        type === file.type ? file : new File([file], file.name, { type });
      const { readSupplierFile } = await import("@/lib/read-file");
      const result = await readSupplierFile(
        original,
        setStatus,
        firstPage,
        turn
      );
      const raw = result.text.slice(0, 16_000);
      setScan({
        ...result,
        file: original,
        raw,
        setup: readEvidence(result.text),
        turn,
        url: URL.createObjectURL(result.photo ?? original),
        revision: data.events.at(-1)?.id,
        sample,
      });
      setStatus(
        result.text
          ? "Scan ready to review."
          : "No text was read. Try a clearer photo or enter the details from the original."
      );
      requestAnimationFrame(() => reviewHeading.current?.focus());
    } catch (cause) {
      const message =
        cause instanceof Error && cause.name === "PasswordException"
          ? "Unlock the PDF and choose it again."
          : "Choose a clearer photo or export the document as a new PDF, then try again.";
      setError(`Unable to read the document. ${message}`);
      setStatus("");
    } finally {
      setBusy(false);
    }
  }

  function pickPhoto(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (file) {
      void read(file);
    }
  }

  async function loadSample() {
    setBusy(true);
    setError("");
    setStatus("Opening sample document…");
    setScan(undefined);
    setBatch("chicken-b");
    const sample = samples[kind];
    try {
      const response = await fetch(`/samples/${sample.name}`);
      if (!response.ok) {
        throw new Error("Sample unavailable");
      }
      const file = new File([await response.blob()], sample.name, {
        type: sample.type,
      });
      await read(file, { sample: true });
    } catch {
      setError("The sample could not be opened. Try again or choose a file.");
      setStatus("");
      setBusy(false);
    }
  }

  const evidence = data.events
    .filter((event) => "source" in event.payload)
    .toReversed();
  return (
    <>
      <section className="panel" aria-label="Scan a supplier document">
        <FieldGroup data-layout="upload">
          <Field data-disabled={busy}>
            <FieldLabel htmlFor="document-kind">Document type</FieldLabel>
            <Select<Kind>
              items={documentTypes}
              value={kind}
              disabled={busy}
              onValueChange={(value) => {
                if (value === null) {
                  return;
                }
                setKind(value);
                setScan(undefined);
                setStatus("");
                setError("");
              }}
            >
              <SelectTrigger id="document-kind">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {Object.entries(documentTypes).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
          <Field data-disabled={batchLocked}>
            <FieldLabel htmlFor="batch-select">Supplier batch</FieldLabel>
            <Select<BatchId>
              items={batchOptions}
              value={batch}
              disabled={batchLocked}
              onValueChange={(value) => {
                if (value !== null) {
                  setBatch(value);
                }
              }}
            >
              <SelectTrigger id="batch-select">
                <SelectValue>
                  <span className="inline-flex flex-wrap items-baseline gap-x-2">
                    <span>{batches[batch].name}</span>{" "}
                    <span className="text-muted-foreground text-xs whitespace-nowrap">
                      {batches[batch].lot}
                    </span>
                  </span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {batchOptions.map(({ value, label }) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </FieldGroup>
        <div className="upload-zone">
          <div className="row-actions">
            <Input
              ref={input}
              type="file"
              id="supplier-file"
              hidden
              accept={documentAccept}
              disabled={busy}
              onChange={pickPhoto}
            />
            <Input
              ref={camera}
              type="file"
              id="supplier-camera"
              hidden
              accept={photoAccept}
              capture="environment"
              disabled={busy}
              onChange={pickPhoto}
            />
            <Button onClick={() => camera.current?.click()} disabled={busy}>
              <Camera data-icon="inline-start" />
              Take photo
            </Button>
            <Button
              variant="outline"
              onClick={() => input.current?.click()}
              disabled={busy}
            >
              Choose file
            </Button>
            <Button
              variant="ghost"
              onClick={() => void loadSample()}
              disabled={busy}
            >
              Scan a sample
            </Button>
          </div>
          {!scan && (
            <p className="fine-print">
              {maxPdfMb === maxPhotoMb
                ? `PDFs and photos up to ${maxPdfMb} MB`
                : `PDFs up to ${maxPdfMb} MB · Photos up to ${maxPhotoMb} MB`}
            </p>
          )}
        </div>
        <output className={status ? "scan-status" : "sr-only"}>
          {busy && <Spinner aria-hidden="true" />}
          {status}
        </output>
        {error && <FieldError className="mt-2">{error}</FieldError>}
        {scan && (
          <>
            <div className="scan-filename">
              <FileText aria-hidden="true" size={17} />
              {scan.sample
                ? `${batches["chicken-b"].supplier} · ${batches["chicken-b"].code} · ${batches["chicken-b"].lot}`
                : scan.file.name}
            </div>
            <ScanSource
              scan={scan}
              busy={busy}
              onRescan={(firstPage, turn) =>
                void read(scan.file, { firstPage, turn, sample: scan.sample })
              }
            />
            <ReviewForm
              key={`${kind}-${scan.file.name}`}
              scan={scan}
              kind={kind}
              batch={batch}
              heading={reviewHeading}
              onSave={async (change, retryWithLatest) => {
                setBusy(true);
                try {
                  await save(
                    change,
                    scan.file,
                    retryWithLatest ? undefined : scan.revision
                  );
                } finally {
                  setBusy(false);
                }
                setScan(undefined);
                setError("");
                setStatus(
                  kind === "ingredient"
                    ? "Ingredient review published."
                    : "Certificate saved."
                );
                document
                  .querySelector<HTMLHeadingElement>("#files-title")
                  ?.focus();
              }}
            />
          </>
        )}
      </section>

      <section className="panel" aria-labelledby="files-title">
        <div className="panel-heading">
          <h2 id="files-title" tabIndex={-1}>
            Reviewed documents
          </h2>
        </div>
        {evidence.slice(0, visible).map(({ id, at, payload }) => {
          if (!("source" in payload)) {
            return null;
          }
          const item = batches[payload.batch];
          const cert =
            payload.kind === "certificate"
              ? certificateStatus(payload.check)
              : null;
          return (
            <div className="evidence-row" key={id}>
              <span className="item-icon is-stone">
                {cert ? (
                  <BadgeCheck aria-hidden="true" size={20} />
                ) : (
                  <FileText aria-hidden="true" size={20} />
                )}
              </span>
              <div>
                <div className="document-heading">
                  <h3>
                    {payload.kind === "certificate"
                      ? `${payload.check.issuer} · ${item.name}`
                      : item.name}
                  </h3>
                  {cert && (
                    <Status tone={cert === "Current" ? "good" : "warning"}>
                      {cert}
                    </Status>
                  )}
                </div>
                <p>
                  {item.supplier} · {item.lot} · {dateLabel(at)}
                </p>
                <Disclosure
                  className="event-details"
                  label="Source and findings"
                >
                  {payload.kind === "ingredient" ? (
                    <>
                      <p>Ingredients: {payload.check.ingredients}</p>
                      <p>
                        Contains:{" "}
                        {payload.check.contains.join(", ") || "None declared"}
                      </p>
                      <p>
                        May contain:{" "}
                        {payload.check.mayContain.join(", ") || "None declared"}
                      </p>
                      {payload.check.flags.length > 0 && (
                        <p>Halal review: {payload.check.flags.join(", ")}</p>
                      )}
                    </>
                  ) : (
                    <>
                      <p>
                        {payload.check.reference} · {payload.check.scope}
                      </p>
                      <p>
                        Valid from {dateLabel(payload.check.validFrom)} to{" "}
                        {dateLabel(payload.check.expires)}
                      </p>
                    </>
                  )}
                  {payload.source.file && (
                    <p>
                      <a href={`/api/evidence/${id}`}>
                        Download {payload.source.name}
                      </a>
                    </p>
                  )}
                  {payload.source.text && (
                    <pre className="source-text">{payload.source.text}</pre>
                  )}
                </Disclosure>
              </div>
            </div>
          );
        })}
        {evidence.length > visible && (
          <div className="list-footer">
            <Button variant="outline" onClick={() => setVisible(visible + 12)}>
              Show older documents
            </Button>
          </div>
        )}
      </section>
    </>
  );
}

function ScanSource({
  scan,
  busy,
  onRescan,
}: {
  scan: Scan;
  busy: boolean;
  onRescan: (page: number, turn: number) => void;
}) {
  const { url, pages } = scan;
  const sourceLabel = scan.photo ? "Open source photo" : "Open original PDF";
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return (
    <div className="scan-source">
      {url && (
        <a
          className={buttonVariants({ variant: "outline" })}
          href={url}
          target="_blank"
          rel="noreferrer"
        >
          {sourceLabel}
        </a>
      )}
      {scan.photo && (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => onRescan(1, (scan.turn + 1) % 4)}
        >
          <RotateCw data-icon="inline-start" /> Rotate and rescan
        </Button>
      )}
      {pages && (
        <p className="fine-print">
          Read pages {pages.first}–{pages.last} of {pages.total}.
        </p>
      )}
      {pages && pages.total > pages.last && (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => onRescan(pages.last + 1, 0)}
        >
          Scan next pages
        </Button>
      )}
      {pages && pages.first > 1 && (
        <Button
          variant="outline"
          disabled={busy}
          onClick={() => onRescan(Math.max(1, pages.first - scanWindow), 0)}
        >
          Scan previous pages
        </Button>
      )}
      {(scan.photo || (pages && pages.total > scanWindow)) && (
        <p className="fine-print scan-tip">
          Rescanning starts a new review for this file.
        </p>
      )}
      {scan.photo && url && (
        <Disclosure
          className="event-details photo-disclosure"
          label="Preview source photo"
        >
          <Image
            className="source-photo"
            src={url}
            alt="Photo of the supplier document"
            unoptimized
            width={640}
            height={480}
          />
        </Disclosure>
      )}
    </div>
  );
}

function AllergenSelection({
  values,
  set,
  legend,
}: {
  values: Allergen[];
  set: (values: Allergen[]) => void;
  legend: string;
}) {
  const groupId = useId();
  return (
    <FieldSet>
      <FieldLegend>{legend}</FieldLegend>
      <FieldGroup
        data-slot="checkbox-group"
        className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,7.5rem),1fr))] sm:grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))]"
      >
        {allergenNames.map((name, index) => {
          const id = `${groupId}-${index}`;
          return (
            <FieldLabel key={name} htmlFor={id}>
              <Field orientation="horizontal" className="min-h-11">
                <Checkbox
                  id={id}
                  checked={values.includes(name)}
                  onCheckedChange={(checked) =>
                    set(
                      checked
                        ? [...values, name]
                        : values.filter((value) => value !== name)
                    )
                  }
                />
                <FieldContent>{name}</FieldContent>
              </Field>
            </FieldLabel>
          );
        })}
      </FieldGroup>
    </FieldSet>
  );
}

function IngredientScanAlert({ setup }: { setup: Scan["setup"] }) {
  if (!setup.ambiguousIngredients && setup.ingredients) {
    return null;
  }
  return (
    <Alert>
      <CircleAlert />
      <AlertTitle>
        {setup.ambiguousIngredients
          ? "More than one ingredient statement found"
          : "No ingredient statement found"}
      </AlertTitle>
      <AlertDescription>
        {setup.ambiguousIngredients
          ? "Enter the one that matches this batch and check its allergens below."
          : "Use the batch’s label or product specification to enter and confirm the ingredients."}
      </AlertDescription>
    </Alert>
  );
}

function IssuerCheckHelp({
  sample,
  issuer,
}: {
  sample: boolean;
  issuer: Issuer | null;
}) {
  return (
    <FieldDescription id="issuer-description">
      {sample
        ? "Training example. Review the product, site and dates before marking the check complete."
        : "Leave unchecked if you only have the supplier’s copy."}{" "}
      {!sample && issuer && (
        <a href={issuerLinks[issuer]} target="_blank" rel="noreferrer">
          Open the {issuer} website
        </a>
      )}
    </FieldDescription>
  );
}

function ReviewForm({
  scan,
  kind,
  batch,
  heading,
  onSave,
}: {
  scan: Scan;
  kind: Kind;
  batch: BatchId;
  heading: React.RefObject<HTMLHeadingElement | null>;
  onSave: (
    change: Record<string, unknown>,
    retryWithLatest: boolean
  ) => Promise<void>;
}) {
  const [ingredients, setIngredients] = useState(scan.setup.ingredients);
  const [contains, setContains] = useState(scan.setup.contains);
  const [mayContain, setMayContain] = useState(scan.setup.mayContain);
  const [issuer, setIssuer] = useState<Issuer | null>(
    scan.setup.issuer || null
  );
  const [confirmation, setConfirmation] = useState({
    batch,
    issuer: false,
    original: false,
  });
  const confirmationRef = useRef<HTMLButtonElement>(null);
  const issuerRef = useRef<HTMLButtonElement>(null);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [retryWithLatest, setRetryWithLatest] = useState(false);
  const flags = halalFlags(ingredients);
  const unchecked = suggestAllergens(ingredients).filter(
    (item) => !contains.includes(item)
  );
  const saveLabel =
    kind === "ingredient" ? "Publish ingredient review" : "Save certificate";

  if (confirmation.batch !== batch) {
    setConfirmation({ batch, issuer: false, original: false });
    setError("");
  }

  function resetConfirmation() {
    setConfirmation({ batch, issuer: false, original: false });
    setError("");
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    if (kind === "certificate" && !issuer) {
      setError(issuerError);
      issuerRef.current?.focus();
      return;
    }
    const check =
      kind === "ingredient"
        ? {
            ingredients,
            contains: orderAllergens(contains),
            mayContain: orderAllergens(mayContain),
          }
        : {
            issuer,
            reference: form.get("reference"),
            validFrom: form.get("validFrom"),
            expires: form.get("expires"),
            scope: form.get("scope"),
            issuerChecked: confirmation.issuer,
          };
    if (
      "validFrom" in check &&
      String(check.validFrom) > String(check.expires)
    ) {
      setError(dateError);
      document.querySelector<HTMLInputElement>("#expires")?.focus();
      return;
    }
    if (!confirmation.original) {
      setError(reviewError);
      confirmationRef.current?.focus();
      return;
    }
    setSaving(true);
    try {
      await onSave(
        {
          kind,
          batch,
          raw: scan.raw,
          reviewed: confirmation.original,
          check,
        },
        retryWithLatest
      );
    } catch (cause) {
      if (cause instanceof RequestError && cause.status === 409) {
        setRetryWithLatest(true);
        resetConfirmation();
        confirmationRef.current?.focus();
        setError(
          "Evidence changed. Review the latest details, then confirm again."
        );
      } else {
        setError(
          cause instanceof Error
            ? cause.message
            : "Couldn’t save the review. Try again."
        );
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="review-form" onSubmit={(event) => void submit(event)}>
      <Separator />
      <div>
        <h3 tabIndex={-1} ref={heading}>
          Review the scan
        </h3>
      </div>
      {scan.raw && (
        <Disclosure className="event-details" label="Extracted text">
          <pre className="source-text">{scan.raw.replaceAll("\f", "\n")}</pre>
        </Disclosure>
      )}
      {kind === "ingredient" ? (
        <FieldGroup>
          <IngredientScanAlert setup={scan.setup} />
          <Field>
            <FieldLabel htmlFor="ingredients">Ingredient statement</FieldLabel>
            <Textarea
              id="ingredients"
              name="ingredients"
              value={ingredients}
              onChange={(event) => {
                setIngredients(event.target.value);
                resetConfirmation();
              }}
              required
              maxLength={5000}
            />
          </Field>
          <AllergenSelection
            legend="Contains"
            values={contains}
            set={(values) => {
              setContains(values);
              resetConfirmation();
            }}
          />
          {unchecked.length > 0 && (
            <FieldDescription>
              The ingredient statement mentions {unchecked.join(", ")}. Check
              the Contains list before publishing.
            </FieldDescription>
          )}
          <AllergenSelection
            legend="May contain according to the supplier"
            values={mayContain}
            set={(values) => {
              setMayContain(values);
              resetConfirmation();
            }}
          />
          {flags.length > 0 && (
            <Alert>
              <CircleAlert />
              <AlertTitle>Halal ingredient review</AlertTitle>
              <AlertDescription>
                Check with the supplier: {flags.join(", ")}.
              </AlertDescription>
            </Alert>
          )}
        </FieldGroup>
      ) : (
        <FieldGroup>
          {scan.setup.unsupportedIssuer && (
            <Alert>
              <CircleAlert />
              <AlertTitle>Different issuing body found</AlertTitle>
              <AlertDescription>
                Choose an HMC or HFA certificate for this batch.
              </AlertDescription>
            </Alert>
          )}
          <FieldGroup data-layout="pair">
            <Field data-invalid={error === issuerError}>
              <FieldLabel htmlFor="issuer">Certificate issuer</FieldLabel>
              <Select<Issuer>
                items={issuerOptions}
                value={issuer}
                onValueChange={(value) => {
                  setIssuer(value);
                  resetConfirmation();
                }}
              >
                <SelectTrigger
                  id="issuer"
                  ref={issuerRef}
                  aria-required="true"
                  aria-invalid={error === issuerError}
                  aria-describedby={
                    error === issuerError ? "review-error" : undefined
                  }
                >
                  <SelectValue placeholder="Choose issuer" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {Object.entries(issuerOptions).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel htmlFor="reference">Certificate reference</FieldLabel>
              <Input
                id="reference"
                name="reference"
                onChange={resetConfirmation}
                defaultValue={scan.setup.reference}
                required
                maxLength={100}
              />
            </Field>
          </FieldGroup>
          <FieldGroup data-layout="pair">
            <Field>
              <FieldLabel htmlFor="validFrom">Valid from</FieldLabel>
              <Input
                id="validFrom"
                name="validFrom"
                onChange={resetConfirmation}
                type="date"
                defaultValue={scan.setup.validFrom}
                required
              />
            </Field>
            <Field data-invalid={error === dateError}>
              <FieldLabel htmlFor="expires">Valid until</FieldLabel>
              <Input
                id="expires"
                name="expires"
                onChange={resetConfirmation}
                type="date"
                defaultValue={scan.setup.expires}
                required
                aria-invalid={error === dateError}
                aria-describedby={
                  error === dateError ? "review-error" : undefined
                }
              />
            </Field>
          </FieldGroup>
          <Field>
            <FieldLabel htmlFor="scope">Products and site covered</FieldLabel>
            <Textarea
              id="scope"
              name="scope"
              onChange={resetConfirmation}
              defaultValue={scan.setup.scope}
              required
              maxLength={500}
            />
            <FieldDescription>
              Check the exact product and site against the certificate,
              including any annex.
            </FieldDescription>
          </Field>
          <Field orientation="horizontal">
            <Checkbox
              id="issuer-checked"
              aria-describedby="issuer-description"
              checked={confirmation.issuer}
              onCheckedChange={(checked) => {
                setConfirmation({
                  batch,
                  issuer: checked === true,
                  original: false,
                });
                setError("");
              }}
            />
            <FieldContent>
              <FieldLabel htmlFor="issuer-checked">
                {scan.sample
                  ? "Mark the sample issuer check complete"
                  : "I checked this certificate and its scope with the issuer."}
              </FieldLabel>
              <IssuerCheckHelp sample={scan.sample} issuer={issuer} />
            </FieldContent>
          </Field>
        </FieldGroup>
      )}
      <Field orientation="horizontal" data-invalid={error === reviewError}>
        <Checkbox
          id="original-checked"
          ref={confirmationRef}
          aria-required="true"
          aria-invalid={error === reviewError}
          aria-describedby={error === reviewError ? "review-error" : undefined}
          checked={confirmation.original}
          onCheckedChange={(checked) => {
            setConfirmation({ ...confirmation, original: checked === true });
            setError("");
          }}
        />
        <FieldLabel htmlFor="original-checked">
          I checked the original and matched it to {batches[batch].name}, batch{" "}
          {batches[batch].lot}.
        </FieldLabel>
      </Field>
      {error && <FieldError id="review-error">{error}</FieldError>}
      <div>
        <Button
          type="submit"
          disabled={
            saving || (kind === "certificate" && scan.setup.unsupportedIssuer)
          }
        >
          {saving && <Spinner aria-hidden="true" data-icon="inline-start" />}
          {saving ? "Saving…" : saveLabel}
        </Button>
      </div>
    </form>
  );
}
