/**
 * الصلاحيات والأدوار (Permissions & Roles) — مشترك بين الخادم والواجهة
 * ------------------------------------------------------------
 * الخادم هو المرجع: كل طلب API يُفحص مقابل صلاحيات المستخدم المخزّنة في قاعدة البيانات.
 * الواجهة تستخدم نفس التعريفات فقط لإخفاء ما لا يملكه المستخدم.
 * الدور يحدد الصلاحيات الافتراضية، ويمكن لمدير النظام تخصيصها لكل مستخدم.
 */
export const PERMISSIONS = Object.freeze([
  { key: 'files.view', label: 'عرض الملفات والبحث والاستعلام', group: 'الملفات' },
  { key: 'files.create', label: 'إضافة ملف جديد', group: 'الملفات' },
  { key: 'files.edit', label: 'تعديل بيانات الملفات', group: 'الملفات' },
  { key: 'files.delete', label: 'حذف الملفات (نقلها إلى سلة المحذوفات)', group: 'الملفات' },
  { key: 'trash.manage', label: 'استعادة المحذوفات أو حذفها نهائياً', group: 'الملفات' },
  { key: 'archive.manage', label: 'إدارة هيكل مواقع الأرشيف', group: 'الأرشيف' },
  { key: 'reports.view', label: 'استخراج التقارير وتصديرها', group: 'التقارير' },
  { key: 'audit.view', label: 'الاطلاع على سجل العمليات', group: 'الإدارة' },
  { key: 'users.manage', label: 'إدارة المستخدمين والصلاحيات', group: 'الإدارة' },
  { key: 'settings.manage', label: 'إدارة الإعدادات والنسخ الاحتياطي', group: 'الإدارة' },
]);

export const PERMISSION_KEYS = Object.freeze(PERMISSIONS.map((p) => p.key));

export const ROLES = Object.freeze([
  {
    value: 'viewer',
    label: 'مستخدم للاطلاع',
    description: 'يمكنه عرض الملفات والبحث والاستعلام فقط.',
    permissions: ['files.view'],
  },
  {
    value: 'entry',
    label: 'مستخدم للإدخال',
    description: 'يمكنه إضافة الملفات وتعديلها وفق الصلاحيات الممنوحة.',
    permissions: ['files.view', 'files.create', 'files.edit'],
  },
  {
    value: 'admin',
    label: 'مدير النظام',
    description: 'يمكنه إدارة المستخدمين والصلاحيات والإعدادات.',
    permissions: [...PERMISSION_KEYS],
  },
]);

export const findRole = (value) => ROLES.find((r) => r.value === value) || null;

/** تنقية قائمة صلاحيات: مفاتيح معروفة فقط، بلا تكرار */
export const sanitizePermissions = (list) =>
  [...new Set((Array.isArray(list) ? list : []).filter((k) => PERMISSION_KEYS.includes(k)))];

export const can = (user, permission) =>
  Boolean(user?.permissions?.includes(permission));
