export const allergens = [
  ["Celery", /\b(celery|celeriac)\b/iu],
  [
    "Cereals containing gluten",
    /\b(gluten|wheat|rye|barley|oats?|spelt|khorasan|kamut|semolina|bulgur|couscous|durum)\b/iu,
  ],
  [
    "Crustaceans",
    /\b(crustaceans?|prawns?|shrimps?|lobsters?|crabs?|crayfish|scampi|langoustines?)\b/iu,
  ],
  ["Eggs", /\b(eggs?|egg\s*white|ovalbumin|mayonnaise)\b/iu],
  [
    "Fish",
    /\b(fish|anchov(?:y|ies)|cod|salmon|tuna|haddock|mackerel|sardines?|trout|pollock)\b/iu,
  ],
  ["Lupin", /\blup(?:in|ine)s?\b/iu],
  [
    "Milk",
    /\b(milk|dairy|whey|casein(?:ates?)?|lactose|buttermilk|butter|cream|cheese|yogh?urt|ghee)\b/iu,
  ],
  [
    "Molluscs",
    /\b(mollus[ck]s?|mussels?|oysters?|squid|calamari|octopus|snails?|clams?|scallops?|whelks?)\b/iu,
  ],
  ["Mustard", /\bmustard\b/iu],
  ["Peanuts", /\b(peanuts?|groundnuts?|arachis)\b/iu],
  ["Sesame", /\b(sesame|tahini|til seeds?)\b/iu],
  ["Soya", /\b(soy(?:a|beans?)?|tofu|edamame|miso|tempeh)\b/iu],
  [
    "Sulphites",
    /\b(sulph(?:ites?|ur dioxide)|sulf(?:ites?|ur dioxide)|(?:meta)?bi[sf]ulfites?|metabisulphites?|e[ -]?22[0-8])\b/iu,
  ],
  [
    "Tree nuts",
    /\b(tree nuts?|almonds?|hazelnuts?|walnuts?|cashews?|pecans?|brazil nuts?|pistachios?|macadamias?|queensland nuts?)\b/iu,
  ],
] as const;

export type Allergen = (typeof allergens)[number][0];

export const allergenNames = allergens.map(([name]) => name);

const halalRules = [
  {
    label: "Pork-derived ingredient",
    pattern: /\b(pork|bacon|lard|porcine|pancetta|prosciutto)\b/iu,
  },
  {
    label: "Alcohol ingredient",
    pattern: /\b(alcohol|ethanol|wine|beer|brandy|mirin|rum|whisk(?:e)?y)\b/iu,
  },
  { label: "Gelatine source", pattern: /\b(gelatin(?:e)?|e[ -]?441)\b/iu },
  {
    label: "Rennet or enzyme source",
    pattern: /\b(rennet|enzymes?|pepsin|lipase)\b/iu,
  },
  {
    label: "Emulsifier source",
    pattern: /\b(e[ -]?47[12][a-f]?|mono(?:glyc|[ -])|diglycerides?)\b/iu,
  },
  {
    label: "Carmine or cochineal",
    pattern: /\b(carmine|cochineal|e[ -]?120)\b/iu,
  },
];

function withoutCommonNegations(value: string) {
  return value.replaceAll(
    /\b(?:free from|does not contain|no added)\s+[^.;\n]+|\b[\w-]+-free\b/giu,
    ""
  );
}

export function suggestAllergens(value: string): Allergen[] {
  const cleaned = withoutCommonNegations(value).replaceAll(
    /\b(?:coconut|oat|soya?|almond|rice) milk\b|\b(?:cocoa|peanut|shea) butter\b/giu,
    (match) => match.split(" ")[0]
  );
  return allergens
    .filter(([, pattern]) => pattern.test(cleaned))
    .map(([name]) => name);
}

export function halalFlags(value: string) {
  const cleaned = withoutCommonNegations(value);
  return halalRules
    .filter(({ pattern }) => pattern.test(cleaned))
    .map(({ label }) => label);
}

const ingredientHeading =
  /^ingredients?(?:[ -]+(?:list|declaration|statement))?(?:\s*[:–-]\s*|\s+|$)(?!in bold\b|in the list\b|listed below\b)/iu;
const otherHeading =
  /^(?:allerg(?:y advice|ens?|en (?:statement|information|data))\b|(?:products? )?(?:may )?contains?\b|for allergens\b|precautionary\b|nutrition\b|typical values\b|storage\b|pack(?:aging| size)\b|accreditation\b|dietary\b|brands?\b|product (?:name|description|contains|code)\b|country of origin\b|additional information\b|directions\b|https?:\/\/|www\.|(?:energy|fat|fibre|protein|salt)\s+\d)/iu;
const mayHeading =
  /(?:^|[.,;]\s+|\ballerg(?:y advice|ens?|en statement)\s*:?\s+)(?:the additional\s+)?may\s+contain(?:\s+(?:traces\s+of|allergens?))?\s*[:–-]?\s*([^.;]*)/giu;
const containsHeading =
  /(?:^|[.;]\s+|\ballerg(?:y advice|ens?|en statement)\s*:?\s+)(?:product\s+)?contains\s*[:–-]?\s*([^.;]*)/giu;

function ingredientBlocks(page: string) {
  const lines = page.split("\n").map((line) => line.trim());
  return lines.flatMap((line, index) => {
    const heading = ingredientHeading.exec(line);
    if (
      !heading ||
      /^ingredients?\s+(?:in\s+(?:bold|the list)|listed below)\b/iu.test(line)
    ) {
      return [];
    }
    const inline = line.slice(heading[0].length).trim();
    const parts = [inline].filter(Boolean);
    // OCR sometimes places a vertically centered table label beside the middle of its value.
    const preceding = lines.slice(0, index).filter(Boolean).toReversed();
    if (inline && /,|\(/u.test(inline) && /[,;]$/u.test(preceding[0] ?? "")) {
      for (const prior of preceding) {
        if (otherHeading.test(prior) || !/,|\(/u.test(prior.slice(0, -1))) {
          break;
        }
        parts.unshift(prior);
      }
    }
    for (const next of lines.slice(index + 1)) {
      if (!next) {
        if (
          parts.length === 0 ||
          /(?:[,(/]|\b(?:and|or|from|with))$/iu.test(parts.at(-1) ?? "")
        ) {
          continue;
        }
        break;
      }
      if (ingredientHeading.test(next) || otherHeading.test(next)) {
        break;
      }
      parts.push(next);
    }
    const statement =
      parts
        .join(" ")
        .split(/\bmay contain\b/iu)[0]
        ?.trim()
        .slice(0, 5000) ?? "";
    return /\p{L}{3}/u.test(statement) ? [statement] : [];
  });
}

function statedAllergens(page: string, heading: RegExp) {
  const found: Allergen[] = [];
  const lines = page.split("\n").map((line) => line.trim());
  for (const [index, line] of lines.entries()) {
    const next = lines[index + 1] ?? "";
    const clause =
      line.endsWith(",") && !otherHeading.test(next) ? `${line} ${next}` : line;
    for (const match of clause.matchAll(heading)) {
      const value = match[1] ?? "";
      found.push(...suggestAllergens(value));
      if (/(?:^|[,(/]\s*|\band\s+)nuts\b/iu.test(value)) {
        found.push("Tree nuts");
      }
    }
  }
  return found;
}

function tableAllergens(page: string, status: "yes" | "may contain") {
  const found: Allergen[] = [];
  for (const line of page.split("\n")) {
    // In an allergen table, line breaks or wide columns separate a label from its status.
    const cells = line
      .split(/[|\t]|\s{2,}/u)
      .map((cell) => cell.trim())
      .filter(Boolean);
    for (const [index, cell] of cells.entries()) {
      if (cell.toLowerCase() === status && index > 0) {
        found.push(...suggestAllergens(cells[index - 1] ?? ""));
      }
      const suffix = status === "yes" ? /\s+yes$/iu : /\s+may contain$/iu;
      if (suffix.test(cell)) {
        found.push(...suggestAllergens(cell.replace(suffix, "").trim()));
      }
    }
  }
  return found;
}

function ordered(values: Allergen[]) {
  return allergenNames.filter((name) => values.includes(name));
}

function lineValue(text: string, labels: string) {
  const pattern = new RegExp(
    `(?:^|[^\\p{L}])(?:${labels})[ \\t]*:[ \\t]*([^\\n]+)`,
    "iu"
  );
  return pattern.exec(text)?.[1]?.trim() ?? "";
}

const printedDate =
  /\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{4}|\d{1,2}(?:st|nd|rd|th)?[ .-]+[a-z]{3,9}[ ,.-]+\d{4}|[a-z]{3,9}\s+\d{1,2},?\s+\d{4})\b/iu;

function readDate(text: string) {
  const value = printedDate.exec(text)?.[0];
  if (!value) {
    return "";
  }
  const numbers = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/u.exec(value);
  let iso = value;
  if (numbers) {
    iso = `${numbers[3]}-${numbers[2]?.padStart(2, "0")}-${numbers[1]?.padStart(2, "0")}`;
  } else if (/\p{L}/u.test(value)) {
    const normalized = value.replace(/(\d)(?:st|nd|rd|th)\b/iu, "$1");
    const time = Date.parse(`${normalized} UTC`);
    const expectedDay = Number(/\b\d{1,2}\b/u.exec(normalized)?.[0]);
    if (Number.isNaN(time) || new Date(time).getUTCDate() !== expectedDay) {
      return "";
    }
    iso = new Date(time).toISOString().slice(0, 10);
  }
  const date = new Date(iso);
  return Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== iso
    ? ""
    : iso;
}

const issuers = [
  ["HMC", /\b(?:HMC|Halal Monitoring Committee)\b/iu],
  ["HFA", /\b(?:HFA|Halal Food Authority)\b/iu],
] as const;

function certificateDates(normalized: string) {
  const labelledPair =
    /\bdate of issue[ \t]*:\s*date of expiry[ \t]*:\s*([^\f]{0,110})/iu.exec(
      normalized
    )?.[1];
  const pairedDates = labelledPair
    ? Array.from(
        labelledPair.matchAll(new RegExp(printedDate.source, "giu")),
        ([date]) => date
      )
    : [];
  const validFrom =
    readDate(
      lineValue(
        normalized,
        "certification start date|valid from|effective date"
      )
    ) ||
    readDate(pairedDates[0] ?? "") ||
    readDate(lineValue(normalized, "issued(?: on)?|issue date|date of issue"));
  const expires =
    readDate(pairedDates[1] ?? "") ||
    readDate(
      lineValue(
        normalized,
        "valid until|valid to|expires(?: on)?|expir(?:y|ation) date|date of expiry"
      )
    );
  return { validFrom, expires };
}

function readCertificate(normalized: string) {
  const issuer: "HMC" | "HFA" | "" =
    issuers.find(([, pattern]) => pattern.test(normalized))?.[0] ?? "";
  const unsupportedIssuer =
    !issuer &&
    /\b(?:Halal Quality Control|HQC|HFFIA|Halal Feed and Food Inspection Authority)\b/iu.test(
      normalized
    );
  const reference = (
    /\b(?:certificate|cert\.)[ \t]*(?:no\.?|number|ref(?:erence)?\.?)[ \t]*:\s*([A-Z\d][A-Z\d./-]*(?:[ \t]+-[ \t]+[A-Z\d]+)?)/iu.exec(
      normalized
    )?.[1] ?? ""
  ).replaceAll(/[ \t]+/gu, "");
  const listedProducts =
    /following products?(?:\(s\))?\s*:\s*([\s\S]+?)\n\s*manufactured by\b/iu
      .exec(normalized)?.[1]
      ?.split("\n")
      .map((line) => line.trim().replace(/^[*•«+–-]\s*/u, ""))
      .filter(Boolean)
      .join(", ") ?? "";
  const scope =
    lineValue(
      normalized,
      "scope(?: of certification)?|products covered|certified products"
    ) || listedProducts;
  const hmcSite =
    /submitted by\s*&\s*manufactured at[ \t]*:\s*([^\n]+\n[^\n]+)/iu
      .exec(normalized)?.[1]
      ?.replace("\n", ", ") ?? "";
  const site =
    lineValue(
      normalized,
      "company address|site address|manufacturing address"
    ) || hmcSite;
  const productCategory = lineValue(normalized, "product category");
  return {
    issuer,
    unsupportedIssuer,
    reference,
    ...certificateDates(normalized),
    scope: [scope || productCategory, site]
      .filter(Boolean)
      .join(" · ")
      .slice(0, 500),
  };
}

export function readEvidence(text: string) {
  const normalized = text
    .normalize("NFKC")
    .replaceAll(/\r\n?/gu, "\n")
    .replaceAll(
      /^[ \t]*I[ \t]+N[ \t]+G[ \t]+R[ \t]+E[ \t]+D[ \t]+I[ \t]+E[ \t]+N[ \t]+T[ \t]+S(?:[ \t]+Ingredient Declaration)?[ \t]*$/gimu,
      "Ingredients"
    )
    .replaceAll(
      /^[ \t]*A[ \t]+L[ \t]+L[ \t]+E[ \t]+R[ \t]+G[ \t]+E[ \t]+N[ \t]+S[ \t]*$/gimu,
      "Allergens"
    );
  const pages = normalized.split("\f");
  const blocks = pages.flatMap((page) =>
    ingredientBlocks(page).map((ingredients) => ({ page, ingredients }))
  );
  const distinct = new Set(
    blocks.map(({ ingredients }) => ingredients.toLowerCase())
  );
  const match = distinct.size === 1 ? blocks[0] : undefined;
  const ingredients = match?.ingredients ?? "";
  const contained = match ? statedAllergens(match.page, containsHeading) : [];
  const precaution = match ? statedAllergens(match.page, mayHeading) : [];
  const table = match?.page.match(/^\s*allergens?\s*$/imu) ? match.page : "";
  return {
    ingredients,
    ambiguousIngredients: distinct.size > 1,
    contains: ordered([
      ...suggestAllergens(ingredients),
      ...contained,
      ...tableAllergens(table, "yes"),
    ]),
    mayContain: ordered([
      ...precaution,
      ...tableAllergens(table, "may contain"),
    ]),
    ...readCertificate(normalized),
  };
}

export const issuerLinks = {
  HMC: "https://halalhmc.org/meat-suppliers/",
  HFA: "https://halalfoodauthority.com/",
};
