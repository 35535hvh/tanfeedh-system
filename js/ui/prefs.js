/**
 * تفضيلات العرض المحلية لكل متصفح (المظهر، حالة القائمة الجانبية).
 * ليست بيانات النظام؛ تُحفظ في المتصفح فقط.
 */
const KEY = 'yemen-pp.execution.ui';

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}

export const prefs = {
  get: (k) => read()[k],
  set(k, v) {
    try { localStorage.setItem(KEY, JSON.stringify({ ...read(), [k]: v })); } catch { /* التخزين غير متاح */ }
  },
};

/** تطبيق المظهر: 'auto' | 'light' | 'dark' */
export function applyTheme(theme = prefs.get('theme') || 'auto') {
  if (theme === 'light' || theme === 'dark') document.documentElement.dataset.theme = theme;
  else delete document.documentElement.dataset.theme;
}
