/**
 * النوافذ المنبثقة (Dialogs) — مبنية على عنصر <dialog> الأصلي:
 * يحبس التركيز، يُغلق بـ Esc، ويعمل مع قارئات الشاشة.
 */
import { esc } from '../format.js';
import { svg } from '../icons.js';

/**
 * @param {{ title:string, body:string|Node, size?:'sm'|'md'|'lg',
 *           actions?: {label:string, kind?:'primary'|'danger'|'ghost', icon?:string, onClick?:(ctx)=>any}[] }} opts
 *   onClick تعيد false لإبقاء النافذة مفتوحة (مثلاً عند وجود أخطاء تحقق)
 * @returns {{ el: HTMLDialogElement, body: HTMLElement, close: () => void, closed: Promise<any> }}
 */
export function openDialog({ title, body, size = 'md', actions = [{ label: 'إغلاق', kind: 'ghost' }] }) {
  const dlg = document.createElement('dialog');
  dlg.className = `dlg dlg-${size}`;
  dlg.setAttribute('aria-labelledby', 'dlg-title');
  dlg.innerHTML = `
    <div class="dlg-head">
      <h2 id="dlg-title">${esc(title)}</h2>
      <button type="button" class="icon-btn dlg-x" aria-label="إغلاق">${svg('close')}</button>
    </div>
    <div class="dlg-body"></div>
    <div class="dlg-foot"></div>`;
  const bodyEl = dlg.querySelector('.dlg-body');
  if (typeof body === 'string') bodyEl.innerHTML = body; else if (body) bodyEl.append(body);

  let resolveClosed;
  const closed = new Promise((r) => { resolveClosed = r; });
  let result;
  const close = (value) => { result = value; dlg.close(); };
  dlg.addEventListener('close', () => { dlg.remove(); resolveClosed(result); });
  dlg.querySelector('.dlg-x').addEventListener('click', () => close());

  const foot = dlg.querySelector('.dlg-foot');
  for (const a of actions) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `btn btn-${a.kind || 'ghost'}`;
    b.innerHTML = `${a.icon ? svg(a.icon) : ''}<span>${esc(a.label)}</span>`;
    b.addEventListener('click', async () => {
      if (!a.onClick) return close(a.value);
      b.disabled = true;
      try {
        const r = await a.onClick({ close, body: bodyEl, dialog: dlg });
        if (r !== false) close(r ?? a.value);
      } finally {
        b.disabled = false;
      }
    });
    foot.append(b);
  }
  if (!actions.length) foot.remove();
  document.body.append(dlg);
  dlg.showModal();
  return { el: dlg, body: bodyEl, close, closed };
}

/** نافذة تأكيد. تعيد Promise<boolean> */
export function confirmDialog({ title, message, confirmLabel = 'تأكيد', danger = false, details = '' }) {
  const d = openDialog({
    title,
    size: 'sm',
    body: `<div class="confirm ${danger ? 'confirm-danger' : ''}">
      <span class="confirm-icon">${svg(danger ? 'warning' : 'info')}</span>
      <div><p>${esc(message)}</p>${details}</div></div>`,
    actions: [
      { label: 'إلغاء', kind: 'ghost', value: false },
      { label: confirmLabel, kind: danger ? 'danger' : 'primary', value: true },
    ],
  });
  return d.closed.then((v) => v === true);
}

/** عرض أخطاء التحقق القادمة من الخادم على حقول نموذج داخل نافذة */
export function showFieldErrors(root, errors = {}) {
  root.querySelectorAll('[data-err]').forEach((el) => {
    const msg = errors[el.dataset.err] || '';
    el.textContent = msg;
    el.closest('.field')?.classList.toggle('has-error', Boolean(msg));
  });
}
