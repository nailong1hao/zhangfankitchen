import crypto from 'node:crypto';

const ENC_PREFIX = 'enc:v1:';

function getEncryptionSecret(explicitSecret?: string): string {
  return explicitSecret?.trim() || process.env.AI_KEY_SECRET?.trim() || process.env.JWT_SECRET?.trim() || '';
}

function deriveKey(secret: string): Buffer {
  return crypto.createHash('sha256').update(secret, 'utf8').digest();
}

export function isEncryptedSecret(value: string): boolean {
  return value.startsWith(ENC_PREFIX);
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

  const secret = getEncryptionSecret(explicitSecret);
  if (!secret) {
    console.warn('[secretCrypto] 缺少解密密钥（AI_KEY_SECRET/JWT_SECRET 未配置），无法解密密文');
    return '';
  }

  try {
    const key = deriveKey(secret);
    const iv = Buffer.from(ivB64, 'base64');
    const tag = Buffer.from(tagB64, 'base64');
    const data = Buffer.from(dataB64, 'base64');

    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    return decrypted.toString('utf8');
  } catch {
    console.warn('[secretCrypto] 密钥解密失败，请检查 AI_KEY_SECRET 与密文是否匹配');
    return '';
  }
}
