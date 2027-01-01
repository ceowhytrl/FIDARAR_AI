import { describe, it, expect } from "vitest";
import { twoFARouter } from "./twoFARouter.js";
import {
  generateTOTPSecret,
  generateCurrentTOTPCode,
  verifyTOTPCode,
  verifyBackupCode,
  encryptBackupCodes,
  decryptBackupCodes,
} from "./twoFAService.js";

describe("twoFARouter", () => {
  it("exposes a caller factory", () => {
    expect(twoFARouter.createCaller).toBeDefined();
  });
});

describe("twoFAService", () => {
  it("generates a secret, QR code and backup codes", async () => {
    const result = await generateTOTPSecret("user@example.com");
    expect(result.secret.length).toBeGreaterThan(0);
    expect(result.qrCode).toMatch(/^data:image\//);
    expect(result.backupCodes).toHaveLength(10);
    expect(new Set(result.backupCodes).size).toBe(10);
  });

  it("verifies a current TOTP code and rejects a wrong one", async () => {
    const { secret } = await generateTOTPSecret("user@example.com");
    const code = generateCurrentTOTPCode(secret);
    expect(code).toMatch(/^\d{6}$/);
    expect(verifyTOTPCode(secret, code).isValid).toBe(true);
    const wrong = code === "000000" ? "111111" : "000000";
    expect(verifyTOTPCode(secret, wrong).isValid).toBe(false);
  });

  it("stores backup codes hashed and consumes them once", () => {
    const codes = ["ABCD1234", "EFGH5678"];
    const stored = decryptBackupCodes(encryptBackupCodes(codes));
    // Stored values are hashes, never the plaintext codes.
    expect(stored).not.toContain("ABCD1234");
    expect(stored[0]).toMatch(/^[a-f0-9]{64}$/);

    const first = verifyBackupCode(stored, "ABCD1234");
    expect(first.isValid).toBe(true);
    expect(first.remainingCodes).toHaveLength(1);

    const reuse = verifyBackupCode(first.remainingCodes, "ABCD1234");
    expect(reuse.isValid).toBe(false);
  });
});
