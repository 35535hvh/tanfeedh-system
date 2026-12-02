/**
 * عميل الـ API — كل اتصال الواجهة بالخادم يمر من هنا.
 * عند انتهاء الجلسة (401) يُطلق حدث 'auth:expired' لتعيد الواجهة المستخدم إلى تسجيل الدخول.
 */
export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || 'تعذّر إتمام العملية.');
    this.status = status;
    this.body = body || {};
  }
}

const qs = (params) => {
  if (!params) return '';
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') p.set(k, v);
  const s = p.toString();
  return s ? `?${s}` : '';
};

export async function api(method, url, { body, params, raw = false } = {}) {
  let res;
  try {
    res = await fetch(url + qs(params), {
      method,
      credentials: 'same-origin',
      headers: { 'X-Requested-With': 'tanfeedh', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, { error: 'تعذّر الاتصال بالخادم. تأكد من تشغيل الخادم واتصال الشبكة.' });
  }
  if (raw && res.ok) return res;
  const data = (res.headers.get('content-type') || '').includes('json') ? await res.json() : {};
  if (res.status === 401 && !url.endsWith('/auth/login') && !url.endsWith('/auth/me')) {
    window.dispatchEvent(new CustomEvent('auth:expired'));
  }
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export const get = (url, params) => api('GET', url, { params });
export const post = (url, body = {}) => api('POST', url, { body });
export const put = (url, body) => api('PUT', url, { body });
export const del = (url) => api('DELETE', url);

/** تنزيل ملف من الخادم (Excel، نسخة احتياطية) */
export async function download(url, params, fallbackName) {
  const res = await api('GET', url, { params, raw: true });
  const blob = await res.blob();
  const cd = res.headers.get('content-disposition') || '';
  const m = /filename\*=UTF-8''([^;]+)/.exec(cd);
  const name = m ? decodeURIComponent(m[1]) : fallbackName;
  // نسخة الويب تحفظ الملفات عبر إمكانات الصفحة المستضافة
  if (globalThis.tanfeedhPlatform?.saveFile) return globalThis.tanfeedhPlatform.saveFile(name, blob);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}

/** إشعار بقية الصفحات والنوافذ المفتوحة بتغيّر البيانات (لتحديث الإحصائيات تلقائياً) */
const channel = 'BroadcastChannel' in window ? new BroadcastChannel('tanfeedh-data') : null;
export function notifyDataChanged() {
  channel?.postMessage({ at: Date.now() });
  window.dispatchEvent(new CustomEvent('data:changed'));
}
export function onDataChanged(fn) {
  const local = () => fn();
  const remote = () => fn();
  window.addEventListener('data:changed', local);
  channel?.addEventListener('message', remote);
  return () => { window.removeEventListener('data:changed', local); channel?.removeEventListener('message', remote); };
}
