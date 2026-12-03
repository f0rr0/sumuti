import { expect, test } from "@playwright/test";

import { readEvidence } from "../src/lib/evidence";

test("extracts wrapped ingredients and keeps precautionary terms out of contains", () => {
  const scan = readEvidence(`I N G R E D I E N T S   Ingredient Declaration
Oats, Cocoa Butter, Soya Lecithin.
A L L E R G E N S
Product Contains:
Celery/Celeriac   No
Cereals Containing Gluten   Yes
Milk   No
Soya   Yes
Peanuts   May Contain
Additional Allergen Information
Contains: Soya, Gluten (Oats). May contain Rye and Tree nuts.`);

  expect(scan.ingredients).toBe("Oats, Cocoa Butter, Soya Lecithin.");
  expect(scan.contains).toEqual(["Cereals containing gluten", "Soya"]);
  expect(scan.mayContain).toEqual([
    "Cereals containing gluten",
    "Peanuts",
    "Tree nuts",
  ]);
});

test("holds back guesses for invoices and pages with separate product statements", () => {
  const invoice = readEvidence("Invoice 7251\nOat milk 12 units\nVAT 0.00");
  expect(invoice.ingredients).toBe("");
  expect(invoice.contains).toEqual([]);

  const mixed = readEvidence(
    "Ingredients: Milk, mustard.\nNutrition\n\f\nIngredients: Egg, soya."
  );
  expect(mixed.ambiguousIngredients).toBe(true);
  expect(mixed.ingredients).toBe("");
  expect(mixed.contains).toEqual([]);
});

test("prefers the certificate start date and handles dates printed on the same row", () => {
  const scan = readEvidence(`Halal Food Authority
Certificate No.: AB-9051
Issue Date: 15 January 2026 Certification Start Date: 17 January 2026 Expiry Date: 16 January 2027
Company Address: 2 Cedar Lane
Product Category: Oil`);

  expect(scan).toMatchObject({
    issuer: "HFA",
    reference: "AB-9051",
    validFrom: "2026-01-17",
    expires: "2027-01-16",
    scope: "Oil · 2 Cedar Lane",
  });
});
