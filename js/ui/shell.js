/**
 * هيكل النظام بعد تسجيل الدخول (App Shell)
 * ------------------------------------------------------------
 * قائمة جانبية ثابتة على اليمين (قابلة للتصغير/التوسيع، ودرج منزلق على الهاتف)
 * + شريط علوي (عنوان الصفحة، المسار، المستخدم) + منطقة المحتوى.
 * يُبنى مرة واحدة بعد الدخول، وتتبدّل الصفحات داخل منطقة المحتوى فقط.
 */
import { BRAND } from '../config/app.config.js';
import { can, findRole } from '../config/permissions.js';
import { NAV_ITEMS } from './nav.js';
import { esc } from './format.js';
import { svg } from './icons.js';
import { prefs } from './prefs.js';

export function mountShell(root, { user, onLogout }) {
  const items = NAV_ITEMS.filter((i) => !i.perm || can(user, i.perm));
  root.innerHTML = `
  <div class="app ${prefs.get('sidebarCollapsed') ? 'is-collapsed' : ''}">
    <aside class="sidebar" id="sidebar" aria-label="القائمة الرئيسية">
      <div class="sb-brand">
        <span class="sb-seal" aria-hidden="true">${svg('scales')}</span>
        <span class="sb-brand-text">
          <span class="sb-org">النيابة العامة</span>
          <span class="sb-name">${esc(BRAND.systemName)}</span>
        </span>
      </div>
      <nav class="sb-nav">
        <ul>
          ${items.map((i) => `<li><a href="#${i.route}" class="sb-link ${i.featured ? 'sb-featured' : ''}" data-route="${i.route}" title="${esc(i.label)}">
            ${svg(i.icon)}<span class="sb-label">${esc(i.label)}</span></a></li>`).join('')}
          <li class="sb-sep" role="separator"></li>
          <li><button type="button" class="sb-link sb-logout" id="logoutBtn" title="تسجيل الخروج">${svg('logout')}<span class="sb-label">تسجيل الخروج</span></button></li>
        </ul>
      </nav>
      <button type="button" class="sb-toggle" id="sbToggle" aria-controls="sidebar" aria-expanded="true">
        ${svg('sidebar')}<span class="sb-label">تصغير القائمة</span>
      </button>
    </aside>
    <div class="sb-overlay" id="sbOverlay"></div>
    <div class="workspace">
      <header class="appbar">
        <button type="button" class="icon-btn appbar-menu" id="menuBtn" aria-label="فتح القائمة" aria-controls="sidebar">${svg('menu')}</button>
        <div class="appbar-titles">
          <nav class="crumbs" aria-label="مسار الصفحة"></nav>
          <h1 class="appbar-title"></h1>
        </div>
        <div class="appbar-user">
          <span class="avatar" aria-hidden="true">${svg('user')}</span>
          <span class="appbar-user-text">
            <span class="appbar-user-name"></span>
            <span class="appbar-user-role"></span>
          </span>
        </div>
      </header>
      <main class="page" id="page" tabindex="-1"></main>
    </div>
  </div>`;

  const app = root.querySelector('.app');
  root.querySelector('.appbar-user-name').textContent = user.name || `المستخدم ${user.userId}`;
  root.querySelector('.appbar-user-role').textContent = `${findRole(user.role)?.label || ''} · ${user.userId}`;

  const toggle = root.querySelector('#sbToggle');
  const syncToggle = () => {
    const collapsed = app.classList.contains('is-collapsed');
    toggle.setAttribute('aria-expanded', String(!collapsed));
    toggle.querySelector('.sb-label').textContent = collapsed ? 'توسيع القائمة' : 'تصغير القائمة';
    toggle.title = collapsed ? 'توسيع القائمة' : 'تصغير القائمة';
  };
  syncToggle();
  toggle.addEventListener('click', () => {
    app.classList.toggle('is-collapsed');
    prefs.set('sidebarCollapsed', app.classList.contains('is-collapsed'));
    syncToggle();
  });

  const closeDrawer = () => app.classList.remove('drawer-open');
  root.querySelector('#menuBtn').addEventListener('click', () => app.classList.add('drawer-open'));
  root.querySelector('#sbOverlay').addEventListener('click', closeDrawer);
  root.querySelectorAll('.sb-link[data-route]').forEach((a) => a.addEventListener('click', closeDrawer));
  root.querySelector('#logoutBtn').addEventListener('click', onLogout);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeDrawer(); });

  const page = root.querySelector('#page');
  return {
    userId: user.userId,
    main: page,
    /** تحديث الصفحة النشطة والعنوان والمسار */
    setPage({ route, title, crumbs = [] }) {
      root.querySelectorAll('.sb-link[data-route]').forEach((a) => {
        const active = a.dataset.route === route;
        a.classList.toggle('active', active);
        if (active) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
      });
      root.querySelector('.appbar-title').textContent = title;
      root.querySelector('.crumbs').innerHTML = [{ label: 'الرئيسية', route: 'dashboard' }, ...crumbs]
        .map((c, i, arr) => (i === arr.length - 1 || !c.route
          ? `<span aria-current="page">${esc(c.label)}</span>`
          : `<a href="#${c.route}">${esc(c.label)}</a>${svg('chevron')}`))
        .join('');
      page.classList.remove('page-enter');
      void page.offsetWidth;
      page.classList.add('page-enter');
    },
  };
}
