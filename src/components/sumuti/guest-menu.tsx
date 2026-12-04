"use client";

import { CircleAlert, Radio, ShieldCheck } from "lucide-react";
import { useSyncExternalStore } from "react";
import useSWR from "swr";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { dateLabel, table, timeLabel, venue } from "@/lib/menu";
import type { GuestDish, GuestMenu as GuestSnapshot } from "@/lib/menu";

import { Disclosure, getJson, RequestError, Status, Wordmark } from "./shared";

function subscribeConnection(listener: () => void) {
  window.addEventListener("online", listener);
  window.addEventListener("offline", listener);
  return () => {
    window.removeEventListener("online", listener);
    window.removeEventListener("offline", listener);
  };
}

const readConnection = () => navigator.onLine;
const serverConnection = () => true;

export default function GuestMenu({ token }: { token: string }) {
  const { data, error, mutate } = useSWR<GuestSnapshot>(
    `/api/guest/${token}`,
    getJson,
    {
      refreshInterval: 1500,
      dedupingInterval: 1000,
      shouldRetryOnError: (cause: RequestError) => cause.status !== 404,
    }
  );
  const online = useSyncExternalStore(
    subscribeConnection,
    readConnection,
    serverConnection
  );
  const connectionError = Boolean(error) || !online;
  const invalid = error instanceof RequestError && error.status === 404;
  const sharedOil = data?.fryer === "shared";
  const sharedGrill = data?.grill === "shared";

  return (
    <div className="guest-shell">
      <header className="guest-top">
        <Wordmark linked={false} />
        <span className="inline-demo">Demo menu</span>
      </header>
      <main id="main" className="guest-main">
        <div className="guest-intro">
          <h1>Allergens &amp; halal</h1>
          <p className="guest-venue">
            {venue}
            {data?.location && `, ${data.location}`} · {table}
          </p>
          <p>
            Please tell our team about any food allergy or dietary requirement
            when you order.
          </p>
        </div>
        {!data && !connectionError && (
          <output className="loading-line">Loading menu…</output>
        )}
        {connectionError && (
          <Alert variant="destructive">
            <CircleAlert />
            <AlertTitle>
              {invalid
                ? "This menu link is unavailable"
                : "Kitchen updates unavailable"}
            </AlertTitle>
            <AlertDescription>
              {invalid
                ? "Scan the QR code on your table or ask our team for the menu."
                : "Ask our team for the latest information."}
              {!invalid && (
                <div>
                  <Button variant="outline" onClick={() => void mutate()}>
                    Try again
                  </Button>
                </div>
              )}
            </AlertDescription>
          </Alert>
        )}

        {data && !connectionError && (
          <>
            <div className="guest-status">
              <Radio aria-hidden="true" size={18} />
              <span>Live menu</span>
              <time dateTime={data.updatedAt}>
                Updated {timeLabel(data.updatedAt)}
              </time>
            </div>
            <output className="sr-only">
              {sharedOil
                ? "The shared fryer is in use."
                : "Dedicated fryer is in use."}{" "}
              {sharedGrill ? "The shared grill is in use." : ""}{" "}
              {data.dishes[0]?.replacement
                ? "Replacement chicken batch in use."
                : ""}
            </output>
            {(
              [
                ["fryer", sharedOil],
                ["grill", sharedGrill],
              ] as const
            ).map(
              ([equipment, shared]) =>
                shared && (
                  <div className="warning-strip" key={equipment}>
                    <Alert role="note">
                      <CircleAlert aria-hidden="true" />
                      <AlertTitle>
                        <h2>Shared {equipment} in use</h2>
                      </AlertTitle>
                    </Alert>
                  </div>
                )
            )}
            <section className="guest-dishes" aria-label="Menu dishes">
              {data.dishes.map((dish) => (
                <article className="guest-dish" key={dish.id}>
                  <div className="guest-dish-heading">
                    <h2>{dish.name}</h2>
                    {dish.replacement && (
                      <Status tone="warning">Batch changed</Status>
                    )}
                  </div>
                  <p className="dish-description">{dish.description}</p>
                  <dl className="dish-allergens">
                    <div>
                      <dt>
                        {dish.ingredientReview
                          ? "Contains"
                          : "Known ingredients contain"}
                      </dt>
                      <dd>
                        {dish.contains.join(", ") ||
                          (dish.ingredientReview
                            ? "None declared"
                            : "Ask our team")}
                      </dd>
                    </div>
                    {dish.mayContain.length > 0 && (
                      <div>
                        <dt>May contain (supplier)</dt>
                        <dd>{dish.mayContain.join(", ")}</dd>
                      </div>
                    )}
                    {(dish.certificate ||
                      dish.id === "chicken" ||
                      dish.id === "beef") && (
                      <div>
                        <dt>Supplier halal certificate</dt>
                        <dd>
                          {dish.certificate
                            ? `${dish.certificate.issuer} · ${dish.certificate.status}`
                            : "None on file"}
                        </dd>
                      </div>
                    )}
                    <DishDisclosures dish={dish} menu={data} />
                  </dl>
                  {!dish.ingredientReview && (
                    <p className="dish-notice">
                      The replacement batch is still being checked. Please ask
                      our team.
                    </p>
                  )}
                  {dish.halalFlags && !dish.halalNote && (
                    <p className="dish-notice">
                      An ingredient’s halal status needs confirmation from the
                      supplier.
                    </p>
                  )}
                  {(dish.evidence || dish.certificate) && (
                    <Disclosure
                      className="dish-details"
                      label="Supplier evidence"
                      icon={ShieldCheck}
                    >
                      <div className="dish-detail-body">
                        {dish.evidence && (
                          <>
                            <p>
                              Supplier ingredients: {dish.evidence.ingredients}
                            </p>
                            <p>
                              Ingredients reviewed {dateLabel(dish.evidence.at)}{" "}
                              at {timeLabel(dish.evidence.at)} · Record #
                              {dish.evidence.eventId}
                            </p>
                          </>
                        )}
                        {dish.certificate ? (
                          <>
                            <p>
                              {dish.certificate.issuer} ·{" "}
                              {dish.certificate.reference}
                            </p>
                            <p>Covers {dish.certificate.scope}.</p>
                            <p>
                              Valid {dateLabel(dish.certificate.validFrom)} to{" "}
                              {dateLabel(dish.certificate.expires)} · Record #
                              {dish.certificate.eventId}
                            </p>
                            <p>
                              The certificate covers the supplier product. Ask
                              our team about kitchen preparation.
                            </p>
                          </>
                        ) : null}
                      </div>
                    </Disclosure>
                  )}
                </article>
              ))}
            </section>
          </>
        )}
      </main>
    </div>
  );
}

function DishDisclosures({
  dish,
  menu,
}: {
  dish: GuestDish;
  menu: GuestSnapshot;
}) {
  const sharedEquipment = {
    fryer: menu.standbyFryer,
    grill: menu.sharedGrill,
  };
  const shared = dish.sharedEquipment
    ? sharedEquipment[dish.sharedEquipment]
    : null;
  return (
    <>
      {dish.halalNote && (
        <div className="dish-warning">
          <dt>Halal note</dt>
          <dd>{dish.halalNote}</dd>
        </div>
      )}
      {shared && (
        <div className="dish-warning">
          <dt>Kitchen preparation</dt>
          <dd>
            {dish.sharedEquipment === "fryer"
              ? `Cooked in oil also used for ${shared.foods}.`
              : `Cooked on the grill also used for ${shared.foods}.`}
          </dd>
        </div>
      )}
      {shared && shared.allergens.length > 0 && (
        <div className="dish-warning">
          <dt>Allergen cross-contact</dt>
          <dd>{shared.allergens.join(", ")}</dd>
        </div>
      )}
    </>
  );
}
