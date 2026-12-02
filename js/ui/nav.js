/**
 * عناصر القائمة الجانبية بالترتيب المعتمد. perm = الصلاحية اللازمة لظهور العنصر
 * (والخادم يفرض الصلاحية نفسها على البيانات).
 */
export const NAV_ITEMS = [
  { route: 'dashboard', label: 'لوحة التحكم الرئيسية', icon: 'dashboard', perm: 'files.view' },
  { route: 'new-file', label: 'إضافة ملف جديد', icon: 'filePlus', perm: 'files.create' },
  { route: 'files', label: 'سجل الملفات', icon: 'folder', perm: 'files.view' },
  { route: 'execution', label: 'إجراءات التنفيذ', icon: 'gavel', perm: 'files.view', featured: true },
  { route: 'search', label: 'البحث والاستعلام', icon: 'search', perm: 'files.view' },
  { route: 'archive', label: 'دليل مواقع الأرشيف', icon: 'archive', perm: 'files.view' },
  { route: 'reports', label: 'التقارير والإحصائيات', icon: 'chart', perm: 'reports.view' },
  { route: 'audit', label: 'سجل العمليات', icon: 'history', perm: 'audit.view' },
  { route: 'users', label: 'إدارة المستخدمين', icon: 'users', perm: 'users.manage' },
  { route: 'settings', label: 'الإعدادات', icon: 'settings', perm: null },
];
