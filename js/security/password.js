/**
 * تشفير كلمات المرور (Password Hashing)
 * ------------------------------------------------------------
 * PBKDF2-SHA256 عبر Web Crypto، مع ملح (salt) عشوائي لكل كلمة مرور.
 * لا تُخزَّن كلمة المرور نفسها أبداً؛ يُخزَّن فقط: الخوارزمية، عدد التكرارات، الملح، الناتج.
 * الشيفرة نفسها تعمل في Node.js (globalThis.crypto)، فتنتقل كما هي إلى الخادم لاحقاً.
 */
export const HASH_ALGORITHM = 'PBKDF2-SHA256';
export const DEFAULT_ITERATIONS = 210_000; // توصية OWASP لـ PBKDF2-SHA256

const enc = new TextEncoder();
const toB64 = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromB64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function derive(password, salt, iterations) {
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(String(password).normalize('NFC')), 'PBKDF2', false, ['deriveBits']
  );
  return new Uint8Array(
    await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations }, key, 256)
  );
}

/** مقارنة بزمن ثابت لتجنب تسريب معلومات عبر التوقيت */
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

/** @returns {Promise<{algorithm:string, iterations:number, salt:string, hash:string}>} */
export async function hashPassword(password, { iterations = DEFAULT_ITERATIONS } = {}) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await derive(password, salt, iterations);
  return { algorithm: HASH_ALGORITHM, iterations, salt: toB64(salt), hash: toB64(hash) };
}

export async function verifyPassword(password, record) {
  if (!record || record.algorithm !== HASH_ALGORITHM) return false;
  const actual = await derive(password, fromB64(record.salt), record.iterations);
  return timingSafeEqual(actual, fromB64(record.hash));
}

/**
 * سجل وهمي يُتحقق منه عندما لا يوجد المستخدم، حتى يستغرق الرد نفس الوقت
 * فلا يمكن معرفة وجود رقم المستخدم من سرعة الاستجابة.
 */
export const DUMMY_PASSWORD_RECORD = Object.freeze({
  algorithm: HASH_ALGORITHM,
  iterations: DEFAULT_ITERATIONS,
  salt: 'AAAAAAAAAAAAAAAAAAAAAA==',
  hash: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=',
});
