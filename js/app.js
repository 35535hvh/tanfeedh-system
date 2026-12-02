/**
 * نقطة تشغيل الواجهة (Composition Root)
 * تسلسل التشغيل: تسجيل الدخول ← لوحة التحكم ← بقية صفحات النظام
 * كل البيانات تأتي من الخادم وقاعدة البيانات الموحّدة عبر /api.
 */
import { session } from './api/session.js';
import { createToast } from './ui/toast.js';
import { startRouter } from './ui/router.js';
import { applyTheme } from './ui/prefs.js';
import { renderLogin } from './ui/views/loginView.js';
import { renderDashboard } from './ui/views/dashboardView.js';
import { renderNewFile, renderEditFile } from './ui/views/newFileView.js';
import { renderFiles } from './ui/views/filesView.js';
import { renderExecution } from './ui/views/executionView.js';
import { renderSearch } from './ui/views/searchView.js';
import { renderArchive } from './ui/views/archiveView.js';
import { renderReports } from './ui/views/reportsView.js';
import { renderAudit } from './ui/views/auditView.js';
import { renderUsers } from './ui/views/usersView.js';
import { renderSettings } from './ui/views/settingsView.js';

applyTheme();
const toast = createToast(document.getElementById('toast'));

const router = startRouter({
  root: document.getElementById('app'),
  session,
  ctx: { toast, session },
  loginRoute: 'login',
  defaultRoute: 'dashboard',
  aliases: { home: 'dashboard' },
  async onLogout(navigate) {
    await session.logout();
    navigate('login');
    toast.show('info', 'تم تسجيل الخروج', ['انتهت جلستك بنجاح.']);
  },
  routes: {
    login: { title: 'تسجيل الدخول', public: true, render: renderLogin },
    dashboard: { title: 'لوحة التحكم الرئيسية', perm: 'files.view', render: renderDashboard, crumbs: [] },
    'new-file': { title: 'إضافة ملف جديد', perm: 'files.create', render: renderNewFile },
    'edit-file': { title: 'تعديل بيانات ملف', perm: 'files.edit', nav: 'files', render: renderEditFile, crumbs: [{ label: 'سجل الملفات', route: 'files' }, { label: 'تعديل بيانات ملف' }] },
    files: { title: 'سجل الملفات', perm: 'files.view', render: renderFiles },
    execution: { title: 'إجراءات التنفيذ', perm: 'files.view', render: renderExecution },
    search: { title: 'البحث والاستعلام', perm: 'files.view', render: renderSearch },
    archive: { title: 'دليل مواقع الأرشيف', perm: 'files.view', render: renderArchive },
    reports: { title: 'التقارير والإحصائيات', perm: 'reports.view', render: renderReports },
    audit: { title: 'سجل العمليات', perm: 'audit.view', render: renderAudit },
    users: { title: 'إدارة المستخدمين', perm: 'users.manage', render: renderUsers },
    settings: { title: 'الإعدادات', render: renderSettings },
  },
});

// انتهاء الجلسة أثناء الاستخدام (من أي طلب للخادم)
let expiredShown = false;
window.addEventListener('auth:expired', () => {
  if (expiredShown) return;
  expiredShown = true;
  toast.show('error', 'انتهت الجلسة', ['يرجى تسجيل الدخول مرة أخرى.']);
  router.navigate('login');
  setTimeout(() => { expiredShown = false; }, 3000);
});
window.addEventListener('user:changed', () => router.invalidateShell());
