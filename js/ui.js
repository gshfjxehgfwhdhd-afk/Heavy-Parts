/**
 * ==========================================================================
 * نظام إدارة حسابات الشكك والمبيعات - قطع غيار النقل الثقيل
 * UI Helper Functions, Modals, Toasts, Printing & Formatting
 * ==========================================================================
 */

const UI = {
  activeConfirmResolver: null,
  THEME_STORAGE_KEY: 'truckparts_theme',

  getTheme() {
    try {
      return localStorage.getItem(this.THEME_STORAGE_KEY) === 'dark' ? 'dark' : 'light';
    } catch {
      return 'light';
    }
  },

  initTheme() {
    const theme = this.getTheme();
    this.applyTheme(theme, false);
  },

  applyTheme(theme, persist = true) {
    const resolved = theme === 'dark' ? 'dark' : 'light';
    const root = document.documentElement;
    if (resolved === 'dark') {
      root.setAttribute('data-theme', 'dark');
    } else {
      root.removeAttribute('data-theme');
    }

    if (persist) {
      try {
        localStorage.setItem(this.THEME_STORAGE_KEY, resolved);
      } catch (e) {
        console.warn('Could not persist theme preference:', e);
      }
    }

    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', resolved === 'dark' ? '#070b14' : '#0f172a');
    }

    this.updateThemeButtons(resolved);
  },

  toggleTheme() {
    const nextTheme = this.getTheme() === 'dark' ? 'light' : 'dark';
    this.applyTheme(nextTheme, true);
    this.showToast(
      nextTheme === 'dark' ? 'تم تفعيل الوضع الليلي بنجاح 🌙' : 'تم تفعيل الوضع النهاري بنجاح ☀️',
      'success',
      2200
    );
  },

  updateThemeButtons(theme) {
    const isDark = theme === 'dark';
    const label = isDark ? '☀️ نهاري' : '🌙 ليلي';
    const title = isDark ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي';

    ['themeToggleBtn', 'pinThemeToggleBtn'].forEach((id) => {
      const btn = document.getElementById(id);
      if (btn) {
        btn.textContent = label;
        btn.title = title;
        btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      }
    });

    const settingsBtn = document.getElementById('settingsThemeToggleBtn');
    if (settingsBtn) {
      settingsBtn.textContent = isDark ? '☀️ التبديل إلى الوضع النهاري' : '🌙 التبديل إلى الوضع الليلي';
      settingsBtn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
    }

    const settingsBadge = document.getElementById('settingsThemeStatus');
    if (settingsBadge) {
      settingsBadge.textContent = isDark ? 'الوضع الحالي: ليلي (داكن) 🌙' : 'الوضع الحالي: نهاري (فاتح) ☀️';
    }
  },

  /**
   * حماية النصوص من حقن HTML عند العرض
   */
  escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  },

  /**
   * توحيد وتنظيف النصوص العربية للبحث والمقارنة
   */
  normalizeText(text) {
    if (!text) return '';
    return text
      .toString()
      .trim()
      .toLowerCase()
      .replace(/[٠۰]/g, '0')
      .replace(/[١۱]/g, '1')
      .replace(/[٢۲]/g, '2')
      .replace(/[٣۳]/g, '3')
      .replace(/[٤۴]/g, '4')
      .replace(/[٥۵]/g, '5')
      .replace(/[٦۶]/g, '6')
      .replace(/[٧۷]/g, '7')
      .replace(/[٨۸]/g, '8')
      .replace(/[٩۹]/g, '9')
      .replace(/[إأآاٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ى/g, 'ي')
      .replace(/[\u064B-\u065F\u0670]/g, '');
  },

  parseNumber(val) {
    if (val === null || val === undefined || val === '') return 0;
    const normalized = this.normalizeText(val.toString()).replace(/[^0-9.-]/g, '');
    const num = parseFloat(normalized);
    return isNaN(num) ? 0 : num;
  },

  getTodayDate() {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  },

  getMonthKeys() {
    const now = new Date();
    const curYear = now.getFullYear();
    const curMonthIdx = now.getMonth();
    const curKey = `${curYear}-${String(curMonthIdx + 1).padStart(2, '0')}`;

    const prevDate = new Date(curYear, curMonthIdx - 1, 1);
    const prevKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

    const monthNames = [
      'يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو',
      'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر',
    ];

    return {
      currentKey: curKey,
      previousKey: prevKey,
      currentLabel: `${monthNames[curMonthIdx]} ${curYear}`,
      previousLabel: `${monthNames[prevDate.getMonth()]} ${prevDate.getFullYear()}`,
    };
  },

  formatCurrency(amount) {
    const num = Number(amount) || 0;
    return new Intl.NumberFormat('ar-EG', {
      maximumFractionDigits: 2,
      minimumFractionDigits: 0,
    }).format(num) + ' ج.م';
  },

  formatNumber(val) {
    const num = Number(val) || 0;
    return new Intl.NumberFormat('ar-EG').format(num);
  },

  formatDate(dateStr) {
    if (!dateStr) return '-';
    try {
      if (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}/.test(dateStr)) {
        const parts = dateStr.split('T')[0].split('-');
        return `${parts[0]}/${parts[1]}/${parts[2]}`;
      }
      const d = new Date(dateStr);
      if (isNaN(d.getTime())) return dateStr;
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}/${m}/${day}`;
    } catch {
      return dateStr;
    }
  },

  /**
   * نسخ نص للحافظة وإظهار رابط مشاركة واتساب المباشر بدون window.open
   */
  async copyAndShareWhatsApp(text, phone = '') {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }

      const cleanPhone = (phone || '').replace(/[^0-9]/g, '');
      let waPhone = cleanPhone;
      if (waPhone && waPhone.startsWith('01')) {
        waPhone = '2' + waPhone; // كود مصر تلقائياً
      }
      const waUrl = waPhone
        ? `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`
        : `https://wa.me/?text=${encodeURIComponent(text)}`;

      const container = document.getElementById('toastContainer');
      if (container) {
        const toast = document.createElement('div');
        toast.className = 'toast-message toast-success';
        toast.innerHTML = `
          <span style="font-size: 1.2rem;">💬</span>
          <div style="flex: 1;">
            <div>تم النسخ للحافظة! جاهز للإرسال عبر واتساب</div>
            <a href="${waUrl}" target="_blank" rel="noopener noreferrer" style="display: inline-block; margin-top: 6px; padding: 4px 10px; background: #059669; color: #fff; border-radius: 6px; font-size: 0.8rem; text-decoration: none;">
              فتح واتساب الآن ↗
            </a>
          </div>
        `;
        container.appendChild(toast);
        setTimeout(() => {
          toast.style.opacity = '0';
          toast.style.transition = 'opacity 0.3s ease';
          setTimeout(() => toast.remove(), 300);
        }, 6500);
      } else {
        this.showToast('تم نسخ البيان للحافظة بنجاح', 'success');
      }
    } catch (err) {
      console.error('WhatsApp share error:', err);
      this.showToast('تعذر النسخ للمشاركة', 'error');
    }
  },

  _activePreviewDoc: null,

  /**
   * بناء مستند HTML مستقل متجاوب مع شاشات الموبايل والطباعة
   */
  buildStandaloneHtmlDoc(title, bodyHtml) {
    return `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${this.escapeHtml(title)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Cairo', 'Tajawal', 'Segoe UI', Tahoma, sans-serif; background: #f8fafc; color: #0f172a; padding: 20px 12px; direction: rtl; line-height: 1.5; }
    .action-bar { max-width: 820px; margin: 0 auto 12px; text-align: center; }
    .print-btn { background: #0f172a; color: #fff; border: none; padding: 10px 22px; border-radius: 6px; font-size: 14px; font-weight: bold; cursor: pointer; }
    .printable-sheet { max-width: 820px; margin: 0 auto; background: #fff; border: 1px solid #0f172a; padding: 22px; border-radius: 8px; }
    .statement-header { border-bottom: 2px solid #0f172a; padding-bottom: 14px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
    .statement-title-group h2 { font-size: 21px; font-weight: 900; margin-bottom: 4px; color: #0f172a; }
    .statement-title-group p { font-size: 13px; color: #475569; }
    .statement-badge { background: #f1f5f9; border: 1px solid #cbd5e1; padding: 8px 12px; border-radius: 4px; font-size: 13px; }
    .statement-client-info { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px 14px; margin-bottom: 16px; display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; }
    .statement-info-item label { display: block; font-size: 12px; color: #64748b; font-weight: bold; margin-bottom: 2px; }
    .statement-info-item span { font-size: 14px; font-weight: 800; color: #0f172a; }
    .statement-table { width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 13px; }
    .statement-table th { background: #0f172a; color: #fff; padding: 9px 10px; text-align: right; border: 1px solid #0f172a; }
    .statement-table td { padding: 8px 10px; border: 1px solid #cbd5e1; font-variant-numeric: tabular-nums; }
    .statement-table tr:nth-child(even) { background-color: #f8fafc; }
    .statement-total-bar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; background: #0f172a; color: #fff; padding: 12px 18px; border-radius: 6px; margin-bottom: 20px; }
    .statement-total-bar .total-title { font-size: 16px; font-weight: bold; }
    .statement-total-bar .total-num { font-size: 20px; font-weight: 900; color: #38bdf8; }
    .statement-signatures { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 14px; margin-top: 28px; padding-top: 14px; border-top: 1px dashed #cbd5e1; }
    .statement-sig-box { text-align: center; min-width: 150px; flex: 1; }
    .statement-sig-box span { display: block; font-size: 13px; font-weight: bold; color: #475569; margin-bottom: 36px; }
    .statement-sig-line { border-bottom: 1px dotted #64748b; }
    .report-grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 12px; margin-bottom: 16px; }
    .report-box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 12px; background: #f8fafc; }
    @media (max-width: 600px) {
      body { padding: 8px 4px; }
      .printable-sheet { padding: 12px 10px; }
      .statement-table { display: block; overflow-x: auto; -webkit-overflow-scrolling: touch; }
    }
    @media print {
      body { background: #fff; padding: 0; }
      .action-bar { display: none; }
      .printable-sheet { border: 1px solid #000; }
    }
  </style>
</head>
<body>
  <div class="action-bar">
    <button class="print-btn" onclick="window.print()">🖨️ طباعة / حفظ كـ PDF</button>
  </div>
  ${bodyHtml}
</body>
</html>`;
  },

  /**
   * فتح نافذة معاينة موحدة تتيح الطباعة والتنزيل المباشر على الموبايل والكمبيوتر
   */
  openDocumentPreviewModal(title, bodyHtml, downloadFilename = null) {
    const safeName = (downloadFilename || title || 'document')
      .replace(/[\\/:*?"<>|\s]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'مستند';
    const finalName = safeName.endsWith('.html') ? safeName : `${safeName}_${this.getTodayDate()}.html`;
    this._activePreviewDoc = { title, bodyHtml, filename: finalName };

    const modal = document.getElementById('documentPreviewModal');
    const titleEl = document.getElementById('documentPreviewTitle');
    const areaEl = document.getElementById('documentPreviewArea');
    if (modal && areaEl) {
      if (titleEl) titleEl.textContent = title || 'معاينة وتنزيل المستند';
      areaEl.innerHTML = bodyHtml;
      this.openModal('documentPreviewModal');
      return true;
    }
    return false;
  },

  downloadActivePreviewHtml() {
    if (!this._activePreviewDoc) return;
    const fullHtml = this.buildStandaloneHtmlDoc(this._activePreviewDoc.title, this._activePreviewDoc.bodyHtml);
    this.downloadBlobFile(this._activePreviewDoc.filename, fullHtml, 'text/html;charset=utf-8');
    this.showToast('تم تنزيل المستند على جهازك بنجاح', 'success');
  },

  printActivePreviewDoc() {
    if (!this._activePreviewDoc) return;
    this.executeIframePrint(this._activePreviewDoc.title, this._activePreviewDoc.bodyHtml);
  },

  executeIframePrint(title, bodyHtml) {
    const fullHtml = this.buildStandaloneHtmlDoc(title, bodyHtml);
    const iframe = document.getElementById('printHiddenIframe');
    if (iframe && iframe.contentWindow) {
      const doc = iframe.contentWindow.document;
      doc.open();
      doc.write(fullHtml);
      doc.close();

      setTimeout(() => {
        try {
          iframe.contentWindow.focus();
          iframe.contentWindow.print();
        } catch (e) {
          console.warn('Iframe print failed, falling back to window.print():', e);
          window.print();
        }
      }, 250);
    } else {
      window.print();
    }
  },

  /**
   * عرض معاينة وتنزيل/طباعة المستندات بشكل متوافق مع الجوال والكمبيوتر
   */
  printHtmlDocument(title, bodyHtml, downloadFilename = null) {
    if (!this.openDocumentPreviewModal(title, bodyHtml, downloadFilename)) {
      this.executeIframePrint(title, bodyHtml);
    }
  },

  /**
   * تنزيل ملف مباشر على جهاز المستخدم (HTML / Excel / JSON / CSV)
   */
  downloadBlobFile(filename, content, mimeType = 'text/html;charset=utf-8') {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  },

  showToast(message, type = 'success', duration = 3500) {
    const container = document.getElementById('toastContainer');
    if (!container) return;

    const toast = document.createElement('div');
    toast.className = `toast-message toast-${type}`;

    let icon = '✓';
    if (type === 'error') icon = '✕';
    if (type === 'warning') icon = '⚠';

    toast.innerHTML = `
      <span style="font-size: 1.2rem; display: inline-flex; align-items: center;">${icon}</span>
      <span style="flex: 1;">${this.escapeHtml(message)}</span>
    `;

    container.appendChild(toast);

    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(10px)';
      toast.style.transition = 'all 0.3s ease';
      setTimeout(() => {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 300);
    }, duration);
  },

  openModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.add('show');
      document.body.style.overflow = 'hidden';
      const firstInput = modal.querySelector('input:not([type="hidden"]), select, textarea');
      if (firstInput) {
        setTimeout(() => firstInput.focus(), 100);
      }
    }
  },

  closeModal(modalId) {
    const modal = document.getElementById(modalId);
    if (modal) {
      modal.classList.remove('show');
      if (!document.querySelector('.modal-backdrop.show') && !document.getElementById('pinLockOverlay')?.classList.contains('show')) {
        document.body.style.overflow = '';
      }
      if (modalId === 'confirmModal' && this.activeConfirmResolver) {
        this.activeConfirmResolver(false);
        this.activeConfirmResolver = null;
      }
    }
  },

  confirmAction({ title = 'تأكيد الإجراء', message, confirmText = 'نعم، تأكيد', cancelText = 'إلغاء', isDanger = true }) {
    return new Promise((resolve) => {
      if (this.activeConfirmResolver) {
        this.activeConfirmResolver(false);
        this.activeConfirmResolver = null;
      }

      this.activeConfirmResolver = resolve;

      const titleEl = document.getElementById('confirmModalTitle');
      const msgEl = document.getElementById('confirmModalMessage');
      const confirmBtn = document.getElementById('confirmModalBtn');
      const cancelBtn = document.getElementById('cancelModalBtn');
      const closeBtn = document.getElementById('closeConfirmModalBtn');

      if (titleEl) titleEl.textContent = title;
      if (msgEl) msgEl.textContent = message;
      if (confirmBtn) confirmBtn.textContent = confirmText;
      if (cancelBtn) cancelBtn.textContent = cancelText;

      if (confirmBtn) {
        confirmBtn.className = isDanger ? 'btn btn-danger-solid' : 'btn btn-primary';
      }

      const cleanup = (result) => {
        if (confirmBtn) confirmBtn.onclick = null;
        if (cancelBtn) cancelBtn.onclick = null;
        if (closeBtn) closeBtn.onclick = null;
        const res = this.activeConfirmResolver;
        this.activeConfirmResolver = null;
        UI.closeModal('confirmModal');
        if (res) res(result);
      };

      if (confirmBtn) confirmBtn.onclick = () => cleanup(true);
      if (cancelBtn) cancelBtn.onclick = () => cleanup(false);
      if (closeBtn) closeBtn.onclick = () => cleanup(false);

      UI.openModal('confirmModal');
    });
  },

  setBreadcrumbs(items = []) {
    const el = document.getElementById('pageBreadcrumb');
    if (!el) return;

    if (items.length === 0) {
      el.innerHTML = '<span>الرئيسية</span>';
      return;
    }

    el.innerHTML = items
      .map((item, index) => {
        const isLast = index === items.length - 1;
        if (isLast) {
          return `<span>${this.escapeHtml(item.label)}</span>`;
        }
        return `<a href="${item.href || '#'}" onclick="${item.onclick || ''}" style="color: var(--primary); text-decoration: none;">${this.escapeHtml(item.label)}</a> <span class="breadcrumb-separator">/</span>`;
      })
      .join(' ');
  },

  setButtonLoading(btn, isLoading, originalText = '') {
    if (!btn) return;
    if (isLoading) {
      btn.dataset.originalText = btn.innerHTML;
      btn.disabled = true;
      btn.innerHTML = `<span style="display:inline-block; animation: spin 1s infinite linear;">⟳</span> جاري التنفيذ...`;
    } else {
      btn.disabled = false;
      btn.innerHTML = btn.dataset.originalText || originalText;
    }
  },
};

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    const activeModals = document.querySelectorAll('.modal-backdrop.show');
    activeModals.forEach((m) => {
      UI.closeModal(m.id);
    });
  }
});

document.addEventListener('click', (e) => {
  if (e.target.classList.contains('modal-backdrop')) {
    UI.closeModal(e.target.id);
  }
});
