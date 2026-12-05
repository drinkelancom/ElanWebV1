# Webshop: testomgeving (fase 0)

Al het shopwerk staat op de branch `webshop`. Vercel maakt daar een eigen
preview-URL van. Op www.drinkelan.com (branch `main`) verandert niets.

## Veiligheid

Drie lagen zorgen ervoor dat er niets live gaat:

1. **Aparte branch.** `webshop` wordt niet samengevoegd met `main` tot jullie
   besluiten live te gaan.
2. **Wachtwoord.** `middleware.js` vraagt op de preview een wachtwoord
   (`SHOP_PREVIEW_PASSWORD`). Productie laat hij altijd ongemoeid.
3. **Schakelaar.** De shop-endpoints werken alleen met `SHOP_ENABLED=true`
   en nooit in productie. Zolang er geen betaalprovider gekozen is, gebruikt
   de shop een nagebootste betaalpagina: je kiest zelf "gelukt" of "mislukt".
   Een echte provider accepteert later alleen een **test**sleutel.

## Eenmalig instellen in Vercel

In het project → Settings → Environment Variables. Zet alles op
**Preview** en kies bij "Git branch" **webshop**:

| Variabele | Waarde |
|---|---|
| `SHOP_ENABLED` | `true` |
| `VITE_SHOP_ENABLED` | `true` (toont de testbalk) |
| `SHOP_PREVIEW_PASSWORD` | zelfgekozen wachtwoord. **Uitzondering:** zet deze op Preview voor *alle* branches, zodat ook andere previews achter het wachtwoord blijven als Vercel-login uit staat (stap 3) |
| `PAYMENT_PROVIDER` | niet nodig zolang er geen keuze is (dan: nagebootste betaling) |
| `DATABASE_URL` | komt vanzelf bij stap 2 hieronder |

1. **Betaalprovider.** Nog niet nodig. Na de keuze (Mollie, Stripe, …) komt
   hier de testsleutel bij.
2. **Database.** Vercel → Storage → Create → Neon (gratis plan). Koppel hem
   alleen aan de omgeving **Preview**. Vercel zet dan `DATABASE_URL`.
   Daarna lokaal één keer:
   `DATABASE_URL='…' npm run db:setup`
3. **Wachtwoord in plaats van Vercel-login.** Previews vragen standaard om
   een Vercel-login, en Bryan en Isabel hebben geen Vercel-account. Zet in
   Settings → Deployment Protection de "Vercel Authentication" uit. Het
   eigen wachtwoord uit `middleware.js` beschermt de preview dan.
4. **Opnieuw deployen.** Deploy de preview van `webshop` opnieuw, zodat de
   variabelen meedoen.

## Controleren

Open `<preview-url>/api/shop-status`. Als alles goed staat, zie je
`"ready": true`, de database met `elan-case-12` als enige online product,
en als betaling `nep` (nagebootst).
