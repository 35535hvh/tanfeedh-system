/**
 * إدارة المستخدمين والصلاحيات
 * الأدوار الثلاثة تحدد الصلاحيات الافتراضية، ويمكن تخصيصها لكل مستخدم.
 * كل عملية هنا تُنفَّذ وتُفحص صلاحيتها في الخادم.
 */
import { get, post, put } from '../../api/client.js';
import { ROLES, PERMISSIONS, findRole } from '../../config/permissions.js';
import { renderTable, tableMessage } from '../components/table.js';
import { openDialog, confirmDialog, showFieldErrors } from '../components/dialog.js';
import { esc, fmtDateTime, roleLabel } from '../format.js';
import { digitsOnly } from '../../core/text.js';
import { svg } from '../icons.js';

const pwField = (name, label, auto = 'new-password') => `
  <div class="field"><label for="u-${name}">${label}</label>
    <div class="control has-action"><input id="u-${name}" name="${name}" type="password" dir="ltr" autocomplete="${auto}" maxlength="128">
      <button type="button" class="pw-toggle" data-pw="u-${name}" aria-pressed="false" aria-label="إظهار كلمة المرور">${svg('eye', 'i-show')}${svg('eyeOff', 'i-hide')}</button></div>
    <p class="err" data-err="${name}"></p></div>`;

function bindPwToggles(root) {
  root.querySelectorAll('[data-pw]').forEach((b) => b.addEventListener('click', () => {
    const input = root.querySelector(`#${b.dataset.pw}`);
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    b.setAttribute('aria-pressed', String(show));
    b.setAttribute('aria-label', show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
  }));
}

export function renderUsers(main, ctx) {
  const { toast } = ctx;
  main.innerHTML = `
    <div class="toolbar">
      <p class="muted">${ROLES.map((r) => `<b>${esc(r.label)}:</b> ${esc(r.description)}`).join(' &nbsp;·&nbsp; ')}</p>
      <button type="button" class="btn btn-primary btn-sm" id="addUser">${svg('plus')}<span>إضافة مستخدم جديد</span></button>
    </div>
    <section class="panel table-panel"><div id="tbl"></div></section>`;
  const tbl = main.querySelector('#tbl');
  let users = [];

  const columns = [
    { key: 'userId', label: 'رقم المستخدم', className: 'col-ref', cell: (u) => `<bdi dir="ltr" class="cell-strong">${esc(u.userId)}</bdi>${u.userId === ctx.user.userId ? ' <span class="badge badge-plain">أنت</span>' : ''}` },
    { key: 'name', label: 'اسم المستخدم', className: 'col-name', cell: (u) => esc(u.name || '—') },
    { key: 'role', label: 'نوع المستخدم', cell: (u) => `${esc(roleLabel(u.role))}${customized(u) ? ' <span class="badge badge-plain" title="صلاحيات مخصصة">مخصص</span>' : ''}` },
    { key: 'permissions', label: 'الصلاحيات', className: 'col-perms', cell: (u) => `<span class="muted">${u.permissions.length} من ${PERMISSIONS.length}</span>` },
    { key: 'status', label: 'الحالة', cell: (u) => (u.status === 'active' ? '<span class="badge badge-ok">نشط</span>' : '<span class="badge badge-off">معطّل</span>') },
    { key: 'lastLoginAt', label: 'آخر دخول', cell: (u) => esc(fmtDateTime(u.lastLoginAt)) },
  ];
  const customized = (u) => {
    const r = findRole(u.role);
    return r && JSON.stringify([...r.permissions].sort()) !== JSON.stringify([...u.permissions].sort());
  };

  async function load() {
    tableMessage(tbl, 'loading', 'جارٍ التحميل…');
    try {
      users = (await get('/api/users')).items.map((u) => ({ ...u, id: u.userId }));
      renderTable(tbl, {
        columns, rows: users, caption: 'المستخدمون',
        actions: [
          { key: 'edit', label: 'تعديل البيانات والصلاحيات', icon: 'edit' },
          { key: 'password', label: 'إعادة تعيين كلمة المرور', icon: 'key' },
          { key: 'disable', label: 'تعطيل الحساب', icon: 'power', kind: 'danger', show: (u) => u.status === 'active' && u.userId !== ctx.user.userId },
          { key: 'enable', label: 'تفعيل الحساب', icon: 'check', show: (u) => u.status !== 'active' },
        ],
        onAction: (a, u) => ({ edit: () => userDialog(u), password: () => passwordDialog(u), disable: () => setStatus(u, 'disabled'), enable: () => setStatus(u, 'active') }[a]()),
      });
    } catch (err) { tableMessage(tbl, 'error', err.message); }
  }

  function permsHtml(selected) {
    const groups = [...new Set(PERMISSIONS.map((p) => p.group))];
    return groups.map((g) => `<div class="perm-group"><span class="perm-group-title">${esc(g)}</span>${PERMISSIONS.filter((p) => p.group === g).map((p) => `
      <label class="check"><input type="checkbox" name="perm" value="${p.key}" ${selected.includes(p.key) ? 'checked' : ''}><span>${esc(p.label)}</span></label>`).join('')}</div>`).join('');
  }

  function userDialog(user = null) {
    const isNew = !user;
    const role = user ? user.role : 'entry';
    const d = openDialog({
      title: isNew ? 'إضافة مستخدم جديد' : `تعديل المستخدم ${user.userId}`,
      size: 'lg',
      body: `<form class="dlg-form user-form" novalidate autocomplete="off">
        <div class="grid">
          <div class="field"><label for="u-userId">رقم المستخدم</label>
            <input id="u-userId" name="userId" type="text" inputmode="numeric" dir="ltr" maxlength="20" value="${esc(user?.userId ?? '')}" ${isNew ? '' : 'disabled'}>
            <p class="err" data-err="userId"></p></div>
          <div class="field"><label for="u-name">اسم المستخدم</label>
            <input id="u-name" name="name" type="text" maxlength="80" value="${esc(user?.name ?? '')}" placeholder="الاسم الكامل">
            <p class="err" data-err="name"></p></div>
          ${isNew ? pwField('password', 'كلمة المرور') + pwField('confirm', 'تأكيد كلمة المرور') : ''}
        </div>
        <fieldset class="field"><legend>نوع المستخدم</legend>
          <div class="role-cards">${ROLES.map((r) => `
            <label class="role-card"><input type="radio" name="role" value="${r.value}" ${r.value === role ? 'checked' : ''}>
              <span><b>${esc(r.label)}</b><small>${esc(r.description)}</small></span></label>`).join('')}</div>
          <p class="err" data-err="role"></p></fieldset>
        <fieldset class="field"><legend>الصلاحيات <span class="muted">(تُضبط تلقائياً حسب النوع، ويمكن تخصيصها)</span></legend>
          <div class="perms" id="perms">${permsHtml(user ? user.permissions : findRole(role).permissions)}</div></fieldset>
      </form>`,
      actions: [
        { label: 'إلغاء', kind: 'ghost' },
        { label: isNew ? 'إضافة المستخدم' : 'حفظ التعديلات', kind: 'primary', icon: 'check', onClick: async ({ body }) => {
          const f = body.querySelector('form');
          const payload = {
            userId: f.elements.userId.value, name: f.elements.name.value, role: f.elements.role.value,
            permissions: [...f.querySelectorAll('input[name=perm]:checked')].map((i) => i.value),
          };
          if (isNew) {
            payload.password = f.elements.password.value;
            if (payload.password !== f.elements.confirm.value) { showFieldErrors(body, { confirm: 'كلمتا المرور غير متطابقتين.' }); return false; }
          }
          try {
            if (isNew) await post('/api/users', payload); else await put(`/api/users/${encodeURIComponent(user.userId)}`, payload);
            toast.show('success', isNew ? 'تمت إضافة المستخدم' : 'تم حفظ بيانات المستخدم');
            if (!isNew && user.userId === ctx.user.userId) window.dispatchEvent(new CustomEvent('user:changed'));
            load();
            return true;
          } catch (err) {
            showFieldErrors(body, err.body?.errors || {});
            if (!err.body?.errors) toast.show('error', 'تعذّر الحفظ', [err.message]);
            return false;
          }
        } },
      ],
    });
    const f = d.body.querySelector('form');
    f.elements.userId.addEventListener('input', (e) => { e.target.value = digitsOnly(e.target.value); });
    f.querySelectorAll('input[name=role]').forEach((r) => r.addEventListener('change', () => {
      d.body.querySelector('#perms').innerHTML = permsHtml(findRole(r.value).permissions);
    }));
    bindPwToggles(d.body);
    (isNew ? f.elements.userId : f.elements.name).focus();
  }

  function passwordDialog(user) {
    const d = openDialog({
      title: `إعادة تعيين كلمة مرور المستخدم ${user.userId}`,
      size: 'sm',
      body: `<form class="dlg-form" novalidate>${pwField('password', 'كلمة المرور الجديدة')}${pwField('confirm', 'تأكيد كلمة المرور')}
        <p class="muted">ستُنهى جلسات هذا المستخدم المفتوحة، وعليه الدخول بكلمة المرور الجديدة.</p></form>`,
      actions: [
        { label: 'إلغاء', kind: 'ghost' },
        { label: 'حفظ كلمة المرور', kind: 'primary', icon: 'key', onClick: async ({ body }) => {
          const f = body.querySelector('form');
          if (f.elements.password.value !== f.elements.confirm.value) { showFieldErrors(body, { confirm: 'كلمتا المرور غير متطابقتين.' }); return false; }
          try {
            await post(`/api/users/${encodeURIComponent(user.userId)}/password`, { password: f.elements.password.value });
            toast.show('success', 'تمت إعادة تعيين كلمة المرور');
            return true;
          } catch (err) {
            showFieldErrors(body, err.body?.errors || { password: err.message });
            return false;
          }
        } },
      ],
    });
    bindPwToggles(d.body);
    d.body.querySelector('#u-password').focus();
  }

  async function setStatus(user, status) {
    if (status === 'disabled' && !(await confirmDialog({
      title: 'تعطيل الحساب', message: `تعطيل حساب ${user.name || user.userId}؟ سيُمنع من الدخول فوراً وتُنهى جلساته. يمكن إعادة تفعيله لاحقاً.`, confirmLabel: 'تعطيل', danger: true,
    }))) return;
    try {
      await post(`/api/users/${encodeURIComponent(user.userId)}/status`, { status });
      toast.show('success', status === 'disabled' ? 'تم تعطيل الحساب' : 'تم تفعيل الحساب');
      load();
    } catch (err) { toast.show('error', 'تعذّر تنفيذ العملية', [err.message]); }
  }

  main.querySelector('#addUser').addEventListener('click', () => userDialog());
  load();
}
