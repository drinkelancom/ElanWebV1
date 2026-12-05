/* Zet het schema uit db/schema.sql in de testdatabase.
 *
 *   DATABASE_URL='postgres://…' npm run db:setup
 *
 * Mag vaker draaien: alles is IF NOT EXISTS / ON CONFLICT. De Neon-driver
 * neemt één statement per keer, dus het bestand wordt op ';' gesplitst.
 */

import { readFile } from 'node:fs/promises'
import { neon } from '@neondatabase/serverless'

const url = process.env.DATABASE_URL
if (!url) {
  console.error('DATABASE_URL ontbreekt. Haal hem uit Vercel (Storage → database → .env.local).')
  process.exit(1)
}

const sql = neon(url)
const schema = await readFile(new URL('../db/schema.sql', import.meta.url), 'utf8')
const statements = schema
  .split('\n')
  .filter((line) => !line.trim().startsWith('--'))
  .join('\n')
  .split(';')
  .map((s) => s.trim())
  .filter(Boolean)

console.log(`Database: ${new URL(url).host}`)
for (const statement of statements) {
  await sql.query(statement)
  console.log('✓', statement.split('\n')[0].slice(0, 70))
}

const products = await sql`SELECT slug, sold_online, active FROM products ORDER BY slug`
console.table(products)
