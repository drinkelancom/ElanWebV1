/* Inloggen voor het beheer.
 *
 * Wachtwoorden: scrypt met een eigen salt per account. Sessies: een
 * willekeurig token in een HttpOnly-cookie; in de database staat alleen de
 * SHA-256 ervan. 14 dagen geldig.
 *
 * Een eerste account aanmaken kan alleen met ADMIN_SETUP_KEY (zelfgekozen,
 * in Vercel op Preview). Daarna kun je die sleutel weer weghalen.
 */

import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const scrypt = promisify(scryptCb)
const COOKIE = 'elan_beheer'
const SESSION_DAYS = 14
export const MAX_FAILED = 5
export const LOCK_MINUTES = 15

export async function hashPassword(password) {
  const salt = randomBytes(16)
  const key = await scrypt(password, salt, 64)
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`
}

export async function verifyPassword(password, stored) {
  const [kind, salt, hash] = String(stored || '').split('$')
  if (kind !== 'scrypt' || !salt || !hash) return false
  const expected = Buffer.from(hash, 'base64')
  const key = await scrypt(password, Buffer.from(salt, 'base64'), expected.length)
  return timingSafeEqual(key, expected)
}

export const sha256 = (s) => createHash('sha256').update(String(s)).digest('hex')

export function sameSecret(a, b) {
  return timingSafeEqual(Buffer.from(sha256(a), 'hex'), Buffer.from(sha256(b), 'hex'))
}

export function newSessionToken() {
  return randomBytes(32).toString('base64url')
}

export function sessionCookie(token) {
  const maxAge = SESSION_DAYS * 24 * 60 * 60
  return `${COOKIE}=${token}; Path=/api/beheer; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`
}

export function clearCookie() {
  return `${COOKIE}=; Path=/api/beheer; HttpOnly; Secure; SameSite=Strict; Max-Age=0`
}

export function sessionDays() {
  return SESSION_DAYS
}

export function tokenFromRequest(req) {
  const header = req.headers?.cookie || ''
  const match = header.split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))
  return match ? match.slice(COOKIE.length + 1) : null
}

/* Geeft de ingelogde beheerder terug, of null. */
export async function currentAdmin(sql, req) {
  const token = tokenFromRequest(req)
  if (!token) return null
  const [row] = await sql`
    SELECT u.id, u.name, u.email
    FROM admin_sessions s JOIN admin_users u ON u.id = s.user_id
    WHERE s.token_hash = ${sha256(token)} AND s.expires_at > now() AND u.active`
  return row || null
}
