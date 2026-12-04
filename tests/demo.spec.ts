import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import type { StaffWorkspace } from "../src/lib/menu";

test("copy confirmation stays in the button without moving the QR layout", async ({
  context,
  page,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.setViewportSize({ width: 320, height: 760 });
  await page.clock.install();
  await page.goto("/?view=guest");

  const field = page.getByLabel("Guest link");
  const copy = page.getByRole("button", { name: "Copy link", exact: true });
  const download = page.getByRole("link", { name: "Download QR" });
  const copyBounds = await copy.boundingBox();
  const downloadBounds = await download.boundingBox();
  const guestUrl = await field.inputValue();

  await copy.press("Enter");
  const copied = page.getByRole("button", { name: "Copied", exact: true });
  await expect(copied).toBeFocused();
  await expect(copied.locator("svg.lucide-check")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    guestUrl
  );
  expect(await copied.boundingBox()).toEqual(copyBounds);
  expect(await download.boundingBox()).toEqual(downloadBounds);

  await page.clock.runFor(2200);
  await expect(copy).toBeVisible();
  expect(await copy.boundingBox()).toEqual(copyBounds);

  await page.evaluate(() => {
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  await copy.click();
  await expect(field).toBeFocused();
  const selected = page.getByRole("button", { name: "Selected", exact: true });
  await expect(selected).toBeVisible();
  expect(
    await field.evaluate((input: HTMLInputElement) => input.selectionStart)
  ).toBe(0);
  expect(
    await field.evaluate((input: HTMLInputElement) => input.selectionEnd)
  ).toBe(guestUrl.length);
  expect(await selected.boundingBox()).toEqual(copyBounds);
  expect(await download.boundingBox()).toEqual(downloadBounds);
});

test("staff changes reach a separate guest phone and remain in the audit", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Service" })).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Shift controls" })
  ).toBeVisible();
  const walkthrough = page.getByRole("button", { name: "Demo walkthrough" });
  await walkthrough.click();
  await expect(
    page.getByRole("link", { name: "Open the guest menu", exact: true })
  ).toHaveAttribute("href", /\/guest\//u);
  await walkthrough.click();
  await page.getByRole("link", { name: "Guest QR" }).click();
  const link = page.getByLabel("Guest link");
  await expect(link).toHaveValue(/\/guest\//u);
  await expect(page.getByRole("img", { name: /QR code/u })).toBeVisible();
  const guestUrl = await link.inputValue();
  const workspaceResponse = await page.request.get("/api/workspace");
  const workspace = (await workspaceResponse.json()) as StaffWorkspace;
  const initialEvents = workspace.events.length;

  const guestContext = await browser.newContext({
    viewport: { width: 320, height: 760 },
    isMobile: true,
    hasTouch: true,
  });
  try {
    const guest = await guestContext.newPage();
    await guest.goto(guestUrl);
    await expect(
      guest.getByRole("heading", { name: "Buttermilk chicken" })
    ).toBeVisible();
    const dish = (name: string) =>
      guest
        .getByRole("article")
        .filter({ has: guest.getByRole("heading", { name, exact: true }) });
    const chicken = dish("Buttermilk chicken");
    const beef = dish("Beef burger");
    const camembert = dish("Baked Camembert");
    const tiramisu = dish("Coffee tiramisu");
    await expect(chicken.getByText("HMC · Current")).toBeVisible();
    await expect(beef.getByText("HMC · Current")).toBeVisible();
    await expect(
      dish("Pork schnitzel").getByText("Contains pork.")
    ).toBeVisible();
    await expect(
      camembert.getByText("Contains pork gelatine in the onion glaze.")
    ).toBeVisible();
    await expect(camembert.getByText("Milk", { exact: true })).toBeVisible();
    await expect(
      tiramisu.getByText("Contains alcohol (dark rum).")
    ).toBeVisible();
    await expect(
      tiramisu.getByText("Cereals containing gluten, Eggs, Milk", {
        exact: true,
      })
    ).toBeVisible();

    await page.getByRole("link", { name: "Service", exact: true }).click();
    const fryerButton = page.getByRole("button", {
      name: "Use standby fryer",
      exact: true,
    });
    await fryerButton.press("Enter");
    const fryerPrompt = page.getByRole("dialog");
    await expect(fryerPrompt).toBeVisible();
    await expect(
      fryerPrompt.getByRole("button", { name: "Cancel" })
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(fryerPrompt).toBeHidden();
    await expect(fryerButton).toBeFocused();
    await fryerButton.click();
    await fryerPrompt
      .getByRole("button", { name: "Use standby fryer" })
      .click();
    await expect(fryerPrompt).toBeHidden();
    await expect(
      guest.getByRole("heading", { name: "Shared fryer in use" })
    ).toBeVisible();
    await expect(
      chicken.getByText("Cooked in oil also used for pork schnitzel.")
    ).toBeVisible();
    await expect(chicken.getByText("HMC · Current")).toBeVisible();
    await expect(beef.getByText("Kitchen preparation")).toHaveCount(0);

    await page
      .getByRole("button", { name: "Use shared grill", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Use shared grill", exact: true })
      .click();
    await expect(
      guest.getByRole("heading", { name: "Shared grill in use" })
    ).toBeVisible();
    await expect(
      beef.getByText(
        "Cooked on the grill also used for pork and mustard sausages."
      )
    ).toBeVisible();
    await expect(beef.getByText("Mustard", { exact: true })).toBeVisible();
    await expect(beef.getByText("HMC · Current")).toBeVisible();
    await expect(camembert.getByText("Kitchen preparation")).toHaveCount(0);

    await page
      .getByRole("button", { name: "Use replacement batch", exact: true })
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Use replacement batch" })
      .click();
    await expect(
      chicken.getByText(/replacement batch is still being checked/iu)
    ).toBeVisible();
    await expect(
      chicken.getByText("Cooked in oil also used for pork schnitzel.")
    ).toBeVisible();
    await expect(chicken.getByText("Allergen cross-contact")).toBeVisible();
    await expect(
      page.getByRole("link", { name: "Review the replacement spec" })
    ).toBeVisible();

    await page.getByRole("link", { name: "Evidence", exact: true }).click();
    await page.getByRole("button", { name: "Scan a sample" }).click();
    await expect(page.getByLabel("Ingredient statement")).toHaveValue(
      /E471/iu,
      { timeout: 35_000 }
    );
    await expect(
      page.getByRole("combobox", { name: "Supplier batch" })
    ).toBeDisabled();
    const declared = page.getByRole("group", { name: "Contains", exact: true });
    await expect(
      declared.getByRole("checkbox", { name: "Milk" })
    ).toBeChecked();
    await declared.getByText("Milk", { exact: true }).click();
    await expect(
      declared.getByRole("checkbox", { name: "Milk" })
    ).not.toBeChecked();
    await declared.getByText("Milk", { exact: true }).click();
    await expect(
      declared.getByRole("checkbox", { name: "Milk" })
    ).toBeChecked();
    await expect(
      declared.getByRole("checkbox", { name: "Soya" })
    ).toBeChecked();
    const precautions = page.getByRole("group", {
      name: "May contain according to the supplier",
    });
    await expect(
      precautions.getByRole("checkbox", { name: "Sesame" })
    ).toBeChecked();
    await expect(
      precautions.getByRole("checkbox", { name: "Soya" })
    ).not.toBeChecked();
    await page
      .getByRole("checkbox", { name: /checked the original and matched/u })
      .check();
    await page
      .getByRole("button", { name: "Publish ingredient review" })
      .click();
    await expect(
      chicken.getByText(/replacement batch is still being checked/iu)
    ).toBeHidden();
    await expect(chicken.getByText(/Mustard, Soya/u)).toBeVisible();
    await expect(chicken.getByText("Sesame", { exact: true })).toBeVisible();

    await page.getByRole("combobox", { name: "Document type" }).click();
    await page.getByRole("option", { name: "Halal certificate" }).click();
    await page.getByRole("button", { name: "Scan a sample" }).click();
    await expect(page.getByLabel("Certificate reference")).toHaveValue(
      "DEMO-HFA-482"
    );
    await expect(page.getByLabel("Valid until")).toHaveValue("2027-10-31");
    await expect(page.getByLabel("Products and site covered")).toHaveValue(
      /CV-BC12.*Wolverhampton/iu
    );
    const issuerCheck = page.getByRole("checkbox", {
      name: "Mark the sample issuer check complete",
    });
    const originalCheck = page.getByRole("checkbox", {
      name: /checked the original and matched/u,
    });
    const issuer = page.getByRole("combobox", { name: "Certificate issuer" });
    await expect(issuer).toHaveText("HFA");
    await issuerCheck.check();
    await originalCheck.check();
    await issuer.click();
    await page.getByRole("option", { name: "HMC" }).click();
    await expect(issuerCheck).not.toBeChecked();
    await expect(originalCheck).not.toBeChecked();
    await issuer.click();
    await page.getByRole("option", { name: "HFA" }).click();
    await issuerCheck.check();
    await originalCheck.check();
    await page.getByLabel("Certificate reference").fill("CHANGED");
    await expect(issuerCheck).not.toBeChecked();
    await expect(originalCheck).not.toBeChecked();
    await page.getByLabel("Certificate reference").fill("DEMO-HFA-482");
    await issuerCheck.check();
    await originalCheck.check();
    await page.getByRole("button", { name: "Save certificate" }).click();
    const supplierEvidence = chicken.getByRole("button", {
      name: "Supplier evidence",
    });
    await supplierEvidence.click();
    await expect(supplierEvidence).toHaveAttribute("aria-expanded", "true");
    const ukToday = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Europe/London",
    }).format(new Date());
    let expectedCertificate = ukToday > "2027-10-31" ? "Expired" : "Current";
    if (ukToday < "2026-11-01") {
      expectedCertificate = "Not yet valid";
    }
    await expect(
      chicken.getByText(`HFA · ${expectedCertificate}`)
    ).toBeVisible();
    await expect(chicken.getByText("HFA · DEMO-HFA-482")).toBeVisible();

    await page.getByRole("link", { name: "Audit trail", exact: true }).click();
    await expect(page.getByText("Hash chain verified")).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: /certificate recorded · replacement chicken/iu,
      })
    ).toBeVisible();
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export JSON" }).click();
    const download = await downloadPromise;
    const downloadedPath = await download.path();
    const audit = JSON.parse(await readFile(downloadedPath, "utf-8")) as {
      workspace: string;
      chainValid: boolean;
      events: {
        id: number;
        at: string;
        actor: string;
        payload: unknown;
        previousHash: string;
        hash: string;
      }[];
    };
    expect(audit.chainValid).toBe(true);
    expect(audit.events).toHaveLength(initialEvents + 5);
    expect(audit.events.map(({ payload }) => payload)).toContainEqual({
      kind: "grill",
      grill: "shared",
    });
    const last = audit.events.at(-1);
    expect(last).toBeDefined();
    if (!last) {
      throw new Error("Expected a certificate audit event.");
    }
    const calculated = createHash("sha256")
      .update(
        JSON.stringify([
          audit.workspace,
          last.id,
          last.at,
          last.actor,
          JSON.stringify(last.payload),
          last.previousHash,
        ])
      )
      .digest("hex");
    expect(last.hash).toBe(calculated);

    const evidenceResponse = await page.request.get(`/api/evidence/${last.id}`);
    const original = await readFile(
      "public/samples/cedar-vale-certificate.pdf"
    );
    expect(evidenceResponse.ok()).toBe(true);
    expect(await evidenceResponse.body()).toEqual(original);
    const anonymousEvidence = await guest.request.get(
      `/api/evidence/${last.id}`
    );
    expect(anonymousEvidence.status()).toBe(404);

    const guestAccess = await new AxeBuilder({ page: guest })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(guestAccess.violations).toEqual([]);
    expect(
      await guest.evaluate(() => document.documentElement.scrollWidth)
    ).toBe(320);
    await page.getByRole("link", { name: "Service", exact: true }).click();
    await page.getByRole("button", { name: "Restore dedicated fryer" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Restore dedicated fryer" })
      .click();
    await expect(
      guest.getByRole("heading", { name: "Shared fryer in use" })
    ).toBeHidden();
    await expect(
      guest.getByRole("heading", { name: "Shared grill in use" })
    ).toBeVisible();
    await page.getByRole("button", { name: "Restore dedicated grill" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Restore dedicated grill" })
      .click();
    await expect(beef.getByText("Kitchen preparation")).toBeHidden();
    await page.getByRole("button", { name: "Restore original batch" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Restore original batch" })
      .click();
    await expect(chicken.getByText("HMC · Current")).toBeVisible();
  } finally {
    await guestContext.close();
  }
});

test("the kitchen at 320 px supports keyboard entry and has no horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Shift controls" })
  ).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to content" })
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("main")).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320
  );
  const report = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(report.violations).toEqual([]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  const overflowingTabs = await page
    .getByRole("navigation", { name: "Workspace" })
    .getByRole("link")
    .evaluateAll((links) =>
      links
        .filter((link) => link.scrollWidth > link.clientWidth + 1)
        .map((link) => link.textContent)
    );
  expect(overflowingTabs).toEqual([]);

  await page.goto("/?view=evidence");
  const batch = page.getByRole("combobox", { name: "Supplier batch" });
  await batch.focus();
  await page.keyboard.press("Space");
  const options = page.getByRole("listbox");
  await expect(options).toBeVisible();
  await expect(
    options.getByRole("option", { name: /replacement chicken/iu })
  ).toBeFocused();
  await page.keyboard.press("Home");
  await expect(
    options.getByRole("option", { name: /original chicken/iu })
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(batch).toHaveText(/original chicken/iu);
  await expect(batch).toBeFocused();
  await page.keyboard.press("Space");
  await expect(options).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(options).toBeHidden();
  await expect(batch).toBeFocused();
});

test("the rear-camera input accepts a substitute photo and exposes its source before publishing", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await page.goto("/?view=evidence");
  const chooserPromise = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Take photo" }).click();
  const chooser = await chooserPromise;
  expect(await chooser.element().getAttribute("capture")).toBe("environment");
  await chooser.setFiles("public/samples/cedar-vale-spec.png");
  await expect(
    page.getByRole("link", { name: "Open source photo" })
  ).toHaveAttribute("href", /^blob:/u);
  await expect(page.getByLabel("Ingredient statement")).toHaveValue(/E471/iu);
  await expect(
    page.getByRole("button", { name: "Rotate and rescan" })
  ).toBeVisible();
  const photo = page.getByRole("button", { name: "Preview source photo" });
  await photo.click();
  await expect(
    page.getByRole("img", { name: "Photo of the supplier document" })
  ).toBeVisible();
  await photo.click();
  await page.getByRole("button", { name: "Publish ingredient review" }).click();
  await expect(
    page.getByText("Check the original before saving.")
  ).toBeVisible();
  await expect(page.getByText("Ingredient review published.")).toHaveCount(0);
  const width = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(width).toBe(320);

  const workspaceResponse = await page.request.get("/api/workspace");
  const current = (await workspaceResponse.json()) as StaffWorkspace;
  const change = await page.request.post("/api/workspace", {
    data: {
      expected: current.events.at(-1)?.id,
      change: { kind: "fryer", fryer: "shared" },
    },
  });
  expect(change.status()).toBe(200);
  const confirmReview = page.getByRole("checkbox", {
    name: /checked the original and matched/u,
  });
  await confirmReview.check();
  await page.getByRole("button", { name: "Publish ingredient review" }).click();
  await expect(
    page.getByText(
      "Evidence changed. Review the latest details, then confirm again."
    )
  ).toBeVisible();
  await expect(confirmReview).not.toBeChecked();
  await expect(page.getByLabel("Ingredient statement")).toHaveValue(/E471/iu);
  await confirmReview.check();
  await page.getByRole("button", { name: "Publish ingredient review" }).click();
  await expect(page.getByText("Ingredient review published.")).toBeVisible();

  await page.locator("#supplier-file").setInputFiles({
    name: "invalid.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("not an image"),
  });
  await expect(
    page.getByText("Choose a PDF, JPEG, PNG, WebP or HEIC file.", {
      exact: true,
    })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Publish ingredient review" })
  ).toHaveCount(0);
});
