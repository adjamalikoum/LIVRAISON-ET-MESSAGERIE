import { randomBytes, randomInt } from "node:crypto";

const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function randomCode(length: number): string {
  let result = "";
  for (let i = 0; i < length; i += 1) {
    result += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  }
  return result;
}

export function generateTrackingCode(): string {
  return `ASL-${randomCode(4)}-${randomCode(4)}`;
}

export function generateAccessToken(trackingCode: string): string {
  return `tk_${trackingCode.replace(/-/g, "").toLowerCase()}`;
}

export function generateConfirmationCode(): string {
  return String(randomInt(1000, 10000));
}

export function randomFileName(originalName: string): string {
  const extension = originalName.includes(".")
    ? originalName.slice(originalName.lastIndexOf(".")).toLowerCase()
    : "";
  return `${Date.now()}-${randomBytes(8).toString("hex")}${extension}`;
}
