/* Verbinding met de Postgres-database van de webshop (Neon).
 *
 * Los van de Blob-opslag van de reviews (_store.js). De HTTP-driver van Neon
 * past bij serverless functies: geen open verbinding tussen aanvragen.
 */

import { neon } from '@neondatabase/serverless'

let sql

export function getSql() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL ontbreekt')
  sql ??= neon(process.env.DATABASE_URL)
  return sql
}
