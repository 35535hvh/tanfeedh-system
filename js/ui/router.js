/**
 * الموجّه (Hash Router) مع حماية المسارات والصلاحيات
 * ------------------------------------------------------------
 * صيغة المسار: #name أو #name/param (مثل #edit-file/<id>)
 * - المسارات غير العامة تتطلب جلسة صالحة من الخادم، وإلا يُحوَّل المستخدم إلى تسجيل الدخول.
 * - المسار الذي يتطلب صلاحية لا يملكها المستخدم يعرض صفحة «لا تملك صلاحية».
 * ملاحظة: هذه حماية للواجهة؛ الحماية الفعلية للبيانات في الخادم (server/routes.js).
 */
import { can } from '../config/permissions.js';
import { mountShell } from './shell.js';
import { esc } from './format.js';
import { svg } from './icons.js';

export function startRouter({ root, routes, aliases = {}, session, ctx, defaultRoute, loginRoute, onLogout }) {
  let cleanup = null;
  let token = 0;
  let shell = null;

  function navigate(name, { replace = false } = {}) {
    const hash = `#${name}`;
    if (location.hash === hash) return resolve();
    if (replace) location.replace(hash); else location.hash = hash;
    return undefined;
  }

  function runCleanup() {
    if (typeof cleanup === 'function') { try { cleanup(); } catch { /* تجاهل */ } }
    cleanup = null;
  }

  async function resolve() {
    const my = ++token;
    const [rawName, ...rest] = location.hash.slice(1).split('/');
    const requested = aliases[rawName] || rawName;
    const name = routes[requested] ? requested : defaultRoute;
    const param = rest.length ? decodeURIComponent(rest.join('/')) : null;
    const route = routes[name];

    let current;
    try {
      current = await session.current();
    } catch (err) {
      if (my !== token) return;
      runCleanup(); shell = null;
      root.innerHTML = `<div class="fatal">${svg('alert')}<h1>تعذّر الاتصال بالخادم</h1><p>${esc(err.message)}</p><button type="button" class="btn btn-primary" id="retry">إعادة المحاولة</button></div>`;
      root.querySelector('#retry').addEventListener('click', resolve);
      return;
    }
    if (my !== token) return;

    if (!route.public && !current) return navigate(loginRoute, { replace: true });
    if (name === loginRoute && current) return navigate(defaultRoute, { replace: true });
    if (requested !== name || rawName !== requested) return navigate(param ? `${name}/${param}` : name, { replace: true });

    runCleanup();
    document.title = `${route.title} — قسم التنفيذ`;
    document.body.dataset.route = name;

    if (route.public) {
      shell = null;
      root.replaceChildren();
      cleanup = await route.render(root, { ...ctx, navigate });
      return;
    }

    if (!shell || shell.userId !== current.user.userId || shell.stale) {
      shell = mountShell(root, { user: current.user, onLogout: () => onLogout(navigate) });
    }
    shell.setPage({ route: route.nav || name, title: route.title, crumbs: route.crumbs || [{ label: route.title }] });
    const main = shell.main;
    main.replaceChildren();
    window.scrollTo(0, 0);

    const viewCtx = { ...ctx, user: current.user, settings: current.settings, navigate, param, setTitle: (t, crumbs) => shell.setPage({ route: route.nav || name, title: t, crumbs: crumbs || [{ label: t }] }) };
    if (route.perm && !can(current.user, route.perm)) {
      main.innerHTML = `<div class="blank-state">${svg('lock')}<h2>لا تملك صلاحية الوصول إلى هذه الصفحة</h2><p>تواصل مع مدير النظام إذا كنت تحتاج هذه الصلاحية.</p></div>`;
      return;
    }
    try {
      cleanup = await route.render(main, viewCtx);
    } catch (err) {
      console.error(err);
      main.innerHTML = `<div class="blank-state">${svg('alert')}<h2>تعذّر عرض الصفحة</h2><p>${esc(err.message || '')}</p></div>`;
    }
  }

  addEventListener('hashchange', resolve);
  resolve();
  return {
    navigate,
    refresh: resolve,
    /** إعادة بناء الهيكل (بعد تغيير صلاحيات المستخدم الحالي مثلاً) */
    invalidateShell() { if (shell) shell.stale = true; },
  };
}
