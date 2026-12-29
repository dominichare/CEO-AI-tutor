import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes, timingSafeEqual } from 'node:crypto'

const keyFor = (secret: string, purpose: string) => Buffer.from(hkdfSync('sha256', secret, 'ceo-ai-tutor', purpose, 32))

/** Encrypts a value for storage (AES-256-GCM). Used for the YouTube token and upload address. */
export function seal(plain: string, secret: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', keyFor(secret, 'seal'), iv)
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url')
}

export function unseal(sealed: string, secret: string) {
  const raw = Buffer.from(sealed, 'base64url')
  const decipher = createDecipheriv('aes-256-gcm', keyFor(secret, 'seal'), raw.subarray(0, 12))
  decipher.setAuthTag(raw.subarray(12, 28))
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString('utf8')
}

/** One-way, and different every day, so visits can't be joined up across days. */
export function visitorDay(ip: string, agent: string, secret: string, now = new Date()) {
  const day = now.toISOString().slice(0, 10)
  return createHmac('sha256', keyFor(secret, `visitor:${day}`)).update(`${ip}|${agent}`).digest('base64url').slice(0, 22)
}

export function sameSecret(a: string, b: string) {
  const x = createHmac('sha256', 'compare').update(a).digest()
  const y = createHmac('sha256', 'compare').update(b).digest()
  return timingSafeEqual(x, y)
}
