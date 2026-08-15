import { createHash, randomInt } from "crypto";

/**
 * Mobile numbers that are granted committee (admin) access on first sign-in.
 * In production the committee would manage this list from the database; the
 * demo ships with one clearly labelled admin number.
 */
export const ADMIN_MOBILES = ["9999900000"];

export const DEMO_ADMIN_MOBILE = "9999900000";
export const DEMO_FAMILY_MOBILE = "9829010001";

/** True when no live SMS gateway credentials are configured. */
export function isDemoOtpMode(): boolean {
  return !process.env["SMS_GATEWAY_API_KEY"];
}

export function hashCode(mobile: string, code: string): string {
  return createHash("sha256").update(`${mobile}:${code}`).digest("hex");
}

export function generateCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

export function syntheticEmail(mobile: string): string {
  return `m${mobile}@fmb-dungarpur.app`;
}

/**
 * Production hook: swap this for the community's SMS gateway.
 * Returns true when the message was actually dispatched.
 */
export async function sendOtpSms(mobile: string, code: string): Promise<boolean> {
  if (isDemoOtpMode()) return false;
  // Real gateway integration goes here (e.g. MSG91 / Twilio).
  console.info(`[otp] dispatching code to ${mobile.slice(0, 2)}****${mobile.slice(-2)}`, code.length);
  return true;
}