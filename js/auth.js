/**
 * ==========================================================================
 * Auth & Role Permissions Controller (مدير / كاشير + قفل PIN)
 * ==========================================================================
 */

const Auth = {
  currentRole: null, // 'manager' | 'cashier'
  selectedRoleTab: 'manager',
  pinInputBuffer: '',
  _isUnlocking: false,
  settings: {
    managerPin: '1234',
    cashierPin: '1111',
    lockEnabled: true,
    storeName: 'T-Heavy-Parts',
  },

  async init() {
    try {
      this.settings = await getAuthSettings();
    } catch {
      // الاحتفاظ بالإعدادات الافتراضية في حالة تعذر القراءة
    }
    this.syncStoreBrandUI(this.settings.storeName);
    this.bindEvents();

    let savedSessionRole = null;
    try {
      savedSessionRole = sessionStorage.getItem('truckparts_active_role');
    } catch {
      savedSessionRole = null;
    }

    if (!this.settings.lockEnabled) {
      this.currentRole = 'manager';
      this.hideLockScreen();
      this.applyRolePermissions();
      return;
    }

    if (savedSessionRole === 'manager' || savedSessionRole === 'cashier') {
      this.currentRole = savedSessionRole;
      this.hideLockScreen();
      this.applyRolePermissions();
    } else {
      this.showLockScreen();
    }
  },

  isManager() {
    return this.currentRole === 'manager';
  },

  isCashier() {
    return this.currentRole === 'cashier';
  },

  canAccessView(viewName) {
    if (this.isManager()) return true;
    const cashierViews = ['dashboard', 'sales', 'customers', 'customer-details', 'archive'];
    return cashierViews.includes(viewName);
  },

  bindEvents() {
    const pinInput = document.getElementById('pinLockInput');
    if (pinInput && !pinInput.dataset.bound) {
      pinInput.dataset.bound = 'true';
      pinInput.addEventListener('input', (e) => {
        this.pinInputBuffer = UI.normalizeText(e.target.value).replace(/[^0-9]/g, '');
        e.target.value = this.pinInputBuffer;
        const errEl = document.getElementById('pinLockError');
        if (errEl) errEl.textContent = '';
        this.tryAutoUnlock(this.pinInputBuffer);
      });
    }

    const pinSettingsForm = document.getElementById('pinSettingsForm');
    if (pinSettingsForm && !pinSettingsForm.dataset.bound) {
      pinSettingsForm.dataset.bound = 'true';
      pinSettingsForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSavePinSettings();
      });
    }
  },

  selectRoleTab(role) {
    this.selectedRoleTab = role;
    document.querySelectorAll('.pin-role-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.role === role);
    });
    const hintEl = document.getElementById('pinRoleHintText');
    if (hintEl) {
      hintEl.textContent =
        role === 'manager'
          ? 'صلاحيات المدير: إدارة المخازن، الموردين، التكلفة والأرباح، والإعدادات'
          : 'صلاحيات الكاشير: شاشة البيع السريع وحسابات الشكك والعملاء فقط';
    }
    const input = document.getElementById('pinLockInput');
    if (input) input.focus();
  },

  togglePinVisibility() {
    const input = document.getElementById('pinLockInput');
    const btn = document.getElementById('togglePinVisBtn');
    if (!input) return;
    if (input.type === 'password') {
      input.type = 'text';
      if (btn) btn.textContent = '🙈 إخفاء';
    } else {
      input.type = 'password';
      if (btn) btn.textContent = '👁️ إظهار';
    }
    input.focus();
  },

  pressDigit(digit) {
    const input = document.getElementById('pinLockInput');
    if (!input) return;
    if (input.value.length >= 8) return;
    input.value += String(digit);
    this.pinInputBuffer = UI.normalizeText(input.value).replace(/[^0-9]/g, '');
    const errEl = document.getElementById('pinLockError');
    if (errEl) errEl.textContent = '';
    this.tryAutoUnlock(this.pinInputBuffer);
  },

  clearDigit() {
    const input = document.getElementById('pinLockInput');
    if (!input) return;
    input.value = input.value.slice(0, -1);
    this.pinInputBuffer = input.value;
  },

  clearAllDigits() {
    const input = document.getElementById('pinLockInput');
    if (!input) return;
    input.value = '';
    this.pinInputBuffer = '';
    const errEl = document.getElementById('pinLockError');
    if (errEl) errEl.textContent = '';
  },

  /**
   * فتح تلقائي بمجرد كتابة الرقم السري الصحيح بالكامل (دون أن يكون بادئة لرقم آخر)
   */
  tryAutoUnlock(entered) {
    if (!entered || entered.length < 4) return;
    const mPin = String(this.settings.managerPin || '1234');
    const cPin = String(this.settings.cashierPin || '1111');
    const matchesManager = entered === mPin && !cPin.startsWith(entered + '');
    const matchesCashier = entered === cPin && !mPin.startsWith(entered + '');

    // إذا طابق أحد الرقمين ولم يكن بادئة للرقم الآخر، نفتح فوراً
    const isPrefixOfOther =
      (entered === mPin && cPin.length > mPin.length && cPin.startsWith(entered)) ||
      (entered === cPin && mPin.length > cPin.length && mPin.startsWith(entered));

    if ((matchesManager || matchesCashier) && !isPrefixOfOther) {
      this.verifyAndUnlock();
    }
  },

  async verifyAndUnlock() {
    if (this._isUnlocking) return;
    this._isUnlocking = true;

    try {
      try {
        this.settings = await getAuthSettings();
      } catch {
        // احتفظ بالإعدادات المخزنة مؤقتاً
      }

      const input = document.getElementById('pinLockInput');
      const errEl = document.getElementById('pinLockError');
      const entered = UI.normalizeText(input ? input.value : '').replace(/[^0-9]/g, '');

      const mPin = String(this.settings.managerPin || '1234');
      const cPin = String(this.settings.cashierPin || '1111');

      if (!entered) {
        if (errEl) errEl.textContent = 'يرجى إدخال الرقم السري (PIN)';
        if (input) input.focus();
        return;
      }

      if (entered === mPin) {
        this.currentRole = 'manager';
      } else if (entered === cPin) {
        this.currentRole = 'cashier';
      } else {
        if (errEl) {
          errEl.textContent = 'الرقم السري غير صحيح. تأكد من الرقم وحاول مرة أخرى.';
        }
        if (input) {
          input.value = '';
          this.pinInputBuffer = '';
          input.focus();
        }
        return;
      }

      try {
        sessionStorage.setItem('truckparts_active_role', this.currentRole);
      } catch {
        // تجاهل قيود التخزين المؤقت في المتصفحات المقيدة
      }

      this.hideLockScreen();
      this.applyRolePermissions();

      const targetView = this.isCashier() ? 'sales' : (App.currentView || 'dashboard');
      const finalView = this.canAccessView(targetView) ? targetView : 'sales';
      window.location.hash = finalView;
      await App.switchView(finalView);

      UI.showToast(
        this.isManager() ? 'تم الدخول بصلاحية المدير (كامل الصلاحيات)' : 'تم الدخول بصلاحية الكاشير (البيع والشكك)',
        'success'
      );
    } finally {
      this._isUnlocking = false;
    }
  },

  showLockScreen() {
    const overlay = document.getElementById('pinLockOverlay');
    if (overlay) {
      overlay.classList.add('show');
      document.body.style.overflow = 'hidden';
      const input = document.getElementById('pinLockInput');
      if (input) {
        input.value = '';
        this.pinInputBuffer = '';
        setTimeout(() => input.focus(), 100);
      }
      const errEl = document.getElementById('pinLockError');
      if (errEl) errEl.textContent = '';
    }
  },

  hideLockScreen() {
    const overlay = document.getElementById('pinLockOverlay');
    if (overlay) {
      overlay.classList.remove('show');
      document.body.style.overflow = '';
    }
  },

  lockScreen() {
    try {
      sessionStorage.removeItem('truckparts_active_role');
    } catch {
      // ignore
    }
    this.currentRole = null;
    this.showLockScreen();
  },

  applyRolePermissions() {
    const isMgr = this.isManager();

    document.querySelectorAll('.manager-only').forEach((el) => {
      el.style.display = isMgr ? '' : 'none';
    });

    const roleLabelEl = document.getElementById('activeUserRoleLabel');
    const roleSubEl = document.getElementById('activeUserRoleSub');
    const topbarRoleText = document.getElementById('topbarRoleBadge');

    if (roleLabelEl) {
      roleLabelEl.textContent = isMgr ? 'المدير العام' : 'حساب الكاشير';
    }
    if (roleSubEl) {
      roleSubEl.textContent = isMgr ? 'كامل الصلاحيات والتكلفة' : 'البيع والشكك فقط';
    }
    if (topbarRoleText) {
      topbarRoleText.textContent = isMgr ? 'مدير' : 'كاشير';
    }

    this.syncStoreBrandUI(this.settings.storeName);

    if (isMgr) {
      const mPinInput = document.getElementById('settingManagerPin');
      const cPinInput = document.getElementById('settingCashierPin');
      const lockCheck = document.getElementById('settingLockEnabled');
      const storeInput = document.getElementById('settingStoreName');
      if (mPinInput) mPinInput.value = this.settings.managerPin;
      if (cPinInput) cPinInput.value = this.settings.cashierPin;
      if (lockCheck) lockCheck.checked = this.settings.lockEnabled;
      if (storeInput) storeInput.value = this.settings.storeName || 'T-Heavy-Parts';
    }
  },

  syncStoreBrandUI(name) {
    const storeName = (name || (this.settings && this.settings.storeName) || 'T-Heavy-Parts').trim() || 'T-Heavy-Parts';
    document.querySelectorAll('.store-brand-name').forEach((el) => {
      el.textContent = storeName;
    });
    document.title = `${storeName} | نظام إدارة الشكك والمبيعات والمخازن (Pro)`;
    const storeInput = document.getElementById('settingStoreName');
    if (storeInput && document.activeElement !== storeInput) {
      storeInput.value = storeName;
    }
  },

  async handleSavePinSettings() {
    if (!this.isManager()) {
      UI.showToast('هذه الصلاحية للمدير فقط', 'error');
      return;
    }

    const mPin = UI.normalizeText(document.getElementById('settingManagerPin').value).replace(/[^0-9]/g, '');
    const cPin = UI.normalizeText(document.getElementById('settingCashierPin').value).replace(/[^0-9]/g, '');
    const lockEnabled = document.getElementById('settingLockEnabled').checked;
    const storeName = (document.getElementById('settingStoreName').value || '').trim() || 'T-Heavy-Parts';

    if (mPin.length < 4 || cPin.length < 4) {
      UI.showToast('يجب أن يكون الرقم السري 4 أرقام على الأقل', 'error');
      return;
    }
    if (mPin === cPin) {
      UI.showToast('يجب أن يختلف الرقم السري للمدير عن الرقم السري للكاشير', 'error');
      return;
    }

    await setSetting('managerPin', mPin);
    await setSetting('cashierPin', cPin);
    await setSetting('lockEnabled', lockEnabled);
    await setSetting('storeName', storeName);

    this.settings = await getAuthSettings();
    this.syncStoreBrandUI(storeName);

    UI.showToast('تم حفظ إعدادات الصلاحيات والأمان بنجاح', 'success');
  },
};
