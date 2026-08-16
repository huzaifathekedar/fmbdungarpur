/**
 * PIN based authentication helpers (no SMS / OTP, no recurring cost).
 * PINs are stored only as PBKDF2-SHA256 hashes with a random per-account salt.
 */

// Workers' WebCrypto caps PBKDF2 at 100k iterations.
const PBKDF2_ITERATIONS = 100_000;
const MAX_ITERATIONS = 100_000;

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function derive(pin: string, saltHex: string, iterations: number): Promise<string> {
  const salt = Uint8Array.from(saltHex.match(/.{2}/g) ?? [], (h) => parseInt(h, 16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(pin), "PBKDF2", false, [
    "deriveBits",
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", salt, iterations: Math.min(iterations, MAX_ITERATIONS), hash: "SHA-256" },
    key,
    256,
  );
  return toHex(bits);
}

/** Returns a self-describing hash string: pbkdf2$<iterations>$<salt>$<hash> */
export async function hashPin(pin: string): Promise<string> {
  const salt = toHex(crypto.getRandomValues(new Uint8Array(16)).buffer);
  const hash = await derive(pin, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${salt}$${hash}`;
}

export async function verifyPin(pin: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const [scheme, iterations, salt, hash] = stored.split("$");
  if (scheme !== "pbkdf2" || !iterations || !salt || !hash) return false;
  const candidate = await derive(pin, salt, Number(iterations));
  if (candidate.length !== hash.length) return false;
  let diff = 0;
  for (let i = 0; i < hash.length; i += 1) diff |= candidate.charCodeAt(i) ^ hash.charCodeAt(i);
  return diff === 0;
}

/** Mobile numbers granted committee (admin) access. */
export const ADMIN_MOBILES = ["9999900000"];

export function syntheticEmail(mobile: string): string {
  return `m${mobile}@fmb-dungarpur.app`;
}

export const MAX_FAILED_ATTEMPTS = 5;
export const LOCK_MINUTES = 15;
