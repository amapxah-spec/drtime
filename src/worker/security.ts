import type { AuthUser, Env } from './types';

const encoder = new TextEncoder();

export function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function fromBase64(value: string): Uint8Array {
  const binary = atob(value);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export function randomId(): string {
  return crypto.randomUUID();
}

export function randomDigits(length = 6): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => String(byte % 10)).join('');
}

export async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return toBase64(new Uint8Array(digest));
}

export async function hmac(value: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(value));
  return toBase64(new Uint8Array(signature));
}

export function constantTimeEqual(a: string, b: string): boolean {
  const aa = encoder.encode(a);
  const bb = encoder.encode(b);
  if (aa.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < aa.length; i += 1) diff |= aa[i] ^ bb[i];
  return diff === 0;
}

export async function hashPassword(password: string, salt = crypto.getRandomValues(new Uint8Array(16))): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 100_000 }, key, 256,
  );
  return `pbkdf2$100000$${toBase64(salt)}$${toBase64(new Uint8Array(bits))}`;
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [algorithm, iterationsText, saltText, expected] = stored.split('$');
  if (algorithm !== 'pbkdf2' || !iterationsText || !saltText || !expected) return false;
  const iterations = Number(iterationsText);
  if (!Number.isInteger(iterations) || iterations < 100_000 || iterations > 100_000) return false;
  const salt = fromBase64(saltText);
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256,
  );
  return constantTimeEqual(toBase64(new Uint8Array(bits)), expected);
}

export async function encryptClinicalPayload(payload: unknown, env: Env): Promise<string> {
  if (!env.CLINICAL_DATA_KEY) throw new Error('CLINICAL_DATA_KEY is not configured');
  const rawKey = fromBase64(env.CLINICAL_DATA_KEY);
  if (rawKey.byteLength !== 32) throw new Error('CLINICAL_DATA_KEY must be a base64-encoded 32-byte key');
  const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv }, key, encoder.encode(JSON.stringify(payload)),
  );
  return `v1.${toBase64(iv)}.${toBase64(new Uint8Array(ciphertext))}`;
}

export async function decryptClinicalPayload(value: string, env: Env): Promise<unknown> {
  if (!env.CLINICAL_DATA_KEY) throw new Error('CLINICAL_DATA_KEY is not configured');
  const [version, ivText, ciphertextText] = value.split('.');
  if (version !== 'v1' || !ivText || !ciphertextText) throw new Error('Unsupported encrypted payload');
  const rawKey = fromBase64(env.CLINICAL_DATA_KEY);
  if (rawKey.byteLength !== 32) throw new Error('CLINICAL_DATA_KEY must be a base64-encoded 32-byte key');
  const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['decrypt']);
  const plaintext = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64(ivText) }, key, fromBase64(ciphertextText),
  );
  return JSON.parse(new TextDecoder().decode(plaintext));
}

export function getCookie(request: Request, name: string): string | null {
  const cookies = request.headers.get('Cookie') ?? '';
  const item = cookies.split(';').map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return item ? decodeURIComponent(item.slice(name.length + 1)) : null;
}

export async function getAuthUser(request: Request, env: Env): Promise<AuthUser | null> {
  const token = getCookie(request, 'gobimed_session');
  if (!token) return null;
  const tokenHash = await sha256(token);
  const row = await env.DB.prepare(`
    SELECT u.id, u.clinic_id, u.phone, u.full_name, u.role, u.phone_verified_at
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ? AND u.is_active = 1
    LIMIT 1
  `).bind(tokenHash, new Date().toISOString()).first<AuthUser>();
  if (!row) return null;
  if (row.role === 'doctor') {
    const assignments = await env.DB.prepare(`SELECT clinic_id FROM doctor_clinic_assignments WHERE doctor_id IN (SELECT id FROM doctors WHERE user_id = ?) AND is_active = 1`).bind(row.id).all<{ clinic_id: string }>();
    row.clinic_ids = [...new Set([row.clinic_id, ...assignments.results.map((item) => item.clinic_id)].filter((value): value is string => Boolean(value)))];
  } else if (row.clinic_id) row.clinic_ids = [row.clinic_id];
  else row.clinic_ids = [];
  return row;
}

export function sessionCookie(token: string, maxAge: number): string {
  return `gobimed_session=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
}

export function clearSessionCookie(): string {
  return 'gobimed_session=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0';
}
