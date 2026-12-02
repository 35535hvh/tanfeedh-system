/**
 * واجهة إدخال الملفات (إضافة ملف جديد) + وضع التعديل لنفس النموذج
 * ------------------------------------------------------------
 * الحفظ عبر الخادم. عند وجود رقم قضية وسنة مسجلين مسبقاً يظهر تنبيه فوري،
 * ولا يُمنع التسجيل: يُطلب من المستخدم التأكيد أن التكرار مقصود.
 */
import { mountCaseFileForm } from '../caseFileForm.js';
import { caseRefParts, caseRefText } from '../../core/caseRef.js';
import { validateCaseFile } from '../../core/validators.js';
import { FIELD_LABELS, FIELD_ORDER, subtypeLabelFor } from '../../config/caseFile.schema.js';
import { ApiError, get, post, put, notifyDataChanged } from '../../api/client.js';
import { confirmDialog } from '../components/dialog.js';
import { openFileDetails } from '../components/files.js';
import { esc, caseRefHtml, num, debounce, fmtDate } from '../format.js';
import { svg } from '../icons.js';

const TEMPLATE = `
    <div class="page-head page-head-row">
      <div>
      <h2 class="sr-only" id="formTitle">إضافة ملف جديد</h2>
      <p>أدخل بيانات ملف القضية كما وردت في الأوراق الرسمية. جميع الحقول المعلّمة بعلامة <span class="req">*</span> مطلوبة.</p>
      </div>
      <div class="stat" aria-live="polite"><span>الملفات المحفوظة</span><strong id="savedCount">—</strong></div>
    </div>

    <p id="storageNotice" class="notice" role="status" hidden></p>

    <form id="caseForm" class="sheet" novalidate autocomplete="off">
      <!-- القسم الأول: بيانات القضية الأساسية -->
      <section class="section" aria-labelledby="sec-basic">
        <header class="section-head">
          <span class="section-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 7a2 2 0 0 1 2-2h4l2 2h6a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Z"/></svg></span>
          <div>
            <h2 id="sec-basic">بيانات القضية الأساسية</h2>
            <p>هوية صاحب القضية، رقمها، نوعها، وموقع الملف في الأرشيف.</p>
          </div>
        </header>

        <div class="grid">
          <div class="field span-2" data-field="ownerName">
            <label for="ownerName">اسم صاحب القضية <span class="req">*</span></label>
            <div class="control has-icon">
              <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>
              <input id="ownerName" name="ownerName" type="text" maxlength="150" spellcheck="false"
                     placeholder="مثال: علي أحمد سعيد منصر" aria-describedby="hint-ownerName err-ownerName">
            </div>
            <p class="hint" id="hint-ownerName">الاسم الرباعي بالحروف العربية.</p>
            <p class="err" id="err-ownerName" aria-live="polite"></p>
          </div>

          <div class="field case-no span-2">
            <div class="case-no-head">
              <span class="label-like" id="lbl-caseRef">رقم القضية <span class="req">*</span></span>
              <div class="seg-wrap" data-field="caseYearCalendar">
                <span class="seg-label" id="lbl-cal">تقويم السنة</span>
                <div class="choices seg" role="radiogroup" aria-labelledby="lbl-cal" data-group="caseYearCalendar"></div>
              </div>
            </div>
            <div class="case-no-row" role="group" aria-labelledby="lbl-caseRef">
              <div class="sub-field" data-field="caseNumber">
                <label for="caseNumber">الرقم</label>
                <input id="caseNumber" name="caseNumber" type="text" inputmode="numeric" maxlength="10" dir="ltr"
                       placeholder="2" aria-describedby="err-caseNumber">
                <p class="err" id="err-caseNumber" aria-live="polite"></p>
              </div>
              <span class="dash" aria-hidden="true">-</span>
              <div class="sub-field" data-field="caseYear">
                <label for="caseYear">السنة</label>
                <input id="caseYear" name="caseYear" type="text" inputmode="numeric" maxlength="4" dir="ltr"
                       placeholder="2000" aria-describedby="hint-caseYear err-caseYear">
                <p class="hint" id="hint-caseYear">بالتقويم الميلادي</p>
                <p class="err" id="err-caseYear" aria-live="polite"></p>
              </div>
              <div class="case-ref" aria-live="polite">
                <span>الرقم النهائي</span>
                <span class="ref-line"><bdi dir="ltr" id="caseRefPreview">— - —</bdi><span class="ref-code" id="caseCodePreview"></span></span>
              </div>
            </div>
          </div>

          <div class="span-2 dup-warning" id="dupWarning" hidden role="status"></div>

          <fieldset class="field span-2" data-field="caseType">
            <legend>نوع القضية <span class="req">*</span></legend>
            <div class="choices cols-2" data-group="caseType"></div>
            <p class="err" id="err-caseType" aria-live="polite"></p>
          </fieldset>

          <div class="field span-2" data-field="fileLocation">
            <label for="fileLocation">موقع الملف <span class="req">*</span></label>
            <div class="control has-icon">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/></svg>
              <input id="fileLocation" name="fileLocation" type="text" maxlength="200"
                     list="locationOptions" placeholder="مثال: الخزانة A - الرف 2 - الجهة اليمنى" aria-describedby="hint-fileLocation err-fileLocation">
            </div>
            <datalist id="locationOptions"></datalist>
            <p class="hint" id="hint-fileLocation">المكان الفعلي للملف داخل الأرشيف أو خزائن الحفظ. تظهر اقتراحات من المواقع المسجلة.</p>
            <p class="err" id="err-fileLocation" aria-live="polite"></p>
          </div>
        </div>
      </section>

      <!-- القسم الثاني: تصنيف الأحكام والقرارات -->
      <section class="section" aria-labelledby="sec-doc">
        <header class="section-head">
          <span class="section-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M12 3v18M5 21h14M6 7h12M6 7l-3 6a3 3 0 0 0 6 0L6 7Zm12 0-3 6a3 3 0 0 0 6 0l-3-6Z"/></svg></span>
          <div>
            <h2 id="sec-doc">تصنيف الأحكام والقرارات</h2>
            <p>اختر نوع المستند التنفيذي لتظهر الخيارات الخاصة به.</p>
          </div>
        </header>

        <fieldset class="field" data-field="documentType">
          <legend>نوع المستند التنفيذي <span class="req">*</span></legend>
          <div class="choices cols-3 doc-types" data-group="documentType"></div>
          <p class="err" id="err-documentType" aria-live="polite"></p>
        </fieldset>

        <div class="collapse" id="subtypeWrap" inert>
          <div class="collapse-in">
            <fieldset class="field subtype" data-field="documentSubtype">
              <legend><span id="subtypeTitle"></span> <span class="req">*</span></legend>
              <div class="choices" data-group="documentSubtype"></div>
              <p class="err" id="err-documentSubtype" aria-live="polite"></p>
            </fieldset>
          </div>
        </div>
      </section>

      <div class="actions">
        <button type="submit" class="btn btn-primary" id="saveBtn">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M7 3v5h8V3M7 21v-7h10v7"/></svg>
          <span>حفظ الملف</span>
        </button>
        <button type="button" class="btn btn-ghost" id="clearBtn">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
          <span>إفراغ الحقول</span>
        </button>
      </div>
    </form>`;

function ltr(text) {
  const b = document.createElement('bdi');
  b.dir = 'ltr';
  b.textContent = text;
  return b;
}

/** اقتراحات موقع الملف: المواقع المسجلة + مسارات هيكل الأرشيف */
async function loadLocationOptions(main) {
  try {
    const [locs, nodes] = await Promise.all([
      get('/api/files/locations', { pageSize: 200 }),
      get('/api/archive/nodes'),
    ]);
    const byId = new Map(nodes.items.map((n) => [n.id, n]));
    const path = (n) => { const parts = []; let c = n; let g = 0; while (c && g++ < 20) { parts.unshift(`${c.type} ${c.name}`); c = byId.get(c.parentId); } return parts.join(' - '); };
    const leaves = nodes.items.filter((n) => !nodes.items.some((m) => m.parentId === n.id)).map(path);
    const all = [...new Set([...locs.items.map((l) => l.location), ...leaves])].slice(0, 400);
    const dl = main.querySelector('#locationOptions');
    dl.replaceChildren(...all.map((v) => Object.assign(document.createElement('option'), { value: v })));
  } catch { /* الاقتراحات اختيارية */ }
}

function missingList(errors, values) {
  return FIELD_ORDER.filter((f) => errors[f]).map((f) =>
    (f === 'documentSubtype' ? subtypeLabelFor(values.documentType) : FIELD_LABELS[f])).join('، ');
}

function duplicatesHtml(items) {
  return `<ul class="dup-list">${items.map((d) => `<li>${caseRefHtml(d)} — ${esc(d.ownerName)} — ${esc(d.fileLocation)} <span class="muted">(سُجّل ${esc(fmtDate(d.createdAt))})</span></li>`).join('')}</ul>`;
}

function mountForm(main, ctx, { mode, file }) {
  const { toast, navigate } = ctx;
  const warn = main.querySelector('#dupWarning');
  const countEl = main.querySelector('#savedCount');
  let lastDuplicates = [];

  async function refreshCount() {
    if (!countEl) return; // وضع التعديل لا يعرض العدّاد
    try { countEl.textContent = num((await get('/api/stats')).total); } catch { countEl.textContent = '—'; }
  }

  const checkDuplicates = debounce(async (v) => {
    const number = String(v.caseNumber || '').trim();
    const year = String(v.caseYear || '').trim();
    if (!number || year.length !== 4) { warn.hidden = true; lastDuplicates = []; return; }
    try {
      const r = await get('/api/files/duplicates', { caseNumber: number, caseYear: year, calendar: v.caseYearCalendar, excludeId: file?.id });
      lastDuplicates = r.items;
      warn.hidden = !r.items.length;
      if (r.items.length) {
        warn.innerHTML = `${svg('warning')}<div><b>تنبيه: يوجد ${r.items.length === 1 ? 'سجل سابق' : `${r.items.length} سجلات سابقة`} بنفس رقم القضية وسنتها.</b>
          <span class="muted">يمكنك المتابعة إذا كان الملف الجديد مقصوداً لنفس القضية.</span>
          ${duplicatesHtml(r.items)}
          <button type="button" class="link-btn" data-open="${esc(r.items[0].id)}">عرض السجل السابق</button></div>`;
        warn.querySelector('[data-open]').addEventListener('click', (e) => openFileDetails(e.currentTarget.dataset.open, ctx));
      }
    } catch { /* الفحص الفوري اختياري؛ الخادم يفحص عند الحفظ */ }
  }, 350);

  async function send(values, confirmDuplicate) {
    const body = { ...values, confirmDuplicate };
    return mode === 'edit' ? put(`/api/files/${encodeURIComponent(file.id)}`, body) : post('/api/files', body);
  }

  const form = mountCaseFileForm(main.querySelector('#caseForm'), {
    validate: (v) => validateCaseFile(v),
    resetOnSuccess: mode !== 'edit',
    onCaseKeyChange: checkDuplicates,

    async onSubmit(values) {
      const local = validateCaseFile(values);
      if (!local.valid) {
        toast.show('error', 'لم يتم الحفظ — يرجى استكمال البيانات', [`الحقول المطلوب استكمالها أو تصحيحها: ${missingList(local.errors, values)}.`]);
        return { ok: false, errors: local.errors };
      }
      let confirmDuplicate = false;
      for (;;) {
        try {
          const r = await send(values, confirmDuplicate);
          const ref = caseRefParts(r.file);
          notifyDataChanged();
          if (mode === 'edit') {
            toast.show('success', 'تم حفظ التعديلات بنجاح', ['ملف القضية رقم ', ltr(ref.number), ` ${ref.code} باسم ${r.file.ownerName}.`]);
            navigate('files');
          } else {
            toast.show('success', 'تم حفظ الملف بنجاح', ['ملف القضية رقم ', ltr(ref.number), ` ${ref.code} باسم ${r.file.ownerName}.`]);
            warn.hidden = true;
            refreshCount();
          }
          return { ok: true, record: r.file };
        } catch (err) {
          if (err instanceof ApiError && err.status === 409 && err.body.code === 'DUPLICATE' && !confirmDuplicate) {
            const ok = await confirmDialog({
              title: 'يوجد سجل سابق بنفس رقم القضية',
              message: 'هذا الرقم والسنة مسجلان مسبقاً. هل تريد حفظ هذا الملف كملف إضافي لنفس القضية؟',
              details: duplicatesHtml(err.body.duplicates),
              confirmLabel: 'نعم، احفظ الملف',
            });
            if (!ok) return { ok: false };
            confirmDuplicate = true;
            continue;
          }
          if (err instanceof ApiError && err.body.errors) {
            toast.show('error', 'لم يتم الحفظ — يرجى استكمال البيانات', [`الحقول المطلوب استكمالها أو تصحيحها: ${missingList(err.body.errors, values)}.`]);
            return { ok: false, errors: err.body.errors };
          }
          toast.show('error', 'لم يتم الحفظ', [err.message]);
          return { ok: false };
        }
      }
    },

    onClear() {
      toast.show('info', mode === 'edit' ? 'تمت استعادة البيانات الأصلية للملف' : 'تم إفراغ الحقول');
    },
  });

  loadLocationOptions(main);
  refreshCount();
  return { form, get duplicates() { return lastDuplicates; } };
}

export function renderNewFile(main, ctx) {
  main.innerHTML = TEMPLATE;
  main.querySelector('#storageNotice')?.remove();
  mountForm(main, ctx, { mode: 'create' });
}

export async function renderEditFile(main, ctx) {
  if (!ctx.param) { ctx.navigate('files', { replace: true }); return; }
  main.innerHTML = '<div class="state state-loading"><span class="spinner"></span><span>جارٍ تحميل بيانات الملف…</span></div>';
  let file;
  try {
    file = (await get(`/api/files/${encodeURIComponent(ctx.param)}`)).file;
  } catch (err) {
    main.innerHTML = `<div class="blank-state">${svg('alert')}<h2>تعذّر فتح الملف</h2><p>${esc(err.message)}</p><a class="btn btn-ghost" href="#files">العودة إلى سجل الملفات</a></div>`;
    return;
  }
  main.innerHTML = TEMPLATE;
  main.querySelector('#storageNotice')?.remove();
  main.querySelector('.page-head p').textContent = 'عدّل بيانات الملف ثم احفظ التعديلات. تغيير موقع الملف يُسجَّل في سجل مواقع الملف.';
  main.querySelector('.stat').remove();
  main.querySelector('#saveBtn span').textContent = 'حفظ التعديلات';
  main.querySelector('#clearBtn span').textContent = 'التراجع عن التعديلات';
  const cancel = document.createElement('a');
  cancel.href = '#files';
  cancel.className = 'btn btn-ghost';
  cancel.textContent = 'إلغاء';
  main.querySelector('.actions').append(cancel);
  ctx.setTitle(`تعديل ملف القضية ${caseRefText(file)}`, [{ label: 'سجل الملفات', route: 'files' }, { label: 'تعديل بيانات ملف' }]);
  const { form } = mountForm(main, ctx, { mode: 'edit', file });
  form.setValues(file);
}
