/* GET /api/shop-setup → zet het schema in de testdatabase en geeft de case
 * een testvoorraad als er nog nooit voorraad is ingeboekt.
 *
 * Alleen in de testomgeving (requireShop). Mag vaker draaien: het schema is
 * IF NOT EXISTS / ON CONFLICT en de testvoorraad komt er maar één keer in.
 */

import { requireShop, sendJson } from './_shop.js'
import { getSql } from './_db.js'
import { schemaStatements } from './_schema.js'

export default async function handler(req, res) {
  if (!requireShop(res)) return
  const sql = getSql()
  try {
    const statements = schemaStatements()
    for (const statement of statements) await sql.query(statement)

    await sql`
      INSERT INTO stock_movements (product, delta, reason, note, created_by)
      SELECT 'elan-case-12', 50, 'inkoop', 'Testvoorraad', 'shop-setup'
      WHERE NOT EXISTS (SELECT 1 FROM stock_movements)`

    const stock = await sql`
      SELECT p.slug, p.sold_online, COALESCE(SUM(m.delta), 0)::int AS stock
      FROM products p LEFT JOIN stock_movements m ON m.product = p.slug
      GROUP BY p.slug, p.sold_online ORDER BY p.slug`

    sendJson(res, 200, { ok: true, statements: statements.length, stock })
  } catch (err) {
    sendJson(res, 500, { ok: false, error: String(err?.message || err).slice(0, 300) })
  }
}
