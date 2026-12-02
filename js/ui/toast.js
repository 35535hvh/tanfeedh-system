/**
 * رسائل التنبيه (Toast)
 * type: 'success' | 'error' | 'info'
 */
const ICONS = {
  success: '<path d="M20 6 9 17l-5-5"/>',
  error: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.5h.01"/>',
};

export function createToast(region) {
  let timer = null;

  function hide() {
    region.classList.remove('show');
  }

  /**
   * @param {'success'|'error'|'info'} type
   * @param {string} title
   * @param {(string|Node)[]} [parts] نص أو عناصر DOM (لا يُستخدم innerHTML مع بيانات المستخدم)
   */
  function show(type, title, parts = []) {
    clearTimeout(timer);
    region.className = `toast toast-${type}`;
    region.setAttribute('role', type === 'error' ? 'alert' : 'status');

    const icon = document.createElement('span');
    icon.className = 'toast-icon';
    icon.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[type]}</svg>`;

    const body = document.createElement('div');
    body.className = 'toast-body';
    const strong = document.createElement('strong');
    strong.textContent = title;
    body.append(strong);
    if (parts.length) {
      const p = document.createElement('p');
      p.append(...parts);
      body.append(p);
    }

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'toast-close';
    close.setAttribute('aria-label', 'إغلاق التنبيه');
    close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
    close.addEventListener('click', hide);

    region.replaceChildren(icon, body, close);
    requestAnimationFrame(() => region.classList.add('show'));
    timer = setTimeout(hide, type === 'error' ? 7000 : 5000);
  }

  return { show, hide };
}
