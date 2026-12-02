/**
 * مكوّن نموذج إضافة ملف قضية (Case File Form Component)
 * ------------------------------------------------------------
 * مسؤول عن: بناء الخيارات من ملف التعريف، الحقول الشرطية،
 * عرض أخطاء التحقق، وإفراغ النموذج. لا يعرف شيئاً عن التخزين.
 */
import {
  CASE_TYPES,
  DEFAULT_YEAR_CALENDAR,
  DOCUMENT_TYPES,
  FIELD_ORDER,
  YEAR_CALENDARS,
  findDocumentType,
  findYearCalendar,
} from '../config/caseFile.schema.js';
import { digitsOnly } from '../core/text.js';
import { caseRefParts } from '../core/caseRef.js';

const DOC_ICONS = {
  judgment: '<path d="M12 3v18M5 21h14M6 7h12M6 7l-3 6a3 3 0 0 0 6 0L6 7Zm12 0-3 6a3 3 0 0 0 6 0l-3-6Z"/>',
  decision: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
  admin_order: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8M8 13h8M8 17h5"/>',
};

/** إنشاء مجموعة أزرار اختيار (radio) من قائمة خيارات */
function renderChoices(container, name, options, { icons, defaultValue } = {}) {
  const nodes = options.map((opt) => {
    const label = document.createElement('label');
    label.className = 'choice';

    const input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.value = opt.value;
    input.id = `${name}-${opt.value}`;
    if (opt.value === defaultValue) input.checked = input.defaultChecked = true; // تعود إليه عند الإفراغ

    const box = document.createElement('span');
    box.className = 'choice-box';
    if (icons?.[opt.value]) {
      const ic = document.createElement('span');
      ic.className = 'choice-icon';
      ic.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[opt.value]}</svg>`;
      box.append(ic);
    }
    const mark = document.createElement('span');
    mark.className = 'choice-mark';
    mark.setAttribute('aria-hidden', 'true');
    const text = document.createElement('span');
    text.className = 'choice-text';
    text.textContent = opt.label;
    box.append(text, mark);

    label.append(input, box);
    return label;
  });
  container.replaceChildren(...nodes);
}

/**
 * @param {HTMLFormElement} form
 * @param {{ onSubmit, onClear?, validate, onCaseKeyChange?, resetOnSuccess?: boolean }} opts
 *   onCaseKeyChange(values): يُستدعى عند تغيير رقم القضية أو سنتها أو تقويمها (لفحص التكرار)
 */
export function mountCaseFileForm(form, { onSubmit, onClear, validate, onCaseKeyChange, resetOnSuccess = true }) {
  const $ = (sel) => form.querySelector(sel);
  const el = {
    ownerName: form.elements.ownerName,
    caseNumber: form.elements.caseNumber,
    caseYear: form.elements.caseYear,
    fileLocation: form.elements.fileLocation,
    caseTypeGroup: $('[data-group="caseType"]'),
    docTypeGroup: $('[data-group="documentType"]'),
    subWrap: $('#subtypeWrap'),
    subTitle: $('#subtypeTitle'),
    subGroup: $('[data-group="documentSubtype"]'),
    calendarGroup: $('[data-group="caseYearCalendar"]'),
    yearHint: $('#hint-caseYear'),
    preview: $('#caseRefPreview'),
    codePreview: $('#caseCodePreview'),
    saveBtn: $('#saveBtn'),
    clearBtn: $('#clearBtn'),
  };

  let attempted = false; // بعد أول محاولة حفظ يصبح التحقق فورياً
  let busy = false;

  renderChoices(el.caseTypeGroup, 'caseType', CASE_TYPES);
  renderChoices(el.calendarGroup, 'caseYearCalendar', YEAR_CALENDARS, { defaultValue: DEFAULT_YEAR_CALENDAR });
  renderChoices(el.docTypeGroup, 'documentType', DOCUMENT_TYPES, { icons: DOC_ICONS });
  setDocumentType('');

  // ---------- الحقول الشرطية ----------
  function setDocumentType(value) {
    const def = findDocumentType(value);
    if (!def) {
      el.subWrap.classList.remove('open');
      el.subWrap.inert = true;
      el.subGroup.replaceChildren(); // لا تبقى أي قيمة فرعية سابقة
      el.subTitle.textContent = '';
      return;
    }
    el.subTitle.textContent = def.subtypeTitle;
    renderChoices(el.subGroup, 'documentSubtype', def.subtypes);
    el.subGroup.dataset.count = String(def.subtypes.length);
    el.subGroup.classList.remove('swap');
    void el.subGroup.offsetWidth; // إعادة تشغيل الحركة عند التبديل
    el.subGroup.classList.add('swap');
    el.subWrap.inert = false;
    el.subWrap.classList.add('open');
  }

  // ---------- القيم ----------
  function getValues() {
    const fd = new FormData(form);
    return {
      ownerName: fd.get('ownerName') ?? '',
      caseNumber: fd.get('caseNumber') ?? '',
      caseYear: fd.get('caseYear') ?? '',
      caseYearCalendar: fd.get('caseYearCalendar') ?? DEFAULT_YEAR_CALENDAR,
      caseType: fd.get('caseType') ?? '',
      fileLocation: fd.get('fileLocation') ?? '',
      documentType: fd.get('documentType') ?? '',
      documentSubtype: fd.get('documentSubtype') ?? '',
    };
  }

  function updateCalendar() {
    const cal = findYearCalendar(new FormData(form).get('caseYearCalendar')) || YEAR_CALENDARS[0];
    el.caseYear.placeholder = cal.placeholder;
    el.yearHint.textContent = `بالتقويم ال${cal.value === 'hijri' ? 'هجري' : 'ميلادي'}`;
  }

  /** معاينة الرقم النهائي: «رقم - سنة» + رمز نوع القضية (ج.ج / غ.ج) */
  function updatePreview() {
    const v = getValues();
    const n = el.caseNumber.value.replace(/^0+(?=\d)/, '');
    const { number, code } = caseRefParts({ ...v, caseNumber: n });
    el.preview.textContent = number || '— - —';
    el.codePreview.textContent = code;
    el.preview.closest('.case-ref').classList.toggle('filled', Boolean(n && v.caseYear));
  }

  // ---------- الأخطاء ----------
  function fieldContainer(name) {
    return form.querySelector(`[data-field="${name}"]`);
  }

  function showErrors(errors) {
    for (const name of FIELD_ORDER) {
      const box = fieldContainer(name);
      const msg = form.querySelector(`#err-${name}`);
      const text = errors[name] || '';
      if (msg) msg.textContent = text;
      if (box) box.classList.toggle('has-error', Boolean(text));
      const input = form.elements[name];
      if (input && 'setAttribute' in input) {
        input.setAttribute('aria-invalid', text ? 'true' : 'false');
      }
    }
  }

  function firstInvalid(errors) {
    return FIELD_ORDER.find((n) => errors[n]);
  }

  function focusField(name) {
    const box = fieldContainer(name);
    const target =
      box?.querySelector('input:not([type=radio])') ||
      box?.querySelector('input[type=radio]:checked') ||
      box?.querySelector('input[type=radio]');
    box?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    target?.focus({ preventScroll: true });
  }

  function liveValidate() {
    if (attempted) showErrors(validate(getValues()).errors);
  }

  // ---------- الأحداث ----------
  for (const input of [el.caseNumber, el.caseYear]) {
    input.addEventListener('input', () => {
      const clean = digitsOnly(input.value); // يقبل ١٢٣ ويحوّلها إلى 123
      if (clean !== input.value) input.value = clean;
      updatePreview();
      onCaseKeyChange?.(getValues());
    });
  }

  form.addEventListener('change', (e) => {
    if (e.target.name === 'documentType') setDocumentType(e.target.value);
    if (e.target.name === 'caseYearCalendar') updateCalendar();
    if (e.target.name === 'caseType' || e.target.name === 'caseYearCalendar') updatePreview();
    if (e.target.name === 'caseYearCalendar') onCaseKeyChange?.(getValues());
    liveValidate();
  });
  form.addEventListener('input', liveValidate);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (busy) return;
    attempted = true;
    busy = true;
    el.saveBtn.disabled = true;
    el.saveBtn.classList.add('loading');
    try {
      const result = await onSubmit(getValues());
      if (result.ok) {
        if (resetOnSuccess) reset();
      } else if (result.errors) {
        showErrors(result.errors);
        const first = firstInvalid(result.errors);
        if (first) focusField(first);
      }
    } finally {
      busy = false;
      el.saveBtn.disabled = false;
      el.saveBtn.classList.remove('loading');
    }
  });

  el.clearBtn.addEventListener('click', () => {
    reset();
    onClear?.();
  });

  let initialValues = null; // في وضع التعديل: «إفراغ» يعيد القيم الأصلية

  function reset() {
    form.reset();
    attempted = false;
    setDocumentType('');
    showErrors({});
    if (initialValues) applyValues(initialValues);
    updateCalendar();
    updatePreview();
    onCaseKeyChange?.(getValues());
    el.ownerName.focus({ preventScroll: true });
  }

  function check(name, value) {
    const input = form.querySelector(`input[name="${name}"][value="${CSS.escape(String(value))}"]`);
    if (input) input.checked = true;
  }

  function applyValues(v) {
    el.ownerName.value = v.ownerName ?? '';
    el.caseNumber.value = v.caseNumber ?? '';
    el.caseYear.value = v.caseYear ?? '';
    el.fileLocation.value = v.fileLocation ?? '';
    check('caseYearCalendar', v.caseYearCalendar || DEFAULT_YEAR_CALENDAR);
    check('caseType', v.caseType);
    check('documentType', v.documentType);
    setDocumentType(v.documentType);
    check('documentSubtype', v.documentSubtype);
  }

  /** تعبئة النموذج ببيانات ملف موجود (وضع التعديل) */
  function setValues(v) {
    initialValues = { ...v };
    form.reset();
    applyValues(v);
    updateCalendar();
    updatePreview();
  }

  /** عرض أخطاء قادمة من الخادم */
  function setErrors(errors) {
    attempted = true;
    showErrors(errors);
    const first = firstInvalid(errors);
    if (first) focusField(first);
  }

  updateCalendar();
  updatePreview();
  return { reset, getValues, setValues, setErrors };
}
