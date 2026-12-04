import { allergenNames } from "@/lib/evidence";
import type { Allergen } from "@/lib/evidence";

export const venue = "Riverside Kitchen";
export const table = "Table 4";

const chickenDish = {
  id: "chicken",
  name: "Buttermilk chicken",
  description:
    "Crispy buttermilk chicken strips, house slaw and pickled cucumber",
  batch: "chicken-a",
  equipment: "fryer",
} as const;

const legacyDishes = [
  chickenDish,
  {
    id: "halloumi",
    name: "Grilled halloumi",
    description: "Grilled Cypriot halloumi, lemon and tahini dressing",
    batch: "halloumi-a",
    equipment: null,
  },
  {
    id: "cauliflower",
    name: "Harissa cauliflower",
    description: "Crispy cauliflower bites with a harissa glaze",
    batch: "cauliflower-a",
    equipment: "fryer",
  },
] as const;

export const dishes = [
  chickenDish,
  {
    id: "beef",
    name: "Beef burger",
    description: "Griddled beef patty, pickles and a sesame bun",
    batch: "beef-a",
    equipment: "grill",
  },
  {
    id: "pork",
    name: "Pork schnitzel",
    description: "Crisp breaded pork with lemon and parsley",
    batch: "pork-a",
    equipment: null,
  },
  {
    id: "camembert",
    name: "Baked Camembert",
    description: "French Camembert with a red onion glaze",
    batch: "camembert-a",
    equipment: null,
  },
  {
    id: "tiramisu",
    name: "Coffee tiramisu",
    description: "Espresso-soaked sponge, mascarpone and cocoa",
    batch: "tiramisu-a",
    equipment: null,
  },
] as const;

export const batches = {
  "chicken-a": {
    name: "Original chicken",
    supplier: "Northfield Foods",
    lot: "RC-401",
  },
  "chicken-b": {
    name: "Replacement chicken",
    supplier: "Cedar Vale Foods",
    lot: "RC-482",
    product: "Frozen buttermilk chicken breast strips",
    code: "CV-BC12",
  },
  "halloumi-a": {
    name: "Grilling halloumi",
    supplier: "Meadow Dairy",
    lot: "HD-201",
  },
  "cauliflower-a": {
    name: "Harissa cauliflower",
    supplier: "Riverside Prep",
    lot: "HC-107",
  },
  "beef-a": {
    name: "Beef patties",
    supplier: "Northfield Foods",
    lot: "BP-218",
  },
  "pork-a": {
    name: "Pork schnitzel",
    supplier: "Cedar Vale Foods",
    lot: "PS-115",
  },
  "camembert-a": {
    name: "Glazed Camembert",
    supplier: "Meadow Dairy",
    lot: "CM-304",
  },
  "tiramisu-a": {
    name: "Coffee tiramisu",
    supplier: "Westbrook Desserts",
    lot: "CT-227",
  },
};

export type BatchId = keyof typeof batches;
type EquipmentMode = "dedicated" | "shared";

export type IngredientCheck = {
  ingredients: string;
  contains: Allergen[];
  mayContain: Allergen[];
  flags: string[];
  halalNote?: string;
};

export type CertificateCheck = {
  issuer: "HMC" | "HFA";
  reference: string;
  validFrom: string;
  expires: string;
  scope: string;
  issuerChecked: boolean;
};

export type Evidence =
  | { kind: "ingredient"; batch: BatchId; check: IngredientCheck }
  | { kind: "certificate"; batch: BatchId; check: CertificateCheck };

export type Change =
  | { kind: "fryer"; fryer: EquipmentMode }
  | { kind: "grill"; grill: EquipmentMode }
  | { kind: "batch"; batch: "chicken-a" | "chicken-b" };

type SharedEquipment = { foods: string; allergens: Allergen[] };
type DemoSetup = {
  kind: "setup";
  location: string;
  standbyFryer: SharedEquipment;
  sharedGrill?: SharedEquipment;
};

export const demoSetup: DemoSetup = {
  kind: "setup",
  location: "Digbeth, Birmingham",
  standbyFryer: {
    foods: "pork schnitzel",
    allergens: ["Cereals containing gluten", "Eggs", "Milk"],
  },
  sharedGrill: {
    foods: "pork and mustard sausages",
    allergens: ["Mustard"],
  },
};

export type Source = {
  name: string;
  text: string;
  sha256: string;
  file: boolean;
};

export type AuditEvent = {
  id: number;
  at: string;
  actor: string;
  previousHash: string;
  hash: string;
  payload: (Evidence & { source: Source }) | Change | DemoSetup;
};

export type CertificateStatus =
  | "Current"
  | "Dates current · issuer unchecked"
  | "Expired"
  | "Not yet valid";

export function ukDate(date = new Date()) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/London" }).format(
    date
  );
}

export function dateLabel(date: string) {
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeZone: "Europe/London",
  }).format(new Date(date));
}
export function timeLabel(date: string) {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

export function certificateStatus(
  check: CertificateCheck,
  today = ukDate()
): CertificateStatus {
  if (today > check.expires) {
    return "Expired";
  }
  if (today < check.validFrom) {
    return "Not yet valid";
  }
  return check.issuerChecked ? "Current" : "Dates current · issuer unchecked";
}

export function orderAllergens(items: Iterable<Allergen>) {
  const names = new Set(items);
  return allergenNames.filter((name) => names.has(name));
}

const legacyStandbyFryer: SharedEquipment = {
  foods: "non-halal food",
  allergens: ["Cereals containing gluten", "Eggs", "Milk"],
};

const offerIngredients: Record<
  string,
  Pick<IngredientCheck, "contains" | "mayContain">
> = {
  chicken: { contains: ["Eggs", "Mustard"], mayContain: [] },
  beef: { contains: ["Cereals containing gluten", "Sesame"], mayContain: [] },
  halloumi: { contains: ["Sesame"], mayContain: [] },
  cauliflower: { contains: [], mayContain: [] },
};

export type GuestDish = {
  id: string;
  name: string;
  description: string;
  ingredientReview: boolean;
  contains: Allergen[];
  mayContain: Allergen[];
  sharedEquipment: "fryer" | "grill" | null;
  replacement: boolean;
  halalFlags: boolean;
  halalNote: string | null;
  certificate:
    | (Omit<CertificateCheck, "issuerChecked"> & {
        status: CertificateStatus;
        at: string;
        eventId: number;
      })
    | null;
  evidence: { at: string; eventId: number; ingredients: string } | null;
};

export type GuestMenu = {
  updatedAt: string;
  fryer: EquipmentMode;
  grill: EquipmentMode;
  location: string;
  standbyFryer: SharedEquipment;
  sharedGrill: SharedEquipment | null;
  dishes: GuestDish[];
};

export type StaffWorkspace = {
  auditId: string;
  guestToken: string;
  menu: GuestMenu;
  events: AuditEvent[];
  chainValid: boolean;
};

export function publicMenu(
  events: Pick<AuditEvent, "id" | "at" | "payload">[],
  today = ukDate()
): GuestMenu {
  let fryer: EquipmentMode = "dedicated";
  let grill: EquipmentMode = "dedicated";
  let chicken: BatchId = "chicken-a";
  let location = "";
  let standbyFryer = legacyStandbyFryer;
  let sharedGrill: SharedEquipment | null = null;
  const ingredients = new Map<
    BatchId,
    { check: IngredientCheck; at: string; eventId: number }
  >();
  const certificates = new Map<
    BatchId,
    NonNullable<GuestDish["certificate"]>
  >();

  for (const event of events) {
    const { at, id: eventId, payload } = event;
    switch (payload.kind) {
      case "setup": {
        location = payload.location;
        standbyFryer = payload.standbyFryer;
        sharedGrill = payload.sharedGrill ?? null;
        break;
      }
      case "fryer": {
        fryer = payload.fryer;
        break;
      }
      case "grill": {
        grill = payload.grill;
        break;
      }
      case "batch": {
        chicken = payload.batch;
        break;
      }
      case "ingredient": {
        ingredients.set(payload.batch, { check: payload.check, at, eventId });
        break;
      }
      case "certificate": {
        const { issuer, reference, validFrom, expires, scope } = payload.check;
        certificates.set(payload.batch, {
          issuer,
          reference,
          validFrom,
          expires,
          scope,
          at,
          eventId,
          status: certificateStatus(payload.check, today),
        });
        break;
      }
      default: {
        break;
      }
    }
  }

  const modes = { fryer, grill };
  return {
    fryer,
    grill,
    location,
    standbyFryer,
    sharedGrill,
    updatedAt: events.at(-1)?.at ?? "",
    dishes: (sharedGrill ? dishes : legacyDishes).map((dish) => {
      const batch = dish.id === "chicken" ? chicken : dish.batch;
      const evidence = ingredients.get(batch);
      const kitchen = offerIngredients[dish.id];
      return {
        id: dish.id,
        name: dish.name,
        description: dish.description,
        ingredientReview: Boolean(evidence),
        contains: orderAllergens([
          ...(evidence?.check.contains ?? []),
          ...(kitchen?.contains ?? []),
        ]),
        mayContain: orderAllergens([
          ...(evidence?.check.mayContain ?? []),
          ...(kitchen?.mayContain ?? []),
        ]),
        halalFlags: Boolean(evidence?.check.flags.length),
        halalNote: evidence?.check.halalNote ?? null,
        sharedEquipment:
          dish.equipment && modes[dish.equipment] === "shared"
            ? dish.equipment
            : null,
        replacement: batch !== dish.batch,
        certificate: certificates.get(batch) ?? null,
        evidence: evidence
          ? {
              at: evidence.at,
              eventId: evidence.eventId,
              ingredients: evidence.check.ingredients,
            }
          : null,
      };
    }),
  };
}

export function eventTitle(event: AuditEvent, events: AuditEvent[]) {
  const { payload } = event;
  switch (payload.kind) {
    case "setup": {
      return payload.sharedGrill
        ? "Demo menu set up"
        : "Service opened · dedicated fryer ready";
    }
    case "fryer": {
      return payload.fryer === "shared"
        ? "Shared fryer oil put into use"
        : "Dedicated fryer restored";
    }
    case "grill": {
      return payload.grill === "shared"
        ? "Shared grill put into use"
        : "Dedicated grill restored";
    }
    case "batch": {
      return payload.batch === "chicken-b"
        ? "Replacement chicken batch activated"
        : "Original chicken batch restored";
    }
    case "ingredient": {
      return `Ingredients checked · ${batches[payload.batch].name}`;
    }
    case "certificate": {
      const previous = events.findLast(
        ({ id, payload: prior }) =>
          id < event.id &&
          prior.kind === "certificate" &&
          prior.batch === payload.batch
      )?.payload;
      let action = "Certificate recorded";
      if (previous?.kind === "certificate") {
        const extendsValidity =
          previous.check.issuer === payload.check.issuer &&
          payload.check.expires > previous.check.expires;
        action = extendsValidity
          ? "Certificate renewed"
          : "Certificate updated";
      }
      return `${action} · ${batches[payload.batch].name}`;
    }
    default: {
      return "Kitchen update";
    }
  }
}
