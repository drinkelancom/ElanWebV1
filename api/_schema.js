/* Databaseschema van de webshop, als module zodat zowel het setup-endpoint
 * (api/shop-setup.js) als het lokale script (scripts/db-setup.mjs) het
 * gebruiken. Alles is IF NOT EXISTS / ON CONFLICT: opnieuw draaien kan geen
 * kwaad. Wijzig je een tabel later, voeg dan een ALTER ... IF NOT EXISTS toe
 * onderaan, nooit een DROP.
 */

export const SCHEMA_SQL = `
-- Database van de ÉLAN-webshop (Postgres).
-- Opnieuw draaien kan geen kwaad: alles is IF NOT EXISTS / ON CONFLICT.
-- Bedragen staan in centen (integer), nooit als kommagetal.
-- Geen puntkomma's binnen een statement: scripts/db-setup.mjs splitst erop.

CREATE TABLE IF NOT EXISTS products (
  slug                text PRIMARY KEY,
  sku                 text UNIQUE NOT NULL,
  name                text NOT NULL,
  price_cents         integer,
  compare_cents       integer,
  vat_rate            numeric(4,2) NOT NULL DEFAULT 9,
  sold_online         boolean NOT NULL DEFAULT false,
  active              boolean NOT NULL DEFAULT false,
  weight_grams        integer,
  low_stock_threshold integer NOT NULL DEFAULT 0,
  created_at          timestamptz NOT NULL DEFAULT now()
);

-- Voorraad = som van alle mutaties. Partij en THT per inkoop, zodat een
-- terugroepactie terug te herleiden is naar bestellingen.
CREATE TABLE IF NOT EXISTS stock_movements (
  id          bigserial PRIMARY KEY,
  product     text NOT NULL REFERENCES products(slug),
  delta       integer NOT NULL,
  reason      text NOT NULL CHECK (reason IN ('inkoop', 'verkoop', 'correctie', 'retour')),
  order_id    bigint,
  lot         text,
  best_before date,
  note        text,
  created_by  text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS customers (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email       text UNIQUE NOT NULL CHECK (email = lower(email)),
  first_name  text,
  last_name   text,
  phone       text,
  newsletter  boolean NOT NULL DEFAULT false,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE SEQUENCE IF NOT EXISTS order_number_seq START 1001;

-- Alleen Nederland: ship_country staat vast op NL.
CREATE TABLE IF NOT EXISTS orders (
  id                  bigserial PRIMARY KEY,
  number              integer UNIQUE NOT NULL DEFAULT nextval('order_number_seq'),
  customer_id         uuid REFERENCES customers(id),
  status              text NOT NULL DEFAULT 'open'
                      CHECK (status IN ('open', 'betaald', 'ingepakt', 'verzonden', 'geleverd', 'geannuleerd', 'terugbetaald')),
  delivery_method     text NOT NULL CHECK (delivery_method IN ('bezorgen', 'ophalen')),
  ship_name           text,
  ship_street         text,
  ship_house_number   text,
  ship_house_addition text,
  ship_postcode       text,
  ship_city           text,
  ship_country        text NOT NULL DEFAULT 'NL' CHECK (ship_country = 'NL'),
  subtotal_cents      integer NOT NULL,
  shipping_cents      integer NOT NULL DEFAULT 0,
  discount_cents      integer NOT NULL DEFAULT 0,
  total_cents         integer NOT NULL,
  vat_cents           integer NOT NULL,
  discount_code       text,
  test_mode           boolean NOT NULL DEFAULT true,
  note                text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  paid_at             timestamptz
);

CREATE TABLE IF NOT EXISTS order_items (
  id               bigserial PRIMARY KEY,
  order_id         bigint NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product          text NOT NULL REFERENCES products(slug),
  sku              text NOT NULL,
  name             text NOT NULL,
  unit_price_cents integer NOT NULL,
  quantity         integer NOT NULL CHECK (quantity > 0),
  vat_rate         numeric(4,2) NOT NULL,
  line_total_cents integer NOT NULL
);

-- Tijdlijn per bestelling (zoals in het beheer-scherm).
CREATE TABLE IF NOT EXISTS order_events (
  id          bigserial PRIMARY KEY,
  order_id    bigint NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  type        text NOT NULL,
  message     text NOT NULL,
  created_by  text,
  created_at  timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS payments (
  id            bigserial PRIMARY KEY,
  order_id      bigint NOT NULL REFERENCES orders(id),
  provider      text NOT NULL,
  provider_ref  text UNIQUE NOT NULL,
  method        text,
  status        text NOT NULL,
  amount_cents  integer NOT NULL,
  test_mode     boolean NOT NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- Doorlopende nummers per jaar, nooit achteraf aanpassen; correctie = creditnota.
CREATE TABLE IF NOT EXISTS invoices (
  id           bigserial PRIMARY KEY,
  order_id     bigint NOT NULL REFERENCES orders(id),
  kind         text NOT NULL CHECK (kind IN ('factuur', 'creditnota')),
  year         integer NOT NULL,
  seq          integer NOT NULL,
  number       text UNIQUE NOT NULL,
  total_cents  integer NOT NULL,
  vat_cents    integer NOT NULL,
  pdf_path     text,
  issued_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (year, seq)
);

CREATE TABLE IF NOT EXISTS shipments (
  id             bigserial PRIMARY KEY,
  order_id       bigint NOT NULL REFERENCES orders(id),
  carrier        text,
  tracking_code  text,
  tracking_url   text,
  label_url      text,
  status         text NOT NULL DEFAULT 'aangemaakt',
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS discount_codes (
  code         text PRIMARY KEY CHECK (code = upper(code)),
  kind         text NOT NULL CHECK (kind IN ('percentage', 'bedrag')),
  value        integer NOT NULL CHECK (value > 0),
  valid_until  date,
  max_uses     integer,
  used         integer NOT NULL DEFAULT 0,
  active       boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS admin_users (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email          text UNIQUE NOT NULL CHECK (email = lower(email)),
  name           text NOT NULL,
  password_hash  text,
  created_at     timestamptz NOT NULL DEFAULT now()
);

-- Producten. Online alleen de case; het losse pak blijft in de winkels.
-- Gewicht van de case en prijs van de 1 L zijn nog niet bekend.
INSERT INTO products (slug, sku, name, price_cents, compare_cents, sold_online, active, low_stock_threshold) VALUES
  ('elan-case-12', 'ELAN-CASE-12', 'Voordeelcase, 12× 500 ml', 2995, 3540, true,  true,  20),
  ('elan-500',     'ELAN-500',     'ÉLAN 500 ml',                295, NULL, false, true,  0),
  ('elan-abo',     'ELAN-ABO',     'ÉLAN Abonnement',           2795, NULL, false, false, 0),
  ('elan-1l',      'ELAN-1L',      'ÉLAN 1 liter',              NULL, NULL, false, false, 0)
ON CONFLICT (slug) DO NOTHING;

-- Fase 2: beheer-login. Sessies staan in de database (alleen de hash van het
-- token), zodat er geen extra geheime sleutel nodig is. Na 5 foute pogingen
-- gaat een account 15 minuten op slot.
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS active boolean NOT NULL DEFAULT true;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS failed_logins integer NOT NULL DEFAULT 0;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS locked_until timestamptz;
ALTER TABLE admin_users ADD COLUMN IF NOT EXISTS last_login_at timestamptz;

CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash  text PRIMARY KEY,
  user_id     uuid NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  expires_at  timestamptz NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

-- Kortingscodes. Soort: percentage (value = hele procenten), bedrag (value =
-- centen) of verzending (gratis verzending, value = 0). Hoe vaak een code is
-- gebruikt volgt uit de bestellingen zelf (orders.discount_code), dus een
-- geannuleerde bestelling geeft de code weer vrij.
ALTER TABLE discount_codes DROP CONSTRAINT IF EXISTS discount_codes_kind_check;
ALTER TABLE discount_codes ADD CONSTRAINT discount_codes_kind_check CHECK (kind IN ('percentage', 'bedrag', 'verzending'));
ALTER TABLE discount_codes DROP CONSTRAINT IF EXISTS discount_codes_value_check;
ALTER TABLE discount_codes ADD CONSTRAINT discount_codes_value_check CHECK (value >= 0);
ALTER TABLE discount_codes ADD COLUMN IF NOT EXISTS description text;
ALTER TABLE discount_codes ADD COLUMN IF NOT EXISTS valid_from date;
ALTER TABLE discount_codes ADD COLUMN IF NOT EXISTS min_order_cents integer NOT NULL DEFAULT 0;
ALTER TABLE discount_codes ADD COLUMN IF NOT EXISTS once_per_customer boolean NOT NULL DEFAULT true;
ALTER TABLE discount_codes ADD COLUMN IF NOT EXISTS first_order_only boolean NOT NULL DEFAULT false;
ALTER TABLE discount_codes ADD COLUMN IF NOT EXISTS created_by text;
ALTER TABLE discount_codes ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX IF NOT EXISTS orders_discount_idx ON orders (discount_code) WHERE discount_code IS NOT NULL;

-- Abonnementen. Elke levering wordt een gewone bestelling (orders.subscription_id).
-- Prijs staat vast op het moment van afsluiten. Status: nieuw (eerste betaling
-- loopt), actief, gepauzeerd, opgezegd, mislukt (eerste betaling niet gelukt).
-- manage_token is de geheime sleutel in de link naar "Mijn abonnement".
CREATE TABLE IF NOT EXISTS subscriptions (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  customer_id         uuid NOT NULL REFERENCES customers(id),
  product             text NOT NULL REFERENCES products(slug),
  quantity            integer NOT NULL DEFAULT 1 CHECK (quantity > 0),
  frequency           text NOT NULL CHECK (frequency IN ('week', 'maand')),
  price_cents         integer NOT NULL,
  status              text NOT NULL DEFAULT 'nieuw'
                      CHECK (status IN ('nieuw', 'actief', 'gepauzeerd', 'opgezegd', 'mislukt')),
  next_delivery       date,
  ship_name           text,
  ship_street         text,
  ship_house_number   text,
  ship_house_addition text,
  ship_postcode       text,
  ship_city           text,
  provider            text NOT NULL DEFAULT 'nep',
  mandate_ref         text,
  manage_token        text UNIQUE NOT NULL,
  test_mode           boolean NOT NULL DEFAULT true,
  created_at          timestamptz NOT NULL DEFAULT now(),
  started_at          timestamptz,
  paused_at           timestamptz,
  canceled_at         timestamptz,
  cancel_reason       text
);

CREATE TABLE IF NOT EXISTS subscription_events (
  id               bigserial PRIMARY KEY,
  subscription_id  uuid NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  type             text NOT NULL,
  message          text NOT NULL,
  created_by       text,
  created_at       timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE orders ADD COLUMN IF NOT EXISTS subscription_id uuid REFERENCES subscriptions(id);
CREATE INDEX IF NOT EXISTS orders_subscription_idx ON orders (subscription_id) WHERE subscription_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS subscriptions_due_idx ON subscriptions (next_delivery) WHERE status = 'actief';

CREATE INDEX IF NOT EXISTS orders_status_idx ON orders (status);
CREATE INDEX IF NOT EXISTS orders_created_idx ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS stock_movements_product_idx ON stock_movements (product);
`

/* De Neon-driver neemt één statement per keer: commentaar weg, splitsen op ';'.
   Daarom staan er geen puntkomma's binnen een statement. */
export function schemaStatements() {
  return SCHEMA_SQL
    .split('\n')
    .filter((line) => !line.trim().startsWith('--'))
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean)
}
