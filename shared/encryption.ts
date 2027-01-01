import CryptoJS from "crypto-js";

/**
 * Encryption utility for end-to-end encryption.
 *
 * New ciphertexts use an authenticated format:
 *   v2.<saltHex>.<ivHex>.<ciphertextBase64>.<hmacHex>
 * Separate encryption/MAC keys are derived from the supplied key with
 * HMAC-SHA256 (HKDF-style; the key is expected to be high-entropy, e.g.
 * from generateKey() — derive password keys with deriveKeyFromPassword
 * first), AES-256-CBC encrypts, and HMAC-SHA256 over
 * salt|iv|ciphertext is verified before decrypting — so decrypting with
 * the wrong key (or tampered ciphertext) throws instead of returning
 * garbage/empty text.
 *
 * Legacy CryptoJS passphrase ciphertexts (no "v2." prefix) are still
 * decrypted for backward compatibility; those have no authentication, so
 * an empty result is treated as a failure.
 */

const V2_PREFIX = "v2.";

function deriveKeys(key: string, salt: CryptoJS.lib.WordArray) {
  const saltHex = salt.toString();
  const encKey = CryptoJS.HmacSHA256(`enc:${saltHex}`, key);
  const macKey = CryptoJS.HmacSHA256(`mac:${saltHex}`, key);
  return { encKey, macKey };
}

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export class EncryptionService {
  /**
   * Generate a random encryption key
   */
  static generateKey(): string {
    return CryptoJS.lib.WordArray.random(32).toString();
  }

  /**
   * Encrypt a message with a given key (authenticated v2 format)
   */
  static encrypt(message: string, key: string): string {
    try {
      const salt = CryptoJS.lib.WordArray.random(16);
      const iv = CryptoJS.lib.WordArray.random(16);
      const { encKey, macKey } = deriveKeys(key, salt);
      const ciphertext = CryptoJS.AES.encrypt(message, encKey, {
        iv,
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7,
      }).ciphertext.toString(CryptoJS.enc.Base64);
      const payload = `${salt.toString()}.${iv.toString()}.${ciphertext}`;
      const mac = CryptoJS.HmacSHA256(payload, macKey).toString();
      return `${V2_PREFIX}${payload}.${mac}`;
    } catch (error) {
      console.error("Encryption failed:", error);
      throw new Error("এনক্রিপশন ব্যর্থ / Encryption failed");
    }
  }

  /**
   * Decrypt a message with a given key.
   * Throws on wrong key or tampered ciphertext.
   */
  static decrypt(encryptedMessage: string, key: string): string {
    try {
      if (!encryptedMessage.startsWith(V2_PREFIX)) {
        // Legacy unauthenticated format.
        const message = CryptoJS.AES.decrypt(encryptedMessage, key).toString(
          CryptoJS.enc.Utf8
        );
        if (!message) {
          throw new Error("Decryption failed: wrong key or corrupted data");
        }
        return message;
      }

      const parts = encryptedMessage.slice(V2_PREFIX.length).split(".");
      if (parts.length !== 4) {
        throw new Error("Decryption failed: malformed ciphertext");
      }
      const [saltHex, ivHex, ciphertext, mac] = parts;
      const salt = CryptoJS.enc.Hex.parse(saltHex);
      const iv = CryptoJS.enc.Hex.parse(ivHex);
      const { encKey, macKey } = deriveKeys(key, salt);
      const payload = `${saltHex}.${ivHex}.${ciphertext}`;
      const expectedMac = CryptoJS.HmacSHA256(payload, macKey).toString();
      if (!timingSafeEqual(mac, expectedMac)) {
        throw new Error("Decryption failed: wrong key or corrupted data");
      }
      const decrypted = CryptoJS.AES.decrypt(
        CryptoJS.lib.CipherParams.create({
          ciphertext: CryptoJS.enc.Base64.parse(ciphertext),
        }),
        encKey,
        { iv, mode: CryptoJS.mode.CBC, padding: CryptoJS.pad.Pkcs7 }
      );
      return decrypted.toString(CryptoJS.enc.Utf8);
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("Decryption failed")) {
        throw new Error("ডিক্রিপশন ব্যর্থ / Decryption failed");
      }
      console.error("Decryption failed:", error);
      throw new Error("ডিক্রিপশন ব্যর্থ / Decryption failed");
    }
  }

  /**
   * Generate SHA-256 hash
   */
  static hash(message: string): string {
    return CryptoJS.SHA256(message).toString();
  }

  /**
   * Generate HMAC-SHA256
   */
  static hmac(message: string, key: string): string {
    return CryptoJS.HmacSHA256(message, key).toString();
  }

  /**
   * Verify HMAC-SHA256 (constant-time comparison)
   */
  static verifyHmac(message: string, key: string, signature: string): boolean {
    const computed = this.hmac(message, key);
    return timingSafeEqual(computed, signature);
  }

  /**
   * Encrypt message for a conversation
   */
  static encryptMessage(message: string, conversationKey: string): {
    encrypted: string;
    timestamp: number;
  } {
    return {
      encrypted: this.encrypt(message, conversationKey),
      timestamp: Date.now(),
    };
  }

  /**
   * Decrypt message from a conversation
   */
  static decryptMessage(
    encryptedData: { encrypted: string; timestamp: number },
    conversationKey: string
  ): string {
    return this.decrypt(encryptedData.encrypted, conversationKey);
  }
}

/**
 * Generate a conversation encryption key
 * This should be shared securely between participants
 */
export function generateConversationKey(): string {
  return EncryptionService.generateKey();
}

/**
 * Derive a key from a password using PBKDF2
 */
export function deriveKeyFromPassword(password: string, salt: string): string {
  const key = CryptoJS.PBKDF2(password, salt, {
    keySize: 256 / 32,
    iterations: 100000,
  });
  return key.toString();
}
