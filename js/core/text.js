/**
 * أدوات معالجة النصوص العربية والأرقام
 */

/** تحويل الأرقام العربية-الهندية (٠-٩) والفارسية (۰-۹) إلى أرقام لاتينية (0-9) */
export function toLatinDigits(input) {
  return String(input ?? '').replace(/[٠-٩۰-۹]/g, (d) =>
    String(d.charCodeAt(0) & 0xf)
  );
}

/** إزالة المسافات الزائدة وتوحيدها إلى مسافة واحدة */
export function collapseSpaces(input) {
  return String(input ?? '').replace(/\s+/g, ' ').trim();
}

/** إبقاء الأرقام فقط (بعد تحويل الأرقام العربية) */
export function digitsOnly(input) {
  return toLatinDigits(input).replace(/\D+/g, '');
}

/** السنة الهجرية الحالية (تقويم أم القرى)، مع حساب تقريبي احتياطي */
export function currentHijriYear(now = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { year: 'numeric' }).formatToParts(now);
    const y = parseInt(parts.find((x) => x.type === 'year')?.value, 10);
    if (y > 1300) return y;
  } catch { /* fallback below */ }
  return Math.floor(((now.getFullYear() - 622) * 33) / 32) + 1;
}
