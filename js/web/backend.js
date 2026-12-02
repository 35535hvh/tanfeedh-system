/**
 * نسخة الويب: خادم داخل الصفحة (In-page backend)
 * ------------------------------------------------------------
 * يقدّم نفس واجهة /api التي يقدّمها خادم Node.js، بنفس قواعد التحقق والصلاحيات وسجل العمليات،
 * لكن البيانات تُحفظ في متصفح المستخدم (localStorage) بدل قاعدة بيانات الخادم.
 * الغرض: تجربة النظام كاملاً من رابط ويب. للاستخدام الفعلي متعدد المستخدمين: نسخة الخادم (server/).
 */
import { validateCaseFile } from '../core/validators.js';
import { formatCaseRef, caseRefText } from '../core/caseRef.js';
import { normalizeArabic } from '../core/arabic.js';
import { toLatinDigits } from '../core/text.js';
import { reportToXlsx } from '../core/reportExport.js';
import { CASE_TYPES, DOCUMENT_TYPES, findCaseType, findDocumentType, findYearCalendar } from '../config/caseFile.schema.js';
import { findRole, sanitizePermissions, PERMISSIONS, ROLES } from '../config/permissions.js';
import { USER_ID_RULES } from '../config/app.config.js';
import { SETTINGS, SETTINGS_DEFAULTS, validateSetting } from '../config/settings.schema.js';
import { AUDIT_ACTIONS } from '../config/auditActions.js';
import { findReportType } from '../config/reports.js';
import { SEED_USERS } from '../config/seedUsers.js';
import { hashPassword, verifyPassword, DUMMY_PASSWORD_RECORD } from '../security/password.js';

const DB_KEY = 'tanfeedh.web.db.v1';
const BACKUPS_KEY = 'tanfeedh.web.backups.v1';
const SESSION_KEY = 'tanfeedh.web.session';
const ALL_SUBTYPES = DOCUMENT_TYPES.flatMap((d) => d.subtypes.map((s) => s.value));

class HttpError extends Error {
  constructor(status, message, extra = {}) { super(message); this.status = status; this.extra = extra; }
}
const bad = (m, e) => new HttpError(400, m, e);
const notFound = (m = 'العنصر المطلوب غير موجود.') => new HttpError(404, m);

// ---------------- التخزين ----------------
let db;
let persistent = true;
const fresh = () => ({ users: [], files: [], history: [], audit: [], settings: {}, nodes: [], sessions: {}, seq: { audit: 0, history: 0, node: 0, file: 0 } });

function storage(kind) {
  try { const s = kind === 'session' ? sessionStorage : localStorage; s.setItem('__p', '1'); s.removeItem('__p'); return s; } catch { return null; }
}
const local = storage('local');
let memToken = null;

function load() {
  try { db = local && JSON.parse(local.getItem(DB_KEY)); } catch { db = null; }
  if (!db || !Array.isArray(db.files)) db = fresh();
  persistent = Boolean(local);
}
function save() {
  if (!local) return;
  try { local.setItem(DB_KEY, JSON.stringify(db)); } catch { throw new HttpError(507, 'مساحة التخزين في المتصفح ممتلئة. لم تُحفظ العملية.'); }
}
const nowIso = () => new Date().toISOString();

// ---------------- سجل العمليات (إضافة فقط) ----------------
function audit({ user, action, entityType = null, entityId = null, summary, details = null }) {
  if (!AUDIT_ACTIONS[action]) throw new Error(`Unknown audit action ${action}`);
  db.audit.push({ id: ++db.seq.audit, at: nowIso(), userId: user?.userId ?? null, userName: user?.name ?? null, action, entityType, entityId: entityId == null ? null : String(entityId), summary, details, ip: null });
}

// ---------------- الإعدادات ----------------
const settings = () => ({ ...SETTINGS_DEFAULTS, ...db.settings });

// ---------------- المستخدمون والجلسات ----------------
const pubUser = (u) => { if (!u) return null; const { password, ...rest } = u; return rest; };
const findUser = (id) => db.users.find((u) => u.userId === id) || null;
const permLabels = (keys) => keys.map((k) => PERMISSIONS.find((p) => p.key === k)?.label || k);
const activeAdminsExcept = (id) => db.users.filter((u) => u.userId !== id && u.status === 'active' && u.permissions.includes('users.manage')).length;

function ensureSeed() {
  if (db.users.length) return;
  const admin = ROLES.find((r) => r.value === 'admin');
  for (const u of SEED_USERS) {
    db.users.push({ userId: u.userId, name: u.name || 'مدير النظام', role: 'admin', permissions: [...admin.permissions], status: 'active',
      password: u.password, createdAt: u.createdAt, updatedAt: u.updatedAt, passwordChangedAt: u.passwordChangedAt, lastLoginAt: null });
  }
  save();
}

// رمز الجلسة مشترك بين نوافذ المتصفح (كملف الجلسة في نسخة الخادم)، وينتهي بالخروج أو بانتهاء المدة
const getToken = () => (local ? local.getItem(SESSION_KEY) : memToken);
const setToken = (t) => { if (local) { if (t) local.setItem(SESSION_KEY, t); else local.removeItem(SESSION_KEY); } else memToken = t; };

function sessionUser() {
  const t = getToken();
  const s = t && db.sessions[t];
  if (!s) return null;
  if (s.expiresAt <= Date.now()) { delete db.sessions[t]; save(); return null; }
  const u = findUser(s.userId);
  if (!u || u.status !== 'active') return null;
  return { ...pubUser(u), token: t };
}

const attempts = new Map();
async function login(body) {
  const userId = toLatinDigits(String(body.userId ?? '')).trim();
  const password = body.password;
  if (!userId || typeof password !== 'string' || !password) throw bad('يرجى إدخال رقم المستخدم وكلمة المرور.');
  const a = attempts.get(userId);
  if (a && Date.now() - a.first < 15 * 60000 && a.count >= 5) throw new HttpError(429, 'تم تجاوز عدد المحاولات المسموح. يرجى المحاولة بعد 15 دقيقة.');
  const u = findUser(userId);
  const ok = await verifyPassword(password, u ? u.password : DUMMY_PASSWORD_RECORD);
  if (!u || !ok || u.status !== 'active') {
    if (!a || Date.now() - a.first > 15 * 60000) attempts.set(userId, { count: 1, first: Date.now() }); else a.count += 1;
    audit({ user: null, action: 'auth.login_failed', entityType: 'user', entityId: userId, summary: `محاولة دخول فاشلة برقم المستخدم ${userId}` });
    const err = new HttpError(401, 'رقم المستخدم أو كلمة المرور غير صحيحة.');
    err.commit = true; // تبقى محاولة الدخول الفاشلة في سجل العمليات
    throw err;
  }
  attempts.delete(userId);
  const token = [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
  const now = Date.now();
  for (const [k, s] of Object.entries(db.sessions)) if (s.expiresAt <= now) delete db.sessions[k];
  db.sessions[token] = { userId, expiresAt: now + settings()['users.sessionHours'] * 3600000 };
  u.lastLoginAt = new Date(now).toISOString();
  audit({ user: u, action: 'auth.login', entityType: 'user', entityId: userId, summary: `تسجيل دخول المستخدم ${userId}` });
  save();
  setToken(token);
  return { user: pubUser(u) };
}

function validateName(name) {
  const v = String(name ?? '').replace(/\s+/g, ' ').trim();
  if (v.length < 2) return { error: 'يرجى إدخال اسم المستخدم.' };
  if (v.length > 80) return { error: 'اسم المستخدم أطول من المسموح.' };
  return { value: v };
}
function checkPassword(pw) {
  const min = settings()['users.passwordMinLength'];
  if (typeof pw !== 'string' || pw.length < min) return `كلمة المرور يجب ألا تقل عن ${min} أحرف.`;
  if (pw.length > 128) return 'كلمة المرور أطول من المسموح.';
  return null;
}

// ---------------- الملفات ----------------
const pubFile = (f) => { if (!f) return null; const { ownerNameNorm, fileLocationNorm, _seq, ...rest } = f; return rest; };

function filterFiles(q = {}, { deleted = false } = {}) {
  const name = normalizeArabic(q.name || '');
  const parts = name ? name.split(' ') : [];
  const number = toLatinDigits(q.caseNumber || '').trim();
  if (number && !/^\d+$/.test(number)) throw bad('رقم القضية في البحث يجب أن يكون أرقاماً.');
  const year = toLatinDigits(q.caseYear || '').trim();
  if (year && !/^\d{4}$/.test(year)) throw bad('سنة القضية في البحث يجب أن تكون أربعة أرقام.');
  const cal = q.calendar && findYearCalendar(q.calendar) ? q.calendar : null;
  const ct = q.caseType && findCaseType(q.caseType) ? q.caseType : null;
  const dt = q.documentType && findDocumentType(q.documentType) ? q.documentType : null;
  const subs = [q.judgment, q.decision, q.adminOrder, q.subtype].filter((v) => ALL_SUBTYPES.includes(v));
  const loc = normalizeArabic(q.location || '');
  const dateField = deleted ? 'deletedAt' : 'createdAt';
  return db.files.filter((f) => (deleted ? f.deletedAt : !f.deletedAt)
    && parts.every((p) => f.ownerNameNorm.includes(p))
    && (!number || f.caseNumber === Number(number))
    && (!year || f.caseYear === Number(year))
    && (!cal || f.caseYearCalendar === cal)
    && (!ct || f.caseType === ct)
    && (!dt || f.documentType === dt)
    && (!subs.length || subs.includes(f.documentSubtype))
    && (!loc || f.fileLocationNorm.includes(loc))
    && (q.locationExact == null || q.locationExact === '' || f.fileLocation === q.locationExact)
    && (!q.from || f[dateField] >= q.from)
    && (!q.to || f[dateField] <= q.to));
}

const cmpStr = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), 'ar');
const SORTS = {
  created: (a, b) => cmpStr(a.createdAt, b.createdAt),
  ownerName: (a, b) => cmpStr(a.ownerName, b.ownerName),
  caseRef: (a, b) => a.caseYear - b.caseYear || a.caseNumber - b.caseNumber,
  caseType: (a, b) => cmpStr(a.caseType, b.caseType),
  documentType: (a, b) => cmpStr(a.documentType, b.documentType),
  documentSubtype: (a, b) => cmpStr(a.documentSubtype, b.documentSubtype),
  fileLocation: (a, b) => cmpStr(a.fileLocation, b.fileLocation),
  deleted: (a, b) => cmpStr(a.deletedAt, b.deletedAt),
};
function paginate(rows, q, defSize = 25) {
  const page = Math.max(1, parseInt(q.get('page'), 10) || 1);
  const pageSize = Math.min(200, Math.max(5, parseInt(q.get('pageSize'), 10) || defSize));
  return { total: rows.length, page, pageSize, items: rows.slice((page - 1) * pageSize, page * pageSize) };
}
function sortRows(rows, sort, dir) {
  const fn = SORTS[sort] || SORTS.created;
  const d = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => (fn(a, b) || a._seq - b._seq) * d);
}
const getFile = (id, includeDeleted = false) => {
  const f = db.files.find((x) => x.id === String(id));
  if (!f || (!includeDeleted && f.deletedAt)) throw notFound('الملف غير موجود.');
  return f;
};
const historyOf = (id) => db.history.filter((h) => h.fileId === id).sort((a, b) => cmpStr(b.movedAt, a.movedAt) || b.id - a.id)
  .map(({ oldLocation, newLocation, movedAt, movedBy }) => ({ oldLocation, newLocation, movedAt, movedBy }));
function duplicates({ caseNumber, caseYear, caseYearCalendar = 'gregorian', excludeId = null }) {
  const n = Number(toLatinDigits(caseNumber)); const y = Number(toLatinDigits(caseYear));
  if (!n || !y) return [];
  return db.files.filter((f) => !f.deletedAt && f.caseNumber === n && f.caseYear === y && f.caseYearCalendar === (caseYearCalendar || 'gregorian') && f.id !== excludeId)
    .sort((a, b) => cmpStr(a.createdAt, b.createdAt)).slice(0, 20).map(pubFile);
}
function validateOrThrow(input) {
  const r = validateCaseFile(input);
  if (!r.valid) throw bad('يرجى استكمال البيانات المطلوبة أو تصحيحها.', { errors: r.errors });
  return r.value;
}
const FIELD_LABELS = { ownerName: 'اسم صاحب القضية', caseRef: 'رقم القضية', caseType: 'نوع القضية', fileLocation: 'موقع الملف', documentType: 'نوع المستند التنفيذي', documentSubtype: 'التصنيف الفرعي' };
function labelOf(field, value, file) {
  if (field === 'caseType') return CASE_TYPES.find((c) => c.value === value)?.label ?? value;
  if (field === 'documentType') return findDocumentType(value)?.label ?? value;
  if (field === 'documentSubtype') return findDocumentType(file.documentType)?.subtypes.find((s) => s.value === value)?.label ?? value;
  if (field === 'caseRef') return caseRefText(file);
  return value;
}
function makeFile(v, extra) {
  return { ...extra, ownerName: v.ownerName, ownerNameNorm: normalizeArabic(v.ownerName), caseNumber: v.caseNumber, caseYear: v.caseYear,
    caseYearCalendar: v.caseYearCalendar, caseType: v.caseType, caseRef: formatCaseRef(v), fileLocation: v.fileLocation,
    fileLocationNorm: normalizeArabic(v.fileLocation), documentType: v.documentType, documentSubtype: v.documentSubtype };
}

function stats() {
  const byCaseType = Object.fromEntries(CASE_TYPES.map((c) => [c.value, 0]));
  const byDocumentType = Object.fromEntries(DOCUMENT_TYPES.map((d) => [d.value, 0]));
  const bySubtype = Object.fromEntries(ALL_SUBTYPES.map((s) => [s, 0]));
  let total = 0; let trash = 0; let last = null;
  for (const f of db.files) {
    const t = f.updatedAt || f.createdAt;
    if (!last || t > last) last = t;
    if (f.deletedAt) { trash += 1; continue; }
    total += 1; byCaseType[f.caseType] += 1; byDocumentType[f.documentType] += 1; bySubtype[f.documentSubtype] += 1;
  }
  return { total, byCaseType, byDocumentType, bySubtype, trash, lastChangeAt: last };
}

// ---------------- الأرشيف ----------------
function nodePath(id) {
  const parts = []; let c = db.nodes.find((n) => n.id === id); let g = 0;
  while (c && g++ < 50) { parts.unshift(`${c.type} ${c.name}`); const pid = c.parentId; c = pid ? db.nodes.find((n) => n.id === pid) : null; }
  return parts.join(' - ');
}
function validateNode(input) {
  const errors = {};
  const type = String(input.type ?? '').trim();
  if (!settings()['archive.nodeTypes'].includes(type)) errors.type = 'يرجى اختيار نوع الموضع.';
  const name = String(input.name ?? '').replace(/\s+/g, ' ').trim();
  if (!name) errors.name = 'يرجى إدخال اسم أو رقم الموضع.'; else if (name.length > 60) errors.name = 'الاسم أطول من المسموح.';
  if (Object.keys(errors).length) throw bad('يرجى تصحيح البيانات.', { errors });
  return { type, name, notes: String(input.notes ?? '').trim().slice(0, 300) };
}

// ---------------- التقارير ----------------
function buildReport(type, q, user) {
  const def = findReportType(type);
  if (!def) throw bad('نوع التقرير غير معروف.');
  const iso = (v) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : null);
  const from = iso(q.get('from')); const to = iso(q.get('to'));
  if (from && to && from > to) throw bad('تاريخ البداية بعد تاريخ النهاية.');
  let rows = filterFiles({ ...def.filter, from, to });
  rows = def.groupBy
    ? [...rows].sort((a, b) => cmpStr(a.fileLocation, b.fileLocation) || cmpStr(a.createdAt, b.createdAt))
    : [...rows].sort((a, b) => cmpStr(a.createdAt, b.createdAt) || a._seq - b._seq);
  rows = rows.map(pubFile);
  const groups = def.groupBy
    ? Object.entries(rows.reduce((acc, r) => ((acc[r.fileLocation] ||= []).push(r), acc), {})).map(([location, items]) => ({ location, count: items.length }))
    : null;
  return { type: def.value, title: def.title, orgName: settings()['system.orgName'], from, to, generatedAt: nowIso(),
    generatedBy: { userId: user.userId, name: user.name }, total: rows.length, groups, rows };
}

// ---------------- النسخ الاحتياطي ----------------
function readBackups() { try { return JSON.parse(local?.getItem(BACKUPS_KEY) || '[]'); } catch { return []; } }
function writeBackups(list) {
  try { local?.setItem(BACKUPS_KEY, JSON.stringify(list)); } catch { throw new HttpError(507, 'مساحة التخزين في المتصفح لا تتسع لنسخة جديدة. احذف نسخاً قديمة أو نزّلها.'); }
}
const stamp = () => { const d = new Date(); const p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
function createBackup(kind, user) {
  const list = readBackups();
  let name = `backup-${stamp()}-${kind}.json`;
  for (let i = 2; list.some((b) => b.name === name); i++) name = `backup-${stamp()}-${kind}-${i}.json`;
  const { sessions, ...snapshot } = db;
  const data = JSON.stringify(snapshot);
  list.unshift({ name, kind, createdAt: nowIso(), size: data.length, data });
  writeBackups(list.slice(0, 10));
  if (user) audit({ user, action: 'backup.create', entityType: 'backup', entityId: name, summary: `إنشاء نسخة احتياطية ${name}` });
  return { name, kind, createdAt: list[0].createdAt, size: data.length };
}

// ---------------- المسارات (نفس مسارات الخادم وصلاحياته) ----------------
const ok = (body, status = 200) => ({ status, body });
const routes = [
  ['POST', '/api/auth/login', null, ({ body }) => login(body)],
  ['POST', '/api/auth/logout', 'auth', ({ user }) => {
    delete db.sessions[user.token];
    audit({ user, action: 'auth.logout', entityType: 'user', entityId: user.userId, summary: `تسجيل خروج المستخدم ${user.userId}` });
    setToken(null);
    return { ok: true };
  }],
  ['GET', '/api/auth/me', 'auth', ({ user }) => { const { token, ...u } = user; const s = settings(); return { user: u, settings: { orgName: s['system.orgName'], archiveNodeTypes: s['archive.nodeTypes'] } }; }],

  ['GET', '/api/files', 'files.view', ({ q, f }) => { const r = paginate(sortRows(filterFiles(f), q.get('sort'), q.get('dir')), q); r.items = r.items.map(pubFile); return r; }],
  ['GET', '/api/files/duplicates', 'files.view', ({ q }) => ({ items: duplicates({ caseNumber: q.get('caseNumber'), caseYear: q.get('caseYear'), caseYearCalendar: q.get('calendar'), excludeId: q.get('excludeId') }) })],
  ['GET', '/api/files/locations', 'files.view', ({ q }) => {
    const n = normalizeArabic(q.get('q') || '');
    const map = new Map();
    for (const f of db.files) if (!f.deletedAt && (!n || f.fileLocationNorm.includes(n))) map.set(f.fileLocation, (map.get(f.fileLocation) || 0) + 1);
    const rows = [...map].map(([location, count]) => ({ location, count })).sort((a, b) => cmpStr(a.location, b.location));
    return paginate(rows, q, 50);
  }],
  ['POST', '/api/files/import-legacy', 'files.create', ({ body, user }) => {
    if (!Array.isArray(body.items)) throw bad('لا توجد بيانات للاستيراد.');
    let imported = 0; let skipped = 0; let invalid = 0;
    for (const it of body.items) {
      const id = typeof it?.id === 'string' && /^[\w-]{8,64}$/.test(it.id) ? it.id : null;
      const r = validateCaseFile(it || {});
      if (!id || !r.valid) { invalid += 1; continue; }
      if (db.files.some((x) => x.id === id)) { skipped += 1; continue; }
      const created = typeof it.createdAt === 'string' && !Number.isNaN(Date.parse(it.createdAt)) ? it.createdAt : nowIso();
      db.files.push(makeFile(r.value, { id, _seq: ++db.seq.file, createdAt: created, createdBy: typeof it.createdBy === 'string' ? it.createdBy : user.userId, updatedAt: null, updatedBy: null, deletedAt: null, deletedBy: null }));
      imported += 1;
    }
    if (imported) audit({ user, action: 'file.import', entityType: 'file', summary: `استيراد ${imported} ملف من النسخة السابقة`, details: { imported, skipped, invalid } });
    return { imported, skipped, invalid };
  }],
  ['GET', '/api/files/:id', 'files.view', ({ params }) => {
    const f = getFile(params.id);
    return { file: pubFile(f), locationHistory: historyOf(f.id), duplicates: duplicates({ ...f, excludeId: f.id }) };
  }],
  ['POST', '/api/files', 'files.create', ({ body, user }) => {
    const v = validateOrThrow(body);
    const dups = duplicates(v);
    if (dups.length && !body.confirmDuplicate) throw new HttpError(409, 'يوجد سجل سابق بنفس رقم القضية وسنتها.', { code: 'DUPLICATE', duplicates: dups });
    const file = makeFile(v, { id: crypto.randomUUID(), _seq: ++db.seq.file, createdAt: nowIso(), createdBy: user.userId, updatedAt: null, updatedBy: null, deletedAt: null, deletedBy: null });
    db.files.push(file);
    audit({ user, action: 'file.create', entityType: 'file', entityId: file.id, summary: `إضافة ملف القضية ${caseRefText(v)} — ${v.ownerName}`,
      details: { file: { ...v, caseRef: file.caseRef }, duplicateConfirmed: dups.length ? dups.map((d) => d.id) : undefined } });
    return ok({ file: pubFile(file) }, 201);
  }],
  ['PUT', '/api/files/:id', 'files.edit', ({ body, user, params }) => {
    const f = getFile(params.id);
    const before = pubFile(f);
    const v = validateOrThrow(body);
    if (v.caseNumber !== f.caseNumber || v.caseYear !== f.caseYear || v.caseYearCalendar !== f.caseYearCalendar) {
      const dups = duplicates({ ...v, excludeId: f.id });
      if (dups.length && !body.confirmDuplicate) throw new HttpError(409, 'يوجد سجل سابق بنفس رقم القضية وسنتها.', { code: 'DUPLICATE', duplicates: dups });
    }
    const after = { ...v, caseRef: formatCaseRef(v) };
    const changes = ['ownerName', 'caseRef', 'caseType', 'documentType', 'documentSubtype', 'fileLocation']
      .filter((k) => before[k] !== after[k]).map((k) => ({ field: FIELD_LABELS[k], before: labelOf(k, before[k], before), after: labelOf(k, after[k], after) }));
    if (!changes.length) return { file: before };
    const now = nowIso();
    Object.assign(f, makeFile(v, {}), { updatedAt: now, updatedBy: user.userId });
    audit({ user, action: 'file.update', entityType: 'file', entityId: f.id, summary: `تعديل ملف القضية ${caseRefText(v)} — ${v.ownerName}`, details: { changes } });
    if (before.fileLocation !== v.fileLocation) {
      db.history.push({ id: ++db.seq.history, fileId: f.id, oldLocation: before.fileLocation, newLocation: v.fileLocation, movedAt: now, movedBy: user.userId });
      audit({ user, action: 'file.location_change', entityType: 'file', entityId: f.id, summary: `نقل ملف القضية ${caseRefText(v)} من «${before.fileLocation}» إلى «${v.fileLocation}»`,
        details: { changes: [{ field: 'موقع الملف', before: before.fileLocation, after: v.fileLocation }] } });
    }
    return { file: pubFile(f) };
  }],
  ['DELETE', '/api/files/:id', 'files.delete', ({ params, user }) => {
    const f = getFile(params.id);
    Object.assign(f, { deletedAt: nowIso(), deletedBy: user.userId });
    audit({ user, action: 'file.delete', entityType: 'file', entityId: f.id, summary: `نقل ملف القضية ${caseRefText(f)} — ${f.ownerName} إلى سلة المحذوفات` });
    return { ok: true };
  }],

  ['GET', '/api/trash', ['files.delete', 'trash.manage'], ({ q, f }) => { const r = paginate(sortRows(filterFiles(f, { deleted: true }), q.get('sort') || 'deleted', q.get('dir')), q); r.items = r.items.map(pubFile); return r; }],
  ['POST', '/api/trash/:id/restore', 'trash.manage', ({ params, user }) => {
    const f = getFile(params.id, true);
    if (!f.deletedAt) throw bad('الملف ليس في سلة المحذوفات.');
    Object.assign(f, { deletedAt: null, deletedBy: null });
    audit({ user, action: 'file.restore', entityType: 'file', entityId: f.id, summary: `استعادة ملف القضية ${caseRefText(f)} — ${f.ownerName}` });
    return { file: pubFile(f) };
  }],
  ['DELETE', '/api/trash/:id', 'trash.manage', ({ params, user }) => {
    const f = getFile(params.id, true);
    if (!f.deletedAt) throw bad('لا يمكن الحذف النهائي إلا لملف موجود في سلة المحذوفات.');
    const history = historyOf(f.id);
    db.files = db.files.filter((x) => x.id !== f.id);
    db.history = db.history.filter((h) => h.fileId !== f.id);
    audit({ user, action: 'file.purge', entityType: 'file', entityId: f.id, summary: `حذف نهائي لملف القضية ${caseRefText(f)} — ${f.ownerName}`, details: { file: pubFile(f), locationHistory: history } });
    return { ok: true };
  }],

  ['GET', '/api/stats', 'files.view', () => stats()],
  ['GET', '/api/reports/:type', 'reports.view', ({ params, q, user }) => buildReport(params.type, q, user)],
  ['GET', '/api/reports/:type/xlsx', 'reports.view', ({ params, q, user }) => {
    const r = buildReport(params.type, q, user);
    audit({ user, action: 'report.export', entityType: 'report', entityId: params.type, summary: `تصدير ${r.title} إلى Excel (${r.total} ملف)` });
    return { file: new Blob([reportToXlsx(r)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), filename: `${r.title}.xlsx` };
  }],

  ['GET', '/api/audit', 'audit.view', ({ q }) => {
    const action = q.get('action'); const userId = q.get('userId');
    const from = q.get('from'); const to = q.get('to');
    const rows = db.audit.filter((e) => (!action || e.action === action) && (!userId || e.userId === userId) && (!from || e.at >= from) && (!to || e.at <= to)).slice().reverse();
    return paginate(rows, q, 50);
  }],

  ['GET', '/api/users', 'users.manage', () => ({ items: [...db.users].sort((a, b) => Number(a.userId) - Number(b.userId)).map(pubUser) })],
  ['POST', '/api/users', 'users.manage', async ({ body, user }) => {
    const errors = {};
    const userId = toLatinDigits(String(body.userId ?? '')).trim();
    if (!USER_ID_RULES.pattern.test(userId)) errors.userId = 'رقم المستخدم يجب أن يتكون من أرقام فقط.';
    else if (findUser(userId)) errors.userId = 'رقم المستخدم مستخدم مسبقاً.';
    const name = validateName(body.name); if (name.error) errors.name = name.error;
    const pw = checkPassword(body.password); if (pw) errors.password = pw;
    const role = findRole(body.role); if (!role) errors.role = 'يرجى اختيار نوع المستخدم.';
    if (Object.keys(errors).length) throw bad('يرجى تصحيح البيانات.', { errors });
    const permissions = body.permissions ? sanitizePermissions(body.permissions) : [...role.permissions];
    const now = nowIso();
    const u = { userId, name: name.value, role: role.value, permissions, status: 'active', password: await hashPassword(body.password), createdAt: now, updatedAt: now, passwordChangedAt: now, lastLoginAt: null };
    db.users.push(u);
    audit({ user, action: 'user.create', entityType: 'user', entityId: userId, summary: `إضافة المستخدم ${userId} (${name.value})`, details: { role: role.label, permissions: permLabels(permissions) } });
    return ok({ user: pubUser(u) }, 201);
  }],
  ['PUT', '/api/users/:userId', 'users.manage', ({ body, user, params }) => {
    const u = findUser(params.userId); if (!u) throw notFound('المستخدم غير موجود.');
    const errors = {};
    const name = validateName(body.name ?? u.name); if (name.error) errors.name = name.error;
    const role = findRole(body.role ?? u.role); if (!role) errors.role = 'نوع المستخدم غير صحيح.';
    if (Object.keys(errors).length) throw bad('يرجى تصحيح البيانات.', { errors });
    const permissions = body.permissions ? sanitizePermissions(body.permissions) : u.permissions;
    if (u.permissions.includes('users.manage') && !permissions.includes('users.manage') && u.status === 'active' && activeAdminsExcept(u.userId) === 0) {
      throw new HttpError(409, 'لا يمكن سحب صلاحية إدارة المستخدمين من آخر مدير نظام نشط.');
    }
    const changes = [];
    if (name.value !== u.name) changes.push({ field: 'الاسم', before: u.name, after: name.value });
    if (role.value !== u.role) changes.push({ field: 'نوع المستخدم', before: findRole(u.role)?.label, after: role.label });
    if (JSON.stringify([...permissions].sort()) !== JSON.stringify([...u.permissions].sort())) changes.push({ field: 'الصلاحيات', before: permLabels(u.permissions), after: permLabels(permissions) });
    if (!changes.length) return { user: pubUser(u) };
    Object.assign(u, { name: name.value, role: role.value, permissions, updatedAt: nowIso() });
    audit({ user, action: 'user.update', entityType: 'user', entityId: u.userId, summary: `تعديل بيانات المستخدم ${u.userId}`, details: { changes } });
    return { user: pubUser(u) };
  }],
  ['POST', '/api/users/:userId/status', 'users.manage', ({ body, user, params }) => {
    const u = findUser(params.userId); if (!u) throw notFound('المستخدم غير موجود.');
    const status = body.status;
    if (!['active', 'disabled'].includes(status)) throw bad('حالة غير صحيحة.');
    if (status === 'disabled') {
      if (u.userId === user.userId) throw new HttpError(409, 'لا يمكنك تعطيل حسابك بنفسك.');
      if (u.permissions.includes('users.manage') && activeAdminsExcept(u.userId) === 0) throw new HttpError(409, 'لا يمكن تعطيل آخر مدير نظام نشط.');
    }
    if (u.status === status) return { user: pubUser(u) };
    u.status = status; u.updatedAt = nowIso();
    if (status === 'disabled') for (const [k, s] of Object.entries(db.sessions)) if (s.userId === u.userId) delete db.sessions[k];
    audit({ user, action: 'user.status', entityType: 'user', entityId: u.userId, summary: `${status === 'disabled' ? 'تعطيل' : 'تفعيل'} حساب المستخدم ${u.userId}` });
    return { user: pubUser(u) };
  }],
  ['POST', '/api/users/:userId/password', 'users.manage', async ({ body, user, params }) => {
    const u = findUser(params.userId); if (!u) throw notFound('المستخدم غير موجود.');
    const pw = checkPassword(body.password); if (pw) throw bad(pw, { errors: { password: pw } });
    u.password = await hashPassword(body.password);
    u.passwordChangedAt = nowIso(); u.updatedAt = u.passwordChangedAt;
    if (u.userId !== user.userId) for (const [k, s] of Object.entries(db.sessions)) if (s.userId === u.userId) delete db.sessions[k];
    audit({ user, action: 'user.password_reset', entityType: 'user', entityId: u.userId, summary: `إعادة تعيين كلمة مرور المستخدم ${u.userId}` });
    return { ok: true };
  }],

  ['GET', '/api/settings', 'settings.manage', () => ({ settings: settings() })],
  ['PUT', '/api/settings', 'settings.manage', ({ body, user }) => {
    const changes = body.settings || {}; const current = settings(); const errors = {}; const valid = {};
    for (const [k, v] of Object.entries(changes)) { const r = validateSetting(k, v); if (r.ok) valid[k] = r.value; else errors[k] = r.error; }
    if (Object.keys(errors).length) throw bad('بعض القيم غير صحيحة.', { errors });
    const diff = [];
    for (const [k, v] of Object.entries(valid)) {
      if (JSON.stringify(current[k]) === JSON.stringify(v)) continue;
      db.settings[k] = v;
      diff.push({ field: SETTINGS.find((s) => s.key === k).label, before: current[k], after: v });
    }
    if (diff.length) audit({ user, action: 'settings.update', entityType: 'settings', summary: `تعديل ${diff.length} من الإعدادات`, details: { changes: diff } });
    return { settings: settings() };
  }],
  ['GET', '/api/backups', 'settings.manage', () => ({ items: readBackups().map(({ data, ...b }) => b) })],
  ['POST', '/api/backups', 'settings.manage', ({ user }) => ok({ backup: createBackup('manual', user) }, 201)],
  ['GET', '/api/backups/:name/download', 'settings.manage', ({ params }) => {
    const b = readBackups().find((x) => x.name === params.name); if (!b) throw notFound('النسخة الاحتياطية غير موجودة.');
    return { file: new Blob([b.data], { type: 'application/json' }), filename: b.name };
  }],
  ['POST', '/api/backups/:name/restore', 'settings.manage', ({ params, body, user }) => {
    if (body.confirm !== params.name) throw bad('يرجى تأكيد اسم النسخة المراد استعادتها.');
    const b = readBackups().find((x) => x.name === params.name); if (!b) throw notFound('النسخة الاحتياطية غير موجودة.');
    const safety = createBackup('pre-restore', user);
    const sessions = db.sessions;
    db = { ...fresh(), ...JSON.parse(b.data), sessions };
    audit({ user, action: 'backup.restore', entityType: 'backup', entityId: b.name, summary: `استعادة النسخة الاحتياطية ${b.name}`, details: { safetyBackup: safety.name } });
    return { restored: b.name, safetyBackup: safety.name };
  }],

  ['GET', '/api/archive/nodes', 'files.view', () => ({ items: [...db.nodes].sort((a, b) => (a.parentId ?? 0) - (b.parentId ?? 0) || cmpStr(a.name, b.name)) })],
  ['POST', '/api/archive/nodes', 'archive.manage', ({ body, user }) => {
    const v = validateNode(body);
    const parentId = body.parentId ? Number(body.parentId) : null;
    if (parentId && !db.nodes.some((n) => n.id === parentId)) throw notFound('الموضع الأب غير موجود.');
    if (db.nodes.some((n) => (n.parentId ?? null) === parentId && n.type === v.type && n.name === v.name)) throw bad('يوجد موضع بنفس النوع والاسم في المستوى نفسه.', { errors: { name: 'مكرر في المستوى نفسه.' } });
    const node = { id: ++db.seq.node, parentId, ...v, createdAt: nowIso(), updatedAt: null };
    db.nodes.push(node);
    audit({ user, action: 'archive.create', entityType: 'archive', entityId: node.id, summary: `إضافة موضع: ${nodePath(node.id)}` });
    return ok({ node }, 201);
  }],
  ['PUT', '/api/archive/nodes/:id', 'archive.manage', ({ body, user, params }) => {
    const node = db.nodes.find((n) => n.id === Number(params.id)); if (!node) throw notFound('الموضع غير موجود.');
    const before = nodePath(node.id);
    Object.assign(node, validateNode(body), { updatedAt: nowIso() });
    audit({ user, action: 'archive.update', entityType: 'archive', entityId: node.id, summary: `تعديل موضع: ${nodePath(node.id)}`, details: { changes: [{ field: 'الموضع', before, after: nodePath(node.id) }] } });
    return { node };
  }],
  ['DELETE', '/api/archive/nodes/:id', 'archive.manage', ({ user, params }) => {
    const node = db.nodes.find((n) => n.id === Number(params.id)); if (!node) throw notFound('الموضع غير موجود.');
    if (db.nodes.some((n) => n.parentId === node.id)) throw new HttpError(409, 'لا يمكن حذف موضع يحتوي مواضع أخرى. احذف المواضع الداخلية أولاً.');
    const p = nodePath(node.id);
    db.nodes = db.nodes.filter((n) => n.id !== node.id);
    audit({ user, action: 'archive.delete', entityType: 'archive', entityId: node.id, summary: `حذف موضع: ${p}` });
    return { ok: true };
  }],
].map(([method, pattern, perm, handler]) => {
  const keys = [];
  const re = new RegExp(`^${pattern.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; })}$`);
  return { method, re, keys, perm, handler };
});

const FILTER_KEYS = ['name', 'caseNumber', 'caseYear', 'calendar', 'caseType', 'documentType', 'judgment', 'decision', 'adminOrder', 'location', 'locationExact', 'from', 'to'];
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8' } });

/** معالجة طلب /api داخل الصفحة. يعيد Response مثل الخادم تماماً. */
export async function handleApi(method, url, rawBody) {
  if (local) load(); // أحدث بيانات (قد تكون نافذة أخرى غيّرتها)
  try {
    let route = null; let params = {}; let pathMatched = false;
    for (const r of routes) {
      const m = r.re.exec(url.pathname);
      if (!m) continue;
      pathMatched = true;
      if (r.method !== method) continue;
      route = r; params = Object.fromEntries(r.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
      break;
    }
    if (!route) throw new HttpError(pathMatched ? 405 : 404, pathMatched ? 'طريقة الطلب غير مدعومة.' : 'المسار غير موجود.');
    let user = null;
    if (route.perm) {
      user = sessionUser();
      if (!user) throw new HttpError(401, 'انتهت الجلسة أو لم يتم تسجيل الدخول.');
      if (route.perm !== 'auth') {
        const need = Array.isArray(route.perm) ? route.perm : [route.perm];
        if (!need.some((p) => user.permissions.includes(p))) throw new HttpError(403, 'لا تملك صلاحية تنفيذ هذه العملية.');
      }
    }
    let body = {};
    if (rawBody) { try { body = JSON.parse(rawBody); } catch { throw bad('صيغة البيانات المرسلة غير صحيحة.'); } }
    const q = url.searchParams;
    const f = Object.fromEntries(FILTER_KEYS.filter((k) => q.has(k)).map((k) => [k, q.get(k)]));
    const snapshot = method === 'GET' ? null : JSON.stringify(db);
    let result;
    try {
      result = await route.handler({ body, q, f, params, user });
      if (method !== 'GET' || route.re.source.includes('xlsx')) save();
    } catch (err) {
      if (err?.commit) save();
      else if (snapshot) db = JSON.parse(snapshot); // تراجع كامل عند الفشل (كالمعاملة في قاعدة البيانات)
      throw err;
    }
    if (result?.file instanceof Blob && result.filename) {
      return new Response(result.file, { status: 200, headers: {
        'Content-Type': result.file.type || 'application/octet-stream',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(result.filename)}`,
      } });
    }
    if (result && 'status' in result && 'body' in result && Object.keys(result).length === 2) return json(result.status, result.body);
    return json(200, result);
  } catch (err) {
    if (err instanceof HttpError) return json(err.status, { error: err.message, ...err.extra });
    console.error(err);
    return json(500, { error: 'حدث خطأ غير متوقع. لم تُنفَّذ العملية.' });
  }
}

export function initBackend() {
  load();
  ensureSeed();
  return { persistent };
}

/** مسح بيانات نسخة الويب من هذا المتصفح */
export function resetBackend() {
  try { local?.removeItem(DB_KEY); local?.removeItem(BACKUPS_KEY); local?.removeItem(SESSION_KEY); } catch { /* تجاهل */ }
}
