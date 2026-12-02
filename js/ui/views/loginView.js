/**
 * واجهة تسجيل الدخول (Login View) — البوابة الرئيسية للنظام
 */
import { BRAND } from '../../config/app.config.js';
import { digitsOnly } from '../../core/text.js';
import { svg } from '../icons.js';

function logoMarkup() {
  // مساحة مخصصة لشعار النيابة العامة: ضع المسار في BRAND.logoSrc
  return BRAND.logoSrc
    ? `<img class="logo-img" src="${BRAND.logoSrc}" alt="شعار النيابة العامة">`
    : `<span class="logo-mark" title="مساحة شعار النيابة العامة">${svg('scales')}</span>`;
}

export function renderLogin(root, { session: auth, navigate, toast }) {
  root.innerHTML = `
  <div class="login-page">
    <div class="login-bg" aria-hidden="true"></div>
    <main class="login-main">
      <section class="login-card" aria-labelledby="login-title">
        <div class="logo-slot">${logoMarkup()}</div>
        <h1 id="login-title">${BRAND.systemName}</h1>
        <p class="login-org">${BRAND.orgLine}</p>

        <form id="loginForm" class="login-form" novalidate>
          <div class="login-alert" id="loginAlert" role="alert" hidden>
            ${svg('alert')}<span id="loginAlertText"></span>
          </div>

          <div class="field" data-field="userId">
            <label for="userId">رقم المستخدم</label>
            <div class="control has-icon">
              ${svg('user')}
              <input id="userId" name="userId" type="text" inputmode="numeric" dir="ltr"
                     autocomplete="username" maxlength="20" placeholder="User ID"
                     aria-describedby="err-userId">
            </div>
            <p class="err" id="err-userId" aria-live="polite"></p>
          </div>

          <div class="field" data-field="password">
            <label for="password">كلمة المرور</label>
            <div class="control has-icon has-action">
              ${svg('lock')}
              <input id="password" name="password" type="password" dir="ltr"
                     autocomplete="current-password" maxlength="128" placeholder="••••••••"
                     aria-describedby="err-password">
              <button type="button" class="pw-toggle" id="pwToggle" aria-pressed="false" aria-label="إظهار كلمة المرور">
                ${svg('eye', 'i-show')}${svg('eyeOff', 'i-hide')}
              </button>
            </div>
            <p class="err" id="err-password" aria-live="polite"></p>
          </div>

          <button type="submit" class="btn btn-primary btn-block" id="loginBtn">
            ${svg('login')}<span>تسجيل الدخول</span>
          </button>
        </form>

        <p class="login-foot">${svg('shield')}<span>الدخول مخصص للمستخدمين المصرّح لهم فقط.</span></p>
      </section>
    </main>
  </div>`;

  const form = root.querySelector('#loginForm');
  const userId = form.elements.userId;
  const password = form.elements.password;
  const btn = root.querySelector('#loginBtn');
  const alertBox = root.querySelector('#loginAlert');
  const alertText = root.querySelector('#loginAlertText');
  const toggle = root.querySelector('#pwToggle');

  const setFieldError = (name, msg) => {
    root.querySelector(`#err-${name}`).textContent = msg;
    root.querySelector(`[data-field="${name}"]`).classList.toggle('has-error', Boolean(msg));
    form.elements[name].setAttribute('aria-invalid', msg ? 'true' : 'false');
  };
  const showAlert = (msg) => {
    alertText.textContent = msg;
    alertBox.hidden = !msg;
    if (msg) { alertBox.classList.remove('shake'); void alertBox.offsetWidth; alertBox.classList.add('shake'); }
  };

  userId.addEventListener('input', () => {
    const clean = digitsOnly(userId.value);
    if (clean !== userId.value) userId.value = clean;
    if (clean) setFieldError('userId', '');
  });
  password.addEventListener('input', () => { if (password.value) setFieldError('password', ''); });

  toggle.addEventListener('click', () => {
    const show = password.type === 'password';
    password.type = show ? 'text' : 'password';
    toggle.setAttribute('aria-pressed', String(show));
    toggle.setAttribute('aria-label', show ? 'إخفاء كلمة المرور' : 'إظهار كلمة المرور');
    password.focus({ preventScroll: true });
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (btn.disabled) return;
    showAlert('');
    const missingId = !userId.value.trim();
    const missingPw = !password.value;
    setFieldError('userId', missingId ? 'يرجى إدخال رقم المستخدم.' : '');
    setFieldError('password', missingPw ? 'يرجى إدخال كلمة المرور.' : '');
    if (missingId || missingPw) {
      (missingId ? userId : password).focus();
      return;
    }

    btn.disabled = true;
    btn.classList.add('loading');
    btn.querySelector('span').textContent = 'جارٍ التحقق…';
    try {
      // التحقق من كلمة المرور يتم في الخادم فقط
      const result = await auth.login(userId.value, password.value);
      if (result.ok) {
        toast.hide();
        navigate('dashboard');
        return;
      }
      showAlert(result.message);
      password.value = '';
      password.focus();
    } catch {
      showAlert('تعذّر إتمام تسجيل الدخول، حاول مرة أخرى.');
    } finally {
      btn.disabled = false;
      btn.classList.remove('loading');
      const label = btn.querySelector('span');
      if (label) label.textContent = 'تسجيل الدخول';
    }
  });

  userId.focus();
}
