/**
 * الإعدادات العامة
 * - إعدادات النظام/الأرشيف/المستخدمين/النسخ الاحتياطي: من الخادم (لمن يملك صلاحية إدارة الإعدادات).
 * - إعدادات المظهر: محلية لكل متصفح ومتاحة لكل المستخدمين.
 */
import { get, put, post, download } from '../../api/client.js';
import { can } from '../../config/permissions.js';
import { SETTINGS, SETTINGS_SECTIONS } from '../../config/settings.schema.js';
import { openDialog, showFieldErrors } from '../components/dialog.js';
import { esc, fmtDateTime, fmtBytes } from '../format.js';
import { svg } from '../icons.js';
import { prefs, applyTheme } from '../prefs.js';

const KIND = { manual: 'يدوية', auto: 'تلقائية', 'pre-restore': 'قبل الاستعادة' };

function fieldHtml(def, value) {
  const id = `set-${def.key.replace('.', '-')}`;
  let control;
  if (def.type === 'bool') {
    control = `<label class="switch"><input type="checkbox" id="${id}" data-key="${def.key}" ${value ? 'checked' : ''}><span class="switch-ui"></span><span>${value ? 'مفعّل' : 'غير مفعّل'}</span></label>`;
  } else if (def.type === 'list') {
    control = `<textarea id="${id}" data-key="${def.key}" rows="4">${esc(value.join('\n'))}</textarea>`;
  } else {
    control = `<input id="${id}" data-key="${def.key}" type="${def.type === 'int' ? 'number' : 'text'}" ${def.type === 'int' ? `min="${def.min}" max="${def.max}" dir="ltr"` : `maxlength="${def.maxLength}"`} value="${esc(value)}">`;
  }
  return `<div class="field setting">
    <label for="${id}">${esc(def.label)}</label>${control}
    ${def.hint ? `<p class="hint">${esc(def.hint)}</p>` : ''}<p class="err" data-err="${def.key}"></p></div>`;
}

export async function renderSettings(main, ctx) {
  const admin = can(ctx.user, 'settings.manage');
  let settings = null;
  if (admin) {
    main.innerHTML = '<div class="state state-loading"><span class="spinner"></span><span>جارٍ التحميل…</span></div>';
    try { settings = (await get('/api/settings')).settings; } catch (err) { ctx.toast.show('error', 'تعذّر تحميل الإعدادات', [err.message]); }
  }

  const sections = SETTINGS_SECTIONS.filter((s) => s.key === 'appearance' || (admin && settings));
  main.innerHTML = `
    ${!admin ? `<p class="notice notice-info">${svg('info')}<span>إعدادات النظام متاحة لمدير النظام. يمكنك هنا ضبط مظهر النظام على جهازك.</span></p>` : ''}
    <div class="settings-layout">
      <nav class="settings-nav" aria-label="أقسام الإعدادات">${sections.map((s) => `<a href="#settings" data-jump="sec-${s.key}">${svg(s.icon)}<span>${esc(s.title)}</span></a>`).join('')}</nav>
      <div class="settings-body">
        ${sections.map((s) => `<section class="panel settings-section" id="sec-${s.key}">
          <header class="panel-head"><h2>${svg(s.icon)}${esc(s.title)}</h2></header>
          <div class="settings-fields">${s.key === 'appearance' ? appearanceHtml() : SETTINGS.filter((d) => d.section === s.key).map((d) => fieldHtml(d, settings[d.key])).join('')}</div>
          ${s.key === 'backup' ? '<div id="backups"></div>' : ''}
        </section>`).join('')}
        ${admin && settings ? `<div class="sticky-save"><button type="button" class="btn btn-primary" id="saveSettings">${svg('check')}<span>حفظ الإعدادات</span></button></div>` : ''}
      </div>
    </div>`;

  main.querySelectorAll('[data-jump]').forEach((a) => a.addEventListener('click', (e) => {
    e.preventDefault();
    main.querySelector(`#${a.dataset.jump}`).scrollIntoView({ behavior: 'smooth', block: 'start' });
  }));
  main.querySelectorAll('.switch input').forEach((i) => i.addEventListener('change', () => {
    i.parentElement.querySelector('span:last-child').textContent = i.checked ? 'مفعّل' : 'غير مفعّل';
  }));
  bindAppearance(main);

  if (admin && settings) {
    main.querySelector('#saveSettings').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
      const changes = {};
      main.querySelectorAll('[data-key]').forEach((el) => {
        const def = SETTINGS.find((d) => d.key === el.dataset.key);
        changes[def.key] = def.type === 'bool' ? el.checked : def.type === 'list' ? el.value.split('\n') : el.value;
      });
      btn.disabled = true;
      try {
        settings = (await put('/api/settings', { settings: changes })).settings;
        showFieldErrors(main, {});
        ctx.toast.show('success', 'تم حفظ الإعدادات');
      } catch (err) {
        showFieldErrors(main, err.body?.errors || {});
        ctx.toast.show('error', 'لم تُحفظ الإعدادات', [err.message]);
      } finally {
        btn.disabled = false;
      }
    });
    backupsPanel(main.querySelector('#backups'), ctx);
  }
}

function appearanceHtml() {
  const theme = prefs.get('theme') || 'auto';
  const opt = (v, l, icon) => `<label class="choice"><input type="radio" name="theme" value="${v}" ${theme === v ? 'checked' : ''}><span class="choice-box">${svg(icon)}<span class="choice-text">${l}</span><span class="choice-mark"></span></span></label>`;
  return `<fieldset class="field"><legend>نمط الألوان</legend>
      <div class="choices cols-3">${opt('auto', 'تلقائي (حسب الجهاز)', 'settings')}${opt('light', 'فاتح', 'sun')}${opt('dark', 'داكن', 'moon')}</div></fieldset>
    <label class="switch"><input type="checkbox" id="prefCollapsed" ${prefs.get('sidebarCollapsed') ? 'checked' : ''}><span class="switch-ui"></span><span>تصغير القائمة الجانبية افتراضياً</span></label>
    <p class="hint">تُحفظ إعدادات المظهر على هذا الجهاز فقط.</p>`;
}

function bindAppearance(main) {
  main.querySelectorAll('input[name=theme]').forEach((r) => r.addEventListener('change', () => { prefs.set('theme', r.value); applyTheme(r.value); }));
  main.querySelector('#prefCollapsed')?.addEventListener('change', (e) => {
    prefs.set('sidebarCollapsed', e.target.checked);
    document.querySelector('.app')?.classList.toggle('is-collapsed', e.target.checked);
  });
}

async function backupsPanel(box, ctx) {
  async function load() {
    try {
      const { items } = await get('/api/backups');
      box.innerHTML = `
        <div class="backup-head">
          <h3>النسخ الاحتياطية المتوفرة</h3>
          <button type="button" class="btn btn-primary btn-sm" id="mkBackup">${svg('database')}<span>إنشاء نسخة احتياطية الآن</span></button>
        </div>
        ${items.length ? `<div class="table-wrap"><table class="data-table"><thead><tr><th>النسخة</th><th>النوع</th><th>الحجم</th><th>التاريخ</th><th class="col-actions">الإجراءات</th></tr></thead><tbody>
          ${items.map((b) => `<tr><td data-l="النسخة"><bdi dir="ltr" class="mono">${esc(b.name)}</bdi></td><td data-l="النوع">${esc(KIND[b.kind] || b.kind)}</td>
            <td data-l="الحجم">${esc(fmtBytes(b.size))}</td><td data-l="التاريخ">${esc(fmtDateTime(b.createdAt))}</td>
            <td data-l="الإجراءات" class="col-actions"><div class="row-actions">
              <button type="button" class="icon-btn" data-dl="${esc(b.name)}" title="تنزيل" aria-label="تنزيل ${esc(b.name)}">${svg('download')}</button>
              <button type="button" class="icon-btn icon-btn-danger" data-restore="${esc(b.name)}" title="استعادة" aria-label="استعادة ${esc(b.name)}">${svg('restore')}</button>
            </div></td></tr>`).join('')}</tbody></table></div>`
    : `<div class="empty">${svg('database')}<span>لا توجد نسخ احتياطية بعد.</span></div>`}`;
      box.querySelector('#mkBackup').addEventListener('click', async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        try { await post('/api/backups'); ctx.toast.show('success', 'تم إنشاء النسخة الاحتياطية'); load(); } catch (err) { ctx.toast.show('error', 'تعذّر إنشاء النسخة', [err.message]); btn.disabled = false; }
      });
      box.querySelectorAll('[data-dl]').forEach((b) => b.addEventListener('click', () => download(`/api/backups/${encodeURIComponent(b.dataset.dl)}/download`, null, b.dataset.dl).catch((err) => ctx.toast.show('error', 'تعذّر التنزيل', [err.message]))));
      box.querySelectorAll('[data-restore]').forEach((b) => b.addEventListener('click', () => restoreDialog(b.dataset.restore)));
    } catch (err) { box.innerHTML = `<div class="state state-error">${svg('alert')}<span>${esc(err.message)}</span></div>`; }
  }

  function restoreDialog(name) {
    openDialog({
      title: 'استعادة نسخة احتياطية',
      size: 'sm',
      body: `<div class="confirm confirm-danger"><span class="confirm-icon">${svg('warning')}</span><div>
        <p>ستعود <b>كل بيانات النظام</b> إلى حالتها وقت هذه النسخة، وتُفقد التغييرات التي تمت بعدها. تُنشأ نسخة أمان من الوضع الحالي تلقائياً قبل الاستعادة.</p>
        <p>للتأكيد، اكتب اسم النسخة:</p><p><bdi dir="ltr" class="mono">${esc(name)}</bdi></p>
        <div class="field"><input type="text" dir="ltr" id="confirmName" autocomplete="off" aria-label="اسم النسخة للتأكيد"><p class="err" data-err="confirm"></p></div></div></div>`,
      actions: [
        { label: 'إلغاء', kind: 'ghost' },
        { label: 'استعادة النسخة', kind: 'danger', icon: 'restore', onClick: async ({ body }) => {
          const typed = body.querySelector('#confirmName').value.trim();
          if (typed !== name) { showFieldErrors(body, { confirm: 'الاسم غير مطابق.' }); return false; }
          try {
            const r = await post(`/api/backups/${encodeURIComponent(name)}/restore`, { confirm: typed });
            ctx.toast.show('success', 'تمت الاستعادة', [`نسخة الأمان: ${r.safetyBackup}`]);
            setTimeout(() => location.reload(), 1200);
            return true;
          } catch (err) { showFieldErrors(body, { confirm: err.message }); return false; }
        } },
      ],
    });
  }
  load();
}
