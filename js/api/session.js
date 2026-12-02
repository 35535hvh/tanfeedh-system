/**
 * الجلسة من جهة الواجهة: الخادم هو المرجع الوحيد (ملف جلسة HttpOnly لا تصل إليه JavaScript).
 */
import { ApiError, api, post } from './client.js';

export const session = {
  /** يعيد { user, settings } أو null إن لم توجد جلسة صالحة */
  async current() {
    try {
      return await api('GET', '/api/auth/me');
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return null;
      throw err;
    }
  },
  async login(userId, password) {
    try {
      const r = await post('/api/auth/login', { userId, password });
      return { ok: true, user: r.user };
    } catch (err) {
      if (err instanceof ApiError && [400, 401, 429].includes(err.status)) return { ok: false, message: err.message };
      throw err;
    }
  },
  async logout() {
    try { await post('/api/auth/logout'); } catch { /* الجلسة منتهية أصلاً */ }
  },
};
