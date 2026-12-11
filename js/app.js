/**
 * ==========================================================================
 * Application Main Controller & Router (Pro Edition)
 * نظام إدارة حسابات الشكك والمبيعات - قطع غيار النقل الثقيل
 * ==========================================================================
 */

const App = {
  currentView: 'dashboard',
  currentCustomerId: null,
  currentSupplierId: null,

  async init() {
    try {
      // تهيئة الوضع الليلي / النهاري ومزامنة الأزرار
      UI.initTheme();

      // 1. فتح قاعدة البيانات IndexedDB v2 وتهيئة المخازن وإعدادات الأمان
      await openDatabase();
      await seedInitialDemoData();

      // 2. تهيئة صلاحيات المستخدمين وقفل الـ PIN
      await Auth.init();

      // 3. تهيئة كافة وحدات النظام
      Products.init();
      CustomerProducts.init();
      Customers.init();
      Dashboard.init();
      Sales.init();
      Warehouses.init();
      Suppliers.init();
      Reports.init();
      Treasuries.init();
      Budget.init();
      Archive.init();
      Backup.init();

      // 4. ربط التنقل والقائمة الجانبية ومراقبة الاتصال
      this.bindNavigation();
      this.initOfflineSupport();

      // 5. التوجيه بناءً على الرابط أو الصلاحية
      this.handleHashChange();
      window.addEventListener('hashchange', () => this.handleHashChange());
    } catch (err) {
      console.error('App initialization error:', err);
      UI.showToast('تعذر تهيئة قاعدة البيانات المحلية', 'error');
    }
  },

  initOfflineSupport() {
    // تسجيل Service Worker للعمل بدون إنترنت
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch((err) => {
        console.warn('ServiceWorker registration skipped:', err);
      });
    }

    const updateConnectivityUI = () => {
      const online = navigator.onLine;
      const badgeEl = document.getElementById('connectivityStatusText');
      const dotEl = document.getElementById('connectivityStatusDot');
      if (badgeEl) {
        badgeEl.textContent = online
          ? 'متصل · الحفظ المحلي IndexedDB نشط'
          : 'وضع عدم الاتصال (Offline) · العمل المحلي مستمر';
      }
      if (dotEl) {
        dotEl.style.backgroundColor = online ? '#10b981' : '#f59e0b';
      }
    };

    window.addEventListener('online', updateConnectivityUI);
    window.addEventListener('offline', updateConnectivityUI);
    updateConnectivityUI();
  },

  bindNavigation() {
    const navItems = document.querySelectorAll('.nav-item[data-view]');
    navItems.forEach((item) => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        const view = item.dataset.view;
        this.navigateTo(view);
        this.closeMobileSidebar();
      });
    });

    const menuToggleBtn = document.getElementById('menuToggleBtn');
    const sidebar = document.getElementById('appSidebar');
    const backdrop = document.getElementById('sidebarBackdrop');

    if (menuToggleBtn && sidebar && backdrop) {
      menuToggleBtn.addEventListener('click', () => {
        sidebar.classList.toggle('open');
        backdrop.classList.toggle('show');
      });

      backdrop.addEventListener('click', () => {
        this.closeMobileSidebar();
      });

      document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && sidebar.classList.contains('open')) {
          this.closeMobileSidebar();
        }
      });
    }
  },

  closeMobileSidebar() {
    const sidebar = document.getElementById('appSidebar');
    const backdrop = document.getElementById('sidebarBackdrop');
    if (sidebar) sidebar.classList.remove('open');
    if (backdrop) backdrop.classList.remove('show');
  },

  handleHashChange() {
    const hash = window.location.hash.slice(1) || 'dashboard';

    if (hash.startsWith('customer/')) {
      const customerId = hash.split('/')[1];
      if (customerId) {
        CustomerProducts.openCustomerDetails(customerId);
        return;
      }
    }

    if (hash.startsWith('supplier/')) {
      const supplierId = hash.split('/')[1];
      if (supplierId) {
        Suppliers.openSupplierDetails(supplierId);
        return;
      }
    }

    this.switchView(hash);
  },

  navigateTo(viewName) {
    window.location.hash = viewName;
  },

  navigateToCustomer(customerId) {
    window.location.hash = `customer/${customerId}`;
  },

  navigateToSupplier(supplierId) {
    window.location.hash = `supplier/${supplierId}`;
  },

  async switchView(viewName) {
    if (!Auth.canAccessView(viewName)) {
      UI.showToast('هذه الشاشة مخصصة لصلاحية المدير فقط', 'warning');
      viewName = 'sales';
      if (window.location.hash !== '#sales') {
        window.location.hash = 'sales';
        return;
      }
    }

    this.currentView = viewName;

    const sections = document.querySelectorAll('.view-section');
    sections.forEach((sec) => sec.classList.remove('active'));

    const targetSection = document.getElementById(`view-${viewName}`);
    if (targetSection) {
      targetSection.classList.add('active');
    }

    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach((item) => {
      if (item.dataset.view === viewName) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });

    if (viewName === 'dashboard') {
      UI.setBreadcrumbs([{ label: 'لوحة التحكم الرئيسية' }]);
      await Dashboard.render();
    } else if (viewName === 'sales') {
      UI.setBreadcrumbs([
        { label: 'الرئيسية', onclick: "App.navigateTo('dashboard')" },
        { label: 'شاشة البيع والشكك' },
      ]);
      await Sales.render();
    } else if (viewName === 'customers') {
      UI.setBreadcrumbs([
        { label: 'الرئيسية', onclick: "App.navigateTo('dashboard')" },
        { label: 'العملاء وحسابات الشكك' },
      ]);
      await Customers.render();
    } else if (viewName === 'warehouses') {
      UI.setBreadcrumbs([
        { label: 'الرئيسية', onclick: "App.navigateTo('dashboard')" },
        { label: 'المخازن المتعددة والمخزون' },
      ]);
      await Warehouses.render();
    } else if (viewName === 'suppliers') {
      UI.setBreadcrumbs([
        { label: 'الرئيسية', onclick: "App.navigateTo('dashboard')" },
        { label: 'الموردين وفواتير الشراء' },
      ]);
      await Suppliers.render();
    } else if (viewName === 'supplier-details') {
      // يتم تحديث شريط المسار من Suppliers.renderSupplierDetails()
    } else if (viewName === 'reports') {
      UI.setBreadcrumbs([
        { label: 'الرئيسية', onclick: "App.navigateTo('dashboard')" },
        { label: 'حاسبة الأرباح والتقارير' },
      ]);
      await Reports.render();
    } else if (viewName === 'treasuries') {
      UI.setBreadcrumbs([
        { label: 'الرئيسية', onclick: "App.navigateTo('dashboard')" },
        { label: 'الخزائن والمحافظ المالية' },
      ]);
      await Treasuries.render();
    } else if (viewName === 'budget') {
      UI.setBreadcrumbs([
        { label: 'الرئيسية', onclick: "App.navigateTo('dashboard')" },
        { label: 'ميزانية المحل والأرباح' },
      ]);
      await Budget.render();
    } else if (viewName === 'archive') {
      UI.setBreadcrumbs([
        { label: 'الرئيسية', onclick: "App.navigateTo('dashboard')" },
        { label: 'أرشيف الفواتير' },
      ]);
      await Archive.render();
    } else if (viewName === 'backup') {
      UI.setBreadcrumbs([
        { label: 'الرئيسية', onclick: "App.navigateTo('dashboard')" },
        { label: 'الإعدادات والأمان والنسخ الاحتياطي' },
      ]);
      await Backup.renderStatus();
    }

    window.scrollTo({ top: 0, behavior: 'smooth' });
  },
};

document.addEventListener('DOMContentLoaded', () => {
  App.init();
});
