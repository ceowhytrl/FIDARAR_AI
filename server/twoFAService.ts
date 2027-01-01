/**
 * Two-Factor Authentication (2FA) Service
 * Handles TOTP (Time-based One-Time Password) generation and verification
 */

import { createHash, randomBytes, timingSafeEqual } from "crypto";

// speakeasy and qrcode ship no TypeScript declarations and @types packages
// are not installed, so wrap them in minimal typed interfaces instead of
// letting implicit-any leak through the service.
// @ts-expect-error -- no type declarations available for speakeasy
import speakeasyImport from "speakeasy";
// @ts-expect-error -- no type declarations available for qrcode
import QRCodeImport from "qrcode";

interface SpeakeasyLike {
  generateSecret(options: {
    name: string;
    issuer: string;
    length: number;
  }): { base32: string; otpauth_url?: string };
  totp: {
    (options: { secret: string; encoding: string }): string;
    verify(options: {
      secret: string;
      encoding: string;
      token: string;
      window: number;
    }): boolean;
  };
}

interface QRCodeLike {
  toDataURL(text: string): Promise<string>;
}

const speakeasy = speakeasyImport as SpeakeasyLike;
const QRCode = QRCodeImport as QRCodeLike;

interface TOTPSecret {
  secret: string;
  qrCode: string;
  backupCodes: string[];
}

interface VerificationResult {
  isValid: boolean;
  message: string;
}

/**
 * Generate a new TOTP secret and QR code for 2FA setup
 */
export async function generateTOTPSecret(userEmail: string, appName: string = "FIDARAR AI"): Promise<TOTPSecret> {
  try {
    // Generate secret
    const secret = speakeasy.generateSecret({
      name: `${appName} (${userEmail})`,
      issuer: appName,
      length: 32,
    });

    if (!secret.otpauth_url) {
      throw new Error("Failed to generate TOTP secret");
    }

    // Generate QR code
    const qrCode = await QRCode.toDataURL(secret.otpauth_url);

    // Generate backup codes (10 codes)
    const backupCodes = generateBackupCodes(10);

    return {
      secret: secret.base32,
      qrCode,
      backupCodes,
    };
  } catch (error) {
    console.error("Error generating TOTP secret:", error);
    throw new Error("Failed to generate 2FA secret");
  }
}

/**
 * Verify TOTP code
 */
export function verifyTOTPCode(secret: string, token: string, window: number = 2): VerificationResult {
  try {
    const isValid = speakeasy.totp.verify({
      secret,
      encoding: "base32",
      token,
      window,
    });

    return {
      isValid: Boolean(isValid),
      message: isValid ? "2FA code is valid" : "Invalid 2FA code",
    };
  } catch (error) {
    console.error("Error verifying TOTP code:", error);
    return {
      isValid: false,
      message: "Error verifying 2FA code",
    };
  }
}

/**
 * Verify backup code
 */
export function hashBackupCode(code: string): string {
  return createHash("sha256").update(code.trim().toUpperCase()).digest("hex");
}

export function verifyBackupCode(backupCodes: string[], code: string): { isValid: boolean; remainingCodes: string[] } {
  // Stored codes are SHA-256 hashes (see encryptBackupCodes); also accept
  // legacy plaintext entries so older setups keep working until re-setup.
  const hashed = hashBackupCode(code);
  const index = backupCodes.findIndex((stored) => {
    const candidate = stored.length === hashed.length ? hashed : code;
    const a = Buffer.from(stored);
    const b = Buffer.from(candidate);
    return a.length === b.length && timingSafeEqual(a, b);
  });

  if (index === -1) {
    return {
      isValid: false,
      remainingCodes: backupCodes,
    };
  }

  // Remove used backup code
  const remainingCodes = backupCodes.filter((_, i) => i !== index);

  return {
    isValid: true,
    remainingCodes,
  };
}

/**
 * Generate backup codes
 */
export function generateBackupCodes(count: number = 10): string[] {
  const codes: string[] = [];

  for (let i = 0; i < count; i++) {
    // 8-character alphanumeric codes from a CSPRNG (not Math.random).
    codes.push(randomBytes(6).toString("hex").toUpperCase().slice(0, 8));
  }

  return codes;
}

/**
 * Encrypt backup codes for storage (basic implementation)
 * In production, use a proper encryption library
 */
export function encryptBackupCodes(codes: string[]): string {
  // Backup codes are stored as SHA-256 hashes, never in plaintext, so a
  // database leak does not reveal usable codes. (Name kept for callers.)
  return JSON.stringify(codes.map(hashBackupCode));
}

/**
 * Decrypt backup codes from storage
 */
export function decryptBackupCodes(encrypted: string): string[] {
  try {
    const parsed: unknown = JSON.parse(encrypted);
    return Array.isArray(parsed)
      ? parsed.filter((c): c is string => typeof c === "string")
      : [];
  } catch {
    return [];
  }
}

/**
 * Generate current TOTP code (for testing purposes)
 */
export function generateCurrentTOTPCode(secret: string): string {
  try {
    const code = speakeasy.totp({
      secret,
      encoding: "base32",
    });
    return code;
  } catch (error) {
    console.error("Error generating TOTP code:", error);
    return "";
  }
}
