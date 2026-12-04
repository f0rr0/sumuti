# Sumuti

Sumuti shows how a kitchen can keep allergen and halal information current during service. The demo follows a shift at Riverside Kitchen, a fictional restaurant in Digbeth, Birmingham.

[Open the live demo](https://sumuti.netlify.app) · [Watch the 47-second walkthrough](https://sumuti.netlify.app/sumuti-demo.mp4)

The walkthrough includes English captions and narration by [ElevenLabs](https://elevenlabs.io).

## Try a shift

1. Open the **Guest menu** on a second screen or scan the QR for Table 4.
2. In **Service**, select **Use standby fryer**. The chicken keeps its supplier certificate and gains a warning about oil also used for pork schnitzel.
3. Select **Use shared grill**. The beef burger now shows that its grill is also used for pork and mustard sausages.
4. On the guest menu, find the pork gelatine in the Camembert glaze and the dark rum in the tiramisu.
5. Switch the chicken batch and scan the sample spec in **Evidence**. Publish the review to see soya under **Contains** and sesame under **May contain**. Open **Audit trail** to see the changes.

Supplier paperwork and staff identities are fictional. Each browser starts with its own demo workspace. The guest link opens a read-only view of that workspace.

## Run locally

Use Node.js 22+, Bun and a Supabase Postgres database. Apply the migration in `supabase/migrations/`, then copy `.env.example` to `.env.local`. Use the Supabase Session pooler connection string for `DATABASE_URL`. The example value is for a local Supabase CLI instance.

```sh
bun install --frozen-lockfile
bun run dev
```

Open [the local demo](http://localhost:3100). For testing from another phone on the same Wi-Fi, open the workspace at the development machine’s network address before generating the QR.

The app uses Next.js, TypeScript, shadcn with Base UI, and Drizzle. PDF.js and Tesseract.js read supplier files in the browser. Reviewed findings are published to the guest menu, while originals and raw extraction stay in the staff workspace. The hosted demo accepts photos and PDFs up to 4 MB.

## Verify

```sh
bun run check
bun run build
bunx playwright install --only-shell chromium
bun run test
```

## Deploy

GitHub Actions runs the checks and browser tests against a fresh Postgres database. A passing push to `main` deploys to Netlify when `NETLIFY_SITE_ID` and the `NETLIFY_AUTH_TOKEN` secret are configured. Set `DATABASE_URL` on Netlify for functions.
