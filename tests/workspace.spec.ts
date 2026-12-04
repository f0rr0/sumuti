import { readFile } from "node:fs/promises";

import { expect, test } from "@playwright/test";

import type { StaffWorkspace } from "../src/lib/menu";

test("share crawlers get the page title and image in the document head", async ({
  request,
}) => {
  const workspace = await request.get("/api/workspace");
  const { guestToken } = (await workspace.json()) as StaffWorkspace;
  const [home, guest, image] = await Promise.all([
    request.get("/", {
      headers: { "User-Agent": "Slackbot-LinkExpanding 1.0" },
    }),
    request.get(`/guest/${guestToken}`, {
      headers: { "User-Agent": "WhatsApp/2.24.7" },
    }),
    request.get("/sumuti-share.png"),
  ]);
  const homeHead = /<head>[\s\S]*?<\/head>/u.exec(await home.text())?.[0];
  const guestHead = /<head>[\s\S]*?<\/head>/u.exec(await guest.text())?.[0];
  expect(homeHead).toContain(
    'property="og:title" content="Sumuti | Live allergen and halal information"'
  );
  expect(guestHead).toContain(
    'property="og:title" content="Allergens and halal | Riverside Kitchen"'
  );
  expect(guestHead).toContain(
    `property="og:url" content="https://sumuti.netlify.app/guest/${guestToken}"`
  );
  for (const head of [homeHead, guestHead]) {
    expect(head).toContain(
      'property="og:image" content="https://sumuti.netlify.app/sumuti-share.png"'
    );
    expect(head).toContain('name="twitter:card" content="summary_large_image"');
  }
  expect(image.ok()).toBe(true);
  const bytes = await image.body();
  expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1200, 630]);
});

test("refreshes an open guest menu and clears stale content when disconnected", async ({
  page,
  browser,
  baseURL,
}) => {
  const staffReply = await page.request.get("/api/workspace");
  const staff = (await staffReply.json()) as StaffWorkspace;
  const context = await browser.newContext({
    viewport: { width: 375, height: 812 },
    isMobile: true,
  });
  try {
    const guest = await context.newPage();
    await guest.goto(new URL(`/guest/${staff.guestToken}`, baseURL).href);
    await expect(guest.getByText("Live menu", { exact: true })).toBeVisible();
    await context.setOffline(true);
    await expect(guest.getByText("Kitchen updates unavailable")).toBeVisible();
    await expect(
      guest.getByRole("heading", { name: "Buttermilk chicken" })
    ).toHaveCount(0);
    const reply = await page.request.post("/api/workspace", {
      data: {
        expected: staff.events.at(-1)?.id,
        change: { kind: "fryer", fryer: "shared" },
      },
    });
    expect(reply.status()).toBe(200);
    await context.setOffline(false);
    await expect(
      guest.getByRole("heading", { name: "Shared fryer in use" })
    ).toBeVisible();
  } finally {
    await context.close();
  }
});

test("pins confirmation to its original revision and accepts an exact retry once", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Use standby fryer" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  const workspaceResponse = await page.request.get("/api/workspace");
  const current = (await workspaceResponse.json()) as StaffWorkspace;
  const payload = {
    expected: current.events.at(-1)?.id,
    change: { kind: "batch", batch: "chicken-b" },
  };
  const [first, retry] = await Promise.all([
    page.request.post("/api/workspace", { data: payload }),
    page.request.post("/api/workspace", { data: payload }),
  ]);
  expect(first.status()).toBe(200);
  expect(retry.status()).toBe(200);
  await dialog.getByRole("button", { name: "Use standby fryer" }).click();
  await expect(
    dialog.getByText(
      "Service changed. Close this and check the current setting."
    )
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Close" }).click();
  const reply = await page.request.get("/api/workspace");
  const staff = (await reply.json()) as StaffWorkspace;
  expect(staff.events).toHaveLength(current.events.length + 1);
  expect(staff.menu.fryer).toBe("dedicated");
  expect(staff.menu.dishes[0]?.replacement).toBe(true);
  expect(staff.chainValid).toBe(true);
});

test("rejects unreviewed uploads and returns expired certificates honestly", async ({
  request,
}) => {
  const reply = await request.get("/api/workspace");
  const staff = (await reply.json()) as StaffWorkspace;
  const upload = {
    expected: staff.events.at(-1)?.id,
    change: {
      kind: "certificate",
      batch: "chicken-a",
      raw: "",
      reviewed: false,
      check: {
        issuer: "HFA",
        reference: "EXPIRED-DEMO",
        validFrom: "2020-01-01",
        expires: "2021-01-01",
        scope: "Fictional original chicken",
        issuerChecked: true,
      },
    },
  };
  const file = {
    name: "cedar-vale-certificate.pdf",
    mimeType: "application/pdf",
    buffer: await readFile("public/samples/cedar-vale-certificate.pdf"),
  };
  const rejected = await request.post("/api/workspace", {
    multipart: { payload: JSON.stringify(upload), file },
  });
  expect(rejected.status()).toBe(400);
  upload.change.reviewed = true;
  const saved = await request.post("/api/workspace", {
    multipart: { payload: JSON.stringify(upload), file },
  });
  expect(saved.status()).toBe(200);
  const guest = await request.get(`/api/guest/${staff.guestToken}`);
  expect(await guest.json()).toMatchObject({
    dishes: expect.arrayContaining([
      expect.objectContaining({
        id: "chicken",
        certificate: expect.objectContaining({ status: "Expired" }),
      }),
    ]),
  });
});
