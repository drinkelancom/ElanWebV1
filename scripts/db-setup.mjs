/* Zet het schema (api/_schema.js) in een database.
 *
 *   DATABASE_URL='postgres://…' npm run db:setup
 *
 * Op de preview kan het ook zonder lokale sleutel: open /api/shop-setup.
 */

import { neon } from '@neondatabase/serverless'
import { schemaStatements } from '../api/_schema.js'

const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL ontbreekt.')
  process.exit(1)
}

const sql = neon(url)
console.log(`Database: ${new URL(url).host}`)
for (const statement of schemaStatements()) {
  await sql.query(statement)
  console.log('✓', statement.split('\n')[0].slice(0, 70))
}
console.table(await sql`SELECT slug, sold_online, active FROM products ORDER BY slug`)
