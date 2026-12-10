import crypto from 'node:crypto';

const ENC_PREFIX = 'enc:v1:';

function getEncryptionSecret(explicitSecret?: string): string {
  return (
    explicitSecret ||
    process.env.AI_KEY_SECRET ||
    process.env.JWT_SECRET ||
    'zhangfan-kitchen-dev-secret-2026'
  );
}

function deriveKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(secret, 'utf8').digest();
}

export function isEncryptedSecret(value: string): boolean {
  return value.startsWith(ENC_PREFIX);
}

export function encryptSecret(plainText: string, explicitSecret?: string): string {
  const clean = plainText.trim();
  if (!clean) return '';
  if (isEncryptedSecret(clean)) return clean;

  const key = deriveKey(getEncryptionSecret(explicitSecret));
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${ENC_PREFIX}${iv.toString('base64')}:${tag.toString('base64')}:${encrypted.toString('base64')}`;
}

export function decryptSecret(stored: string, explicitSecret?: string): string {
  const clean = stored.trim();
  if (!clean) return '';
  if (!isEncryptedSecret(clean)) {
    // 向后兼容尚未加密的历史明文配置
    return clean;
  }

  const parts = clean.slice(ENC_PREFIX.length).split(':');
  if (parts.length !== 3) return '';
  const [ivB64, tagB64, dataB64] = parts;
  if (!ivB64 || !tagB64 || !dataB64) return '';

  try {
    const key = deriveKey(getEncryptionSecret(explicitSecret));
    const iv = Buffer.from(ivB64, 'base64');
    const tag = Buffer.from(tagB64, 'base64');
    const data = Buffer.from(dataB64, 'base64');

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    return '';
  }
}

export function maskSecret(plainOrEncrypted: string, explicitSecret?: string): string {
  const plain = decryptSecret(plainOrEncrypted, explicitSecret);
  if (!plain) return '';
  if (plain.length <= 8) return '****';
  return `${plain.slice(0, 4)}****${plain.slice(-4)}`;
}
