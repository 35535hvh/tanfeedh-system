/**
 * الحساب الأولي للنظام (يُنشأ عند أول تشغيل فقط إذا لم يوجد أي مستخدم)
 * ------------------------------------------------------------
 * كلمة المرور مخزّنة مشفّرة (PBKDF2) وليست نصاً مكشوفاً.
 * هذا حساب مؤقت للتجربة: غيّر كلمة مروره، واحذفه عند ربط قاعدة البيانات
 * وإنشاء الحسابات الفعلية من الخادم.
 * لتوليد سجل جديد: node tools/hash-password.mjs <userId> <password>
 */
export const SEED_USERS = Object.freeze([
  {
    "userId": "1001",
    "password": {
      "algorithm": "PBKDF2-SHA256",
      "iterations": 210000,
      "salt": "5aIzfnlao8C7Pe2YsoWEiQ==",
      "hash": "ynl0JaVNYWwGBj904oTRxUf49R0945BobmKu3HrKKA8="
    },
    "status": "active",
    "createdAt": "2026-12-02T18:56:36.376Z",
    "updatedAt": "2026-12-02T18:56:36.376Z",
    "passwordChangedAt": "2026-12-02T18:56:36.376Z"
  },
]);
