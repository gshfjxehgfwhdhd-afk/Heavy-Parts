/**
 * ==========================================================================
 * Organized Archive Controller - الأرشيف المنظم لجميع سجلات النظام
 * عرض الدفعات مصنفة حسب القسم (مبيعات، موردين، عملاء، خزائن، مصروفات، تحويلات)
 * قاعدة الأمان: لا حذف ولا تعديل على الأرصدة أو الديون أو المخزون أو الأرباح
 * وعزل كامل لبيانات المدير (الموردين، الخزائن، المصروفات، التحويلات) عن الكاشير
 * ==========================================================================
 */

const CASHIER_ALLOWED_ARCHIVE_CATEGORIES = ['sales', 'customers'];

const ARCHIVE_CATEGORY_FALLBACK_META = {
  sales: { id: 'sales', label: 'فواتير المبيعات', icon: '🛒', unitLabel: 'فاتورة', colorClass: 'cat-sales' },
  suppliers: { id: 'suppliers', label: 'فواتير الموردين', icon: '📦', unitLabel: 'عملية', colorClass: 'cat-suppliers' },
  customers: { id: 'customers', label: 'سجلات العملاء', icon: '👥', unitLabel: 'قيد', colorClass: 'cat-customers' },
  treasuries: { id: 'treasuries', label: 'حركات الخزائن', icon: '🏦', unitLabel: 'حركة', colorClass: 'cat-treasuries' },
  financials: { id: 'financials', label: 'المصروفات والإيرادات', icon: '💸', unitLabel: 'بند', colorClass: 'cat-financials' },
  transfers: { id: 'transfers', label: 'تحويلات المخازن', icon: '🔄', unitLabel: 'تحويل', colorClass: 'cat-transfers' },
};

const Archive = {
  selectedBatchId: null,
  activeCategoryFilter: 'all',
  globalSearchQuery: '',
  batchSearchQuery: '',
  batchPaymentFilter: 'all',
  currentDetailInvoice: null,
  allBatchesCache: [],
  batchesCache: [],
  activeBatchDetails: null,

  async init() {
    this.bindEvents();
  },

  isManagerUser() {
    return typeof Auth === 'undefined' ? true : Auth.isManager();
  },

  getAllowedCategories() {
    return this.isManagerUser() ? null : CASHIER_ALLOWED_ARCHIVE_CATEGORIES;
  },

  getCatMeta(category) {
    if (typeof getArchiveCategoryMeta === 'function') {
      return getArchiveCategoryMeta(category);
    }
    return ARCHIVE_CATEGORY_FALLBACK_META[category] || ARCHIVE_CATEGORY_FALLBACK_META.sales;
  },

  bindEvents() {
    const globalSearch = document.getElementById('archiveGlobalSearchInput');
    if (globalSearch && !globalSearch.dataset.bound) {
      globalSearch.dataset.bound = 'true';
      globalSearch.addEventListener('input', (e) => {
        this.globalSearchQuery = (e.target.value || '').trim();
        this.renderBatchesList();
      });
    }

    const batchSearch = document.getElementById('archiveBatchSearchInput');
    if (batchSearch && !batchSearch.dataset.bound) {
      batchSearch.dataset.bound = 'true';
      batchSearch.addEventListener('input', (e) => {
        this.batchSearchQuery = (e.target.value || '').trim();
        this.renderBatchInvoicesTable();
      });
    }
  },

  setCategoryFilter(category) {
    const requested = category || 'all';
    if (!this.isManagerUser() && requested !== 'all' && !CASHIER_ALLOWED_ARCHIVE_CATEGORIES.includes(requested)) {
      this.activeCategoryFilter = 'all';
    } else {
      this.activeCategoryFilter = requested;
    }

    this.applyCategoryFilterAndRender();
  },

  applyCategoryFilterAndRender() {
    const allBatches = this.allBatchesCache || [];
    this.batchesCache =
      this.activeCategoryFilter === 'all'
        ? allBatches
        : allBatches.filter((b) => (b.category || 'sales') === this.activeCategoryFilter);

    this.updateCategoryTabsUI();
    this.updateSummaryCards();
    this.renderBatchesList();
  },

  updateCategoryTabsUI() {
    const allBatches = this.allBatchesCache || [];
    const counts = {
      all: allBatches.length,
      sales: 0,
      suppliers: 0,
      customers: 0,
      treasuries: 0,
      financials: 0,
      transfers: 0,
    };

    allBatches.forEach((b) => {
      const cat = b.category || 'sales';
      if (counts[cat] !== undefined) counts[cat] += 1;
    });

    const baseLabels = {
      all: '🗂️ الكل',
      sales: '🛒 فواتير المبيعات',
      suppliers: '📦 فواتير الموردين',
      customers: '👥 سجلات العملاء',
      treasuries: '🏦 حركات الخزائن',
      financials: '💸 المصروفات والإيرادات',
      transfers: '🔄 تحويلات المخازن',
    };

    document.querySelectorAll('#archiveCategoryTabs .filter-chip').forEach((btn) => {
      const cat = btn.dataset.category || 'all';
      const isAllowed = this.isManagerUser() || cat === 'all' || CASHIER_ALLOWED_ARCHIVE_CATEGORIES.includes(cat);
      btn.style.display = isAllowed ? '' : 'none';
      btn.classList.toggle('active', cat === this.activeCategoryFilter);
      if (baseLabels[cat]) {
        btn.textContent = `${baseLabels[cat]} (${UI.formatNumber(counts[cat] || 0)})`;
      }
    });
  },

  async render() {
    try {
      if (
        !this.isManagerUser() &&
        this.activeCategoryFilter !== 'all' &&
        !CASHIER_ALLOWED_ARCHIVE_CATEGORIES.includes(this.activeCategoryFilter)
      ) {
        this.activeCategoryFilter = 'all';
      }

      const allowedCats = this.getAllowedCategories();
      this.allBatchesCache = await getAllArchiveBatches(allowedCats);
      this.batchesCache =
        this.activeCategoryFilter === 'all'
          ? this.allBatchesCache
          : this.allBatchesCache.filter((b) => (b.category || 'sales') === this.activeCategoryFilter);

      this.updateCategoryTabsUI();
      this.updateSummaryCards();

      if (this.selectedBatchId !== null) {
        const match = this.allBatchesCache.find((b) => String(b.id) === String(this.selectedBatchId));
        if (match && (this.isManagerUser() || CASHIER_ALLOWED_ARCHIVE_CATEGORIES.includes(match.category || 'sales'))) {
          await this.renderBatchDetailView(this.selectedBatchId);
          return;
        }
        this.selectedBatchId = null;
      }

      this.showListPanel();
      this.renderBatchesList();
    } catch (err) {
      console.error('Error rendering archive view:', err);
      UI.showToast('تعذر تحميل الأرشيف المنظم', 'error');
    }
  },

  showListPanel() {
    const listPanel = document.getElementById('archiveBatchesListPanel');
    const detailPanel = document.getElementById('archiveBatchDetailPanel');
    if (listPanel) listPanel.style.display = '';
    if (detailPanel) detailPanel.style.display = 'none';
  },

  showDetailPanel() {
    const listPanel = document.getElementById('archiveBatchesListPanel');
    const detailPanel = document.getElementById('archiveBatchDetailPanel');
    if (listPanel) listPanel.style.display = 'none';
    if (detailPanel) detailPanel.style.display = '';
  },

  updateSummaryCards() {
    const batches = this.batchesCache || [];
    const totalBatches = batches.length;
    const totalRecords = batches.reduce((s, b) => s + (Number(b.recordsCount || b.invoicesCount) || 0), 0);
    const totalValue = batches.reduce((s, b) => s + (Number(b.totalAmount) || 0), 0);
    const latest = batches[0] || null;

    const isSpecificCat = this.activeCategoryFilter !== 'all';
    const meta = isSpecificCat ? this.getCatMeta(this.activeCategoryFilter) : null;
    const unitLabel = meta ? meta.unitLabel : 'سجل';
    const categoryHint = meta
      ? `${meta.icon} ${meta.label}`
      : (this.isManagerUser() ? 'جميع الأقسام النشطة' : 'فواتير المبيعات وسجلات العملاء');

    const setTxt = (id, txt) => {
      const el = document.getElementById(id);
      if (el) el.textContent = txt;
    };

    setTxt('archiveStatBatchesCount', `${UI.formatNumber(totalBatches)} دفعة`);
    setTxt('archiveStatCategoryHint', categoryHint);
    setTxt('archiveStatInvoicesCount', `${UI.formatNumber(totalRecords)} ${unitLabel}`);
    setTxt('archiveStatTotalValue', UI.formatCurrency(totalValue));
    setTxt(
      'archiveStatLatestBatch',
      latest ? `${latest.dateFormatted || UI.formatDate(latest.date)} · ${latest.timeFormatted || ''}` : 'لا توجد دفعات بعد'
    );
  },

  getPaymentMeta(inv) {
    const method = inv.paymentMethod || 'cash';
    if (method === 'shekek') {
      return {
        badgeHtml: `<span class="treasury-pill treasury-pill-shekek">📒 آجل / شكك</span>`,
        labelText: 'آجل / شكك (حساب عميل)',
        pillClass: 'shekek',
      };
    }

    const tMeta = getTreasuryAccountMeta(inv.treasuryId || method);
    if (method === 'partial') {
      return {
        badgeHtml: `<span class="treasury-pill treasury-pill-partial">🔀 دفع جزئي (${tMeta.icon} ${UI.escapeHtml(tMeta.shortName)})</span>
          <div style="font-size: 0.74rem; color: var(--text-muted); margin-top: 3px;">مدفوع: ${UI.formatCurrency(inv.paidAmount)} · شكك: ${UI.formatCurrency(inv.shekekAmount)}</div>`,
        labelText: `دفع جزئي (${tMeta.shortName}: ${UI.formatCurrency(inv.paidAmount)} + شكك: ${UI.formatCurrency(inv.shekekAmount)})`,
        pillClass: 'partial',
      };
    }

    return {
      badgeHtml: `<span class="treasury-pill treasury-pill-${tMeta.id}">${tMeta.icon} ${UI.escapeHtml(tMeta.shortName)}</span>`,
      labelText: tMeta.name,
      pillClass: tMeta.id,
    };
  },

  buildBatchBreakdownLine(batch) {
    const cat = batch.category || 'sales';
    const m = batch.summaryMetrics || {};

    if (cat === 'sales') {
      const parts = [];
      if (Number(batch.cashTotal) > 0) parts.push(`كاش: ${UI.formatCurrency(batch.cashTotal)}`);
      if (Number(batch.vodafoneTotal) > 0) parts.push(`فودافون كاش: ${UI.formatCurrency(batch.vodafoneTotal)}`);
      if (Number(batch.instapayTotal) > 0) parts.push(`إنستا باي: ${UI.formatCurrency(batch.instapayTotal)}`);
      if (Number(batch.shekekTotal) > 0) parts.push(`آجل/شكك: ${UI.formatCurrency(batch.shekekTotal)}`);
      if (Number(batch.partialTotal) > 0) parts.push(`دفع جزئي: ${UI.formatCurrency(batch.partialTotal)}`);
      return parts.length > 0 ? parts.join(' · ') : 'فواتير مبيعات متنوعة';
    }

    if (cat === 'suppliers') {
      const parts = [];
      if (Number(m.purchasesCount) > 0) parts.push(`شراء (${UI.formatNumber(m.purchasesCount)}): ${UI.formatCurrency(m.purchasesTotal || 0)}`);
      if (Number(m.salesBackCount) > 0) parts.push(`بيع/مرتجع (${UI.formatNumber(m.salesBackCount)}): ${UI.formatCurrency(m.salesBackTotal || 0)}`);
      if (Number(m.paymentsCount) > 0) parts.push(`مدفوعات (${UI.formatNumber(m.paymentsCount)}): ${UI.formatCurrency(m.paymentsTotal || 0)}`);
      return parts.length > 0 ? parts.join(' · ') : 'عمليات موردين متنوعة';
    }

    if (cat === 'customers') {
      const parts = [];
      if (Number(m.purchasesCount) > 0) parts.push(`مسحوبات (${UI.formatNumber(m.purchasesCount)}): ${UI.formatCurrency(m.purchasesTotal || 0)}`);
      if (Number(m.paymentsCount) > 0) parts.push(`تحصيلات (${UI.formatNumber(m.paymentsCount)}): ${UI.formatCurrency(m.paymentsTotal || 0)}`);
      return parts.length > 0 ? parts.join(' · ') : 'قيود عملاء متنوعة';
    }

    if (cat === 'treasuries') {
      const parts = [];
      if (Number(m.inCount) > 0) parts.push(`وارد (${UI.formatNumber(m.inCount)}): +${UI.formatCurrency(m.inTotal || 0)}`);
      if (Number(m.outCount) > 0) parts.push(`صادر (${UI.formatNumber(m.outCount)}): -${UI.formatCurrency(m.outTotal || 0)}`);
      if (Number(m.transferCount) > 0) parts.push(`تحويلات: ${UI.formatNumber(m.transferCount)}`);
      return parts.length > 0 ? parts.join(' · ') : 'حركات خزائن ومحافظ';
    }

    if (cat === 'financials') {
      const parts = [];
      if (Number(m.expenseCount) > 0) parts.push(`مصروفات (${UI.formatNumber(m.expenseCount)}): ${UI.formatCurrency(m.expenseTotal || 0)}`);
      if (Number(m.revenueCount) > 0) parts.push(`إيرادات (${UI.formatNumber(m.revenueCount)}): ${UI.formatCurrency(m.revenueTotal || 0)}`);
      return parts.length > 0 ? parts.join(' · ') : 'مصروفات وإيرادات يومية';
    }

    if (cat === 'transfers') {
      const totalQty = Number(m.totalQty) || 0;
      return `إجمالي القطع المحولة بين المخازن: ${UI.formatNumber(totalQty)} قطعة`;
    }

    return 'سجل مؤرشف';
  },

  renderBatchesList() {
    const container = document.getElementById('archiveBatchesContainer');
    if (!container) return;

    let list = this.batchesCache || [];
    if (this.globalSearchQuery) {
      const q = UI.normalizeText(this.globalSearchQuery);
      list = list.filter((b) => {
        const refsText = (b.refs || b.invoiceRefs || []).map((r) => r.invoiceNumber || '').join(' ');
        const scopeName = b.scopeContext && b.scopeContext.partyName ? b.scopeContext.partyName : '';
        const meta = this.getCatMeta(b.category || 'sales');
        const hay = UI.normalizeText(
          `${b.label || ''} ${meta.label} ${scopeName} #${b.batchNumber} ${b.dateFormatted || ''} ${refsText}`
        );
        return hay.includes(q);
      });
    }

    if (list.length === 0) {
      const activeMeta = this.activeCategoryFilter !== 'all' ? this.getCatMeta(this.activeCategoryFilter) : null;
      container.innerHTML = `
        <div class="empty-state" style="padding: 48px 18px; grid-column: 1 / -1;">
          <div class="empty-state-icon">${activeMeta ? activeMeta.icon : '🗂️'}</div>
          <div class="empty-state-title">
            ${
              this.globalSearchQuery
                ? 'لا توجد دفعات أرشفة مطابقة للبحث'
                : activeMeta
                  ? `لا توجد دفعات مؤرشفة في قسم (${activeMeta.label}) حالياً`
                  : 'الأرشيف فارغ حالياً'
            }
          </div>
          <div class="empty-state-text">
            ${
              this.globalSearchQuery
                ? `لم يتم العثور على دفعات أرشفة تطابق "${UI.escapeHtml(this.globalSearchQuery)}".`
                : 'يمكنك ترحيل أي سجل من صفحات البرنامج عبر زر "📦 ترحيل إلى الأرشيف" ليظهر هنا منظماً حسب قسمه دون التأثير على أي حسابات مالية.'
            }
          </div>
          ${
            !this.globalSearchQuery
              ? `<button type="button" class="btn btn-primary" style="margin-top: 14px;" onclick="App.navigateTo('sales')">🛒 الذهاب إلى شاشة البيع</button>`
              : ''
          }
        </div>
      `;
      return;
    }

    container.innerHTML = list
      .map((b) => {
        const cat = b.category || 'sales';
        const meta = this.getCatMeta(cat);
        const countNum = Number(b.recordsCount || b.invoicesCount) || 0;
        const scopeName = b.scopeContext && b.scopeContext.partyName ? b.scopeContext.partyName : '';

        const title = b.isLegacyFallback
          ? 'دفعة فواتير مؤرشفة سابقة'
          : `دفعة #${UI.formatNumber(b.batchNumber)}${scopeName ? ` — ${scopeName}` : ''}`;

        const subtitle = `${b.dateFormatted || UI.formatDate(b.date)}${b.timeFormatted ? ` · الساعة ${b.timeFormatted}` : ''}`;
        const breakdownLine = this.buildBatchBreakdownLine(b);
        const batchArg = typeof b.id === 'string' ? `'${UI.escapeHtml(b.id)}'` : Number(b.id);

        const metricRowHtml =
          cat === 'transfers'
            ? `<div class="archive-batch-total-row">
                <span class="archive-batch-total-label">إجمالي الكميات المحولة</span>
                <span class="archive-batch-total-val tabular-num" style="color: var(--primary);">${UI.formatNumber(b.summaryMetrics?.totalQty || 0)} قطعة</span>
              </div>`
            : `<div class="archive-batch-total-row">
                <span class="archive-batch-total-label">إجمالي قيمة السجلات</span>
                <span class="archive-batch-total-val tabular-num">${UI.formatCurrency(b.totalAmount || 0)}</span>
              </div>`;

        return `
          <article class="archive-batch-card ${meta.colorClass}" onclick="Archive.openBatch(${batchArg})">
            <div class="archive-batch-card-top">
              <span class="archive-cat-tag ${meta.colorClass}">${meta.icon} ${UI.escapeHtml(meta.label)}</span>
              <span class="archive-batch-count tabular-num">${UI.formatNumber(countNum)} ${UI.escapeHtml(meta.unitLabel)}</span>
            </div>

            <div class="archive-batch-card-head">
              <div>
                <div class="archive-batch-title">${UI.escapeHtml(title)}</div>
                <div class="archive-batch-meta">📅 بتاريخ ${UI.escapeHtml(subtitle)}</div>
              </div>
            </div>

            ${metricRowHtml}

            <div class="archive-batch-breakdown">${UI.escapeHtml(breakdownLine)}</div>

            <div class="archive-batch-actions" onclick="event.stopPropagation()">
              <button type="button" class="btn btn-primary btn-sm" onclick="Archive.openBatch(${batchArg})">📂 فتح الدفعة والسجلات</button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="Archive.printBatchSummary(${batchArg})" title="طباعة / PDF لكشف الدفعة">🖨️ طباعة PDF</button>
            </div>
          </article>
        `;
      })
      .join('');
  },

  async openBatch(batchId) {
    this.batchSearchQuery = '';
    this.batchPaymentFilter = 'all';

    const searchInput = document.getElementById('archiveBatchSearchInput');
    if (searchInput) searchInput.value = '';

    await this.renderBatchDetailView(batchId);
  },

  backToBatches() {
    this.selectedBatchId = null;
    this.activeBatchDetails = null;
    this.showListPanel();
    this.renderBatchesList();
  },

  async renderBatchDetailView(batchId) {
    const details = await getArchiveBatchDetails(batchId);
    if (!details) {
      UI.showToast('لم يتم العثور على بيانات دفعة الأرشفة', 'error');
      this.backToBatches();
      return;
    }

    const cat = details.category || details.batch?.category || 'sales';
    if (!this.isManagerUser() && !CASHIER_ALLOWED_ARCHIVE_CATEGORIES.includes(cat)) {
      UI.showToast('هذا القسم من الأرشيف مخصص للمدير فقط', 'error');
      this.backToBatches();
      return;
    }

    this.selectedBatchId = batchId;
    this.activeBatchDetails = { ...details, category: cat };
    const batch = details.batch;
    const records = details.records || details.invoices || [];
    const meta = this.getCatMeta(cat);

    this.showDetailPanel();

    const titleEl = document.getElementById('archiveDetailBatchTitle');
    const metaEl = document.getElementById('archiveDetailBatchMeta');
    const countLabelEl = document.getElementById('archiveDetailCountLabel');
    const countEl = document.getElementById('archiveDetailBatchCount');
    const totalLabelEl = document.getElementById('archiveDetailTotalLabel');
    const totalEl = document.getElementById('archiveDetailBatchTotal');
    const tableIconEl = document.getElementById('archiveDetailTableIcon');
    const tableTitleEl = document.getElementById('archiveDetailTableTitle');
    const printBtn = document.getElementById('archiveDetailPrintBatchBtn');

    const scopeName = batch.scopeContext && batch.scopeContext.partyName ? ` (${batch.scopeContext.partyName})` : '';
    const title = batch.isLegacyFallback
      ? `${meta.icon} دفعة فواتير مؤرشفة سابقة`
      : `${meta.icon} دفعة #${UI.formatNumber(batch.batchNumber)} — ${meta.label}${scopeName}`;
    const sub = `📅 بتاريخ ${batch.dateFormatted || UI.formatDate(batch.date)}${batch.timeFormatted ? ` · الساعة ${batch.timeFormatted}` : ''}`;

    if (titleEl) titleEl.textContent = title;
    if (metaEl) metaEl.textContent = sub;
    if (countLabelEl) countLabelEl.textContent = `عدد (${meta.unitLabel})`;
    if (countEl) countEl.textContent = `${UI.formatNumber(records.length)} ${meta.unitLabel}`;
    if (tableIconEl) tableIconEl.textContent = meta.icon;
    if (tableTitleEl) tableTitleEl.textContent = `السجلات المحفوظة — ${meta.label}`;

    if (cat === 'transfers') {
      const totalQty = records.reduce((s, r) => s + (Number(r.qty) || 0), 0);
      if (totalLabelEl) totalLabelEl.textContent = 'إجمالي القطع المحولة';
      if (totalEl) {
        totalEl.textContent = `${UI.formatNumber(totalQty)} قطعة`;
        totalEl.style.color = 'var(--primary)';
      }
    } else {
      const computedVal = this.computeRecordsTotalAmount(cat, records, batch.totalAmount);
      if (totalLabelEl) totalLabelEl.textContent = 'إجمالي قيمة السجلات';
      if (totalEl) {
        totalEl.textContent = UI.formatCurrency(computedVal);
        totalEl.style.color = 'var(--success)';
      }
    }

    if (printBtn) {
      const arg = typeof batch.id === 'string' ? `'${UI.escapeHtml(batch.id)}'` : Number(batch.id);
      printBtn.setAttribute('onclick', `Archive.printBatchSummary(${arg})`);
    }

    this.renderBatchFilterChips();
    this.renderBatchTableHead();
    this.renderBatchInvoicesTable();
  },

  computeRecordsTotalAmount(cat, records, fallbackBatchTotal = 0) {
    if (!Array.isArray(records) || records.length === 0) return Number(fallbackBatchTotal) || 0;
    if (cat === 'sales') return records.reduce((s, r) => s + (Number(r.invoiceTotal) || 0), 0);
    if (cat === 'suppliers') return records.reduce((s, r) => s + (Number(r.totalAmount) || Number(r.paidAmount) || 0), 0);
    if (cat === 'customers') return records.reduce((s, r) => s + Math.abs(Number(r.price) || 0), 0);
    if (cat === 'treasuries' || cat === 'financials') return records.reduce((s, r) => s + (Number(r.amount) || 0), 0);
    return Number(fallbackBatchTotal) || 0;
  },

  getFilterChipsConfig(cat, records) {
    if (cat === 'sales') {
      const counts = { all: records.length, cash: 0, vodafone_cash: 0, instapay: 0, shekek: 0, partial: 0 };
      records.forEach((inv) => {
        const m = inv.paymentMethod || 'cash';
        if (counts[m] !== undefined) counts[m] += 1;
        else counts.cash += 1;
      });
      return [
        { mode: 'all', label: `الكل (${counts.all})` },
        { mode: 'cash', label: `💵 كاش (${counts.cash})` },
        { mode: 'vodafone_cash', label: `📱 فودافون كاش (${counts.vodafone_cash})` },
        { mode: 'instapay', label: `⚡ إنستا باي (${counts.instapay})` },
        { mode: 'shekek', label: `📒 آجل / شكك (${counts.shekek})` },
        { mode: 'partial', label: `🔀 دفع جزئي (${counts.partial})` },
      ];
    }

    if (cat === 'suppliers') {
      const counts = { all: records.length, invoice: 0, sale_to_supplier: 0, payment: 0 };
      records.forEach((r) => {
        const t = r.type || 'invoice';
        if (counts[t] !== undefined) counts[t] += 1;
        else counts.invoice += 1;
      });
      return [
        { mode: 'all', label: `الكل (${counts.all})` },
        { mode: 'invoice', label: `🧾 فواتير شراء (${counts.invoice})` },
        { mode: 'sale_to_supplier', label: `📤 بيع / مرتجع للمورد (${counts.sale_to_supplier})` },
        { mode: 'payment', label: `💵 مدفوعات (${counts.payment})` },
      ];
    }

    if (cat === 'customers') {
      const counts = { all: records.length, purchase: 0, payment: 0 };
      records.forEach((r) => {
        if (r.type === 'payment' || Number(r.price) < 0) counts.payment += 1;
        else counts.purchase += 1;
      });
      return [
        { mode: 'all', label: `الكل (${counts.all})` },
        { mode: 'purchase', label: `🔧 بضاعة وفواتير (${counts.purchase})` },
        { mode: 'payment', label: `💵 دفعات سداد (${counts.payment})` },
      ];
    }

    if (cat === 'treasuries') {
      const counts = { all: records.length, in: 0, out: 0, transfer: 0 };
      records.forEach((r) => {
        if (r.type === 'transfer_in' || r.type === 'transfer_out') counts.transfer += 1;
        if (r.direction === 'out') counts.out += 1;
        else counts.in += 1;
      });
      return [
        { mode: 'all', label: `الكل (${counts.all})` },
        { mode: 'in', label: `⬇️ وارد + (${counts.in})` },
        { mode: 'out', label: `⬆️ صادر - (${counts.out})` },
        { mode: 'transfer', label: `🔄 تحويلات داخلية (${counts.transfer})` },
      ];
    }

    if (cat === 'financials') {
      const counts = { all: records.length, expense: 0, revenue: 0 };
      records.forEach((r) => {
        if (r.entryType === 'revenue') counts.revenue += 1;
        else counts.expense += 1;
      });
      return [
        { mode: 'all', label: `الكل (${counts.all})` },
        { mode: 'expense', label: `💸 مصروفات (${counts.expense})` },
        { mode: 'revenue', label: `💵 إيرادات أخرى (${counts.revenue})` },
      ];
    }

    return [];
  },

  renderBatchFilterChips() {
    const wrapper = document.getElementById('archiveBatchFilterBarWrapper');
    const tabsEl = document.getElementById('archiveBatchPaymentFilterTabs');
    if (!wrapper || !tabsEl || !this.activeBatchDetails) return;

    const cat = this.activeBatchDetails.category || 'sales';
    const records = this.activeBatchDetails.records || this.activeBatchDetails.invoices || [];
    const chips = this.getFilterChipsConfig(cat, records);

    if (chips.length === 0) {
      wrapper.style.display = 'none';
      tabsEl.innerHTML = '';
      return;
    }

    wrapper.style.display = '';
    tabsEl.innerHTML = chips
      .map(
        (c) =>
          `<button type="button" class="filter-chip ${this.batchPaymentFilter === c.mode ? 'active' : ''}" data-mode="${UI.escapeHtml(c.mode)}" onclick="Archive.setBatchPaymentFilter('${UI.escapeHtml(c.mode)}')">${UI.escapeHtml(c.label)}</button>`
      )
      .join('');
  },

  setBatchPaymentFilter(mode) {
    this.batchPaymentFilter = mode || 'all';
    if (this.activeBatchDetails) {
      this.renderBatchFilterChips();
      this.renderBatchInvoicesTable();
    }
  },

  getTableColumns(cat) {
    if (cat === 'sales') {
      return {
        colspan: 8,
        headHtml: `<tr>
          <th style="width: 45px;">#</th>
          <th>رقم الفاتورة</th>
          <th>العميل</th>
          <th>المخزن والأصناف</th>
          <th>طريقة الدفع</th>
          <th>التاريخ</th>
          <th>الإجمالي</th>
          <th style="width: 170px;">الإجراء</th>
        </tr>`,
      };
    }

    if (cat === 'suppliers') {
      return {
        colspan: 8,
        headHtml: `<tr>
          <th style="width: 45px;">#</th>
          <th>النوع والرقم</th>
          <th>المورد</th>
          <th>المخزن والتفاصيل</th>
          <th>التاريخ</th>
          <th>القيمة</th>
          <th>المدفوع / المتبقي</th>
          <th style="width: 140px;">الإجراء</th>
        </tr>`,
      };
    }

    if (cat === 'customers') {
      return {
        colspan: 7,
        headHtml: `<tr>
          <th style="width: 45px;">#</th>
          <th>العميل</th>
          <th>نوع القيد</th>
          <th>قطعة الغيار / البيان</th>
          <th>التفاصيل / الخزنة</th>
          <th>التاريخ</th>
          <th>المبلغ</th>
        </tr>`,
      };
    }

    if (cat === 'treasuries') {
      return {
        colspan: 7,
        headHtml: `<tr>
          <th style="width: 45px;">#</th>
          <th>الخزنة / المحفظة</th>
          <th>الاتجاه والنوع</th>
          <th>البيان والطرف</th>
          <th>الملاحظات</th>
          <th>التاريخ</th>
          <th>المبلغ</th>
        </tr>`,
      };
    }

    if (cat === 'financials') {
      return {
        colspan: 7,
        headHtml: `<tr>
          <th style="width: 45px;">#</th>
          <th>النوع</th>
          <th>البيان</th>
          <th>التصنيف</th>
          <th>الخزنة</th>
          <th>التاريخ</th>
          <th>المبلغ</th>
        </tr>`,
      };
    }

    // transfers
    return {
      colspan: 6,
      headHtml: `<tr>
        <th style="width: 45px;">#</th>
        <th>قطعة الغيار / الصنف</th>
        <th>من مخزن</th>
        <th>إلى مخزن</th>
        <th>الكمية المحولة</th>
        <th>التاريخ والملاحظات</th>
      </tr>`,
    };
  },

  renderBatchTableHead() {
    const thead = document.getElementById('archiveDetailTableHead');
    if (!thead || !this.activeBatchDetails) return;
    const cat = this.activeBatchDetails.category || 'sales';
    thead.innerHTML = this.getTableColumns(cat).headHtml;
  },

  filterBatchRecords(cat, records) {
    const mode = this.batchPaymentFilter || 'all';
    const q = UI.normalizeText(this.batchSearchQuery || '');

    return records.filter((rec) => {
      if (mode !== 'all') {
        if (cat === 'sales' && (rec.paymentMethod || 'cash') !== mode) return false;
        if (cat === 'suppliers' && (rec.type || 'invoice') !== mode) return false;
        if (cat === 'customers') {
          const isPay = rec.type === 'payment' || Number(rec.price) < 0;
          if (mode === 'payment' && !isPay) return false;
          if (mode === 'purchase' && isPay) return false;
        }
        if (cat === 'treasuries') {
          if (mode === 'in' && rec.direction === 'out') return false;
          if (mode === 'out' && rec.direction !== 'out') return false;
          if (mode === 'transfer' && rec.type !== 'transfer_in' && rec.type !== 'transfer_out') return false;
        }
        if (cat === 'financials') {
          const et = rec.entryType === 'revenue' ? 'revenue' : 'expense';
          if (et !== mode) return false;
        }
      }

      if (q) {
        let rawText = '';
        if (cat === 'sales') {
          const itemsText = (rec.items || []).map((it) => it.name || '').join(' ');
          rawText = `${rec.invoiceNumber || ''} ${rec.customerName || ''} ${rec.warehouseName || ''} ${rec.date || ''} ${itemsText} ${rec.notes || ''}`;
        } else if (cat === 'suppliers') {
          const itemsText = (rec.items || []).map((it) => it.productName || it.name || '').join(' ');
          rawText = `${rec.invoiceNumber || ''} ${rec.supplierName || ''} ${rec.warehouseName || ''} ${rec.date || ''} ${itemsText} ${rec.notes || ''}`;
        } else if (cat === 'customers') {
          rawText = `${rec.customerName || ''} ${rec.name || ''} ${rec.notes || ''} ${rec.date || ''}`;
        } else if (cat === 'treasuries') {
          const tMeta = getTreasuryAccountMeta(rec.treasuryId);
          rawText = `${tMeta.name} ${rec.title || ''} ${rec.partyName || ''} ${rec.notes || ''} ${rec.date || ''}`;
        } else if (cat === 'financials') {
          rawText = `${rec.title || ''} ${rec.category || ''} ${rec.notes || ''} ${rec.date || ''}`;
        } else if (cat === 'transfers') {
          rawText = `${rec.productName || rec.itemName || ''} ${rec.fromWarehouseName || ''} ${rec.toWarehouseName || ''} ${rec.notes || ''} ${rec.date || ''}`;
        }

        if (!UI.normalizeText(rawText).includes(q)) return false;
      }

      return true;
    });
  },

  renderBatchInvoicesTable() {
    const tbody = document.getElementById('archiveBatchInvoicesBody');
    const summaryEl = document.getElementById('archiveDetailFilteredSummary');
    if (!tbody || !this.activeBatchDetails) return;

    const cat = this.activeBatchDetails.category || 'sales';
    const meta = this.getCatMeta(cat);
    const allRecords = this.activeBatchDetails.records || this.activeBatchDetails.invoices || [];
    const filtered = this.filterBatchRecords(cat, allRecords);
    const { colspan } = this.getTableColumns(cat);

    if (summaryEl) {
      if (cat === 'transfers') {
        const qtySum = filtered.reduce((s, r) => s + (Number(r.qty) || 0), 0);
        summaryEl.textContent = `عرض ${UI.formatNumber(filtered.length)} من أصل ${UI.formatNumber(allRecords.length)} ${meta.unitLabel} · الكمية المعروضة: ${UI.formatNumber(qtySum)} قطعة`;
      } else {
        const valSum = this.computeRecordsTotalAmount(cat, filtered, 0);
        summaryEl.textContent = `عرض ${UI.formatNumber(filtered.length)} من أصل ${UI.formatNumber(allRecords.length)} ${meta.unitLabel} · الإجمالي المعروض: ${UI.formatCurrency(valSum)}`;
      }
    }

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="${colspan}" style="text-align: center; padding: 32px 16px; color: var(--text-muted);">
            لا توجد سجلات مطابقة لخيارات البحث أو الفلتر داخل هذه الدفعة.
          </td>
        </tr>
      `;
      return;
    }

    if (cat === 'sales') {
      tbody.innerHTML = filtered
        .map((inv, idx) => {
          const payMeta = this.getPaymentMeta(inv);
          const itemsPreview = (inv.items || [])
            .slice(0, 2)
            .map((it) => `${it.name}${Number(it.qty) > 1 ? ` ×${it.qty}` : ''}`)
            .join('، ');
          const extraItems = (inv.items || []).length > 2 ? ` (+${inv.items.length - 2})` : '';
          const storeArg = `'${inv.store}'`;

          return `
            <tr>
              <td class="tabular-num">${idx + 1}</td>
              <td class="tabular-num" style="font-weight: 800; color: var(--primary);">
                <button type="button" class="archive-inv-link" onclick="Archive.openInvoiceDetails(${storeArg}, ${inv.id})">
                  ${UI.escapeHtml(inv.invoiceNumber)}
                </button>
              </td>
              <td style="font-weight: 700;">${UI.escapeHtml(inv.customerName)}</td>
              <td>
                <div style="font-weight: 700; color: var(--text-primary);">${UI.escapeHtml(inv.warehouseName || 'غير محدد')} · ${(inv.items || []).length} صنف</div>
                ${itemsPreview ? `<div style="font-size: 0.76rem; color: var(--text-muted);">${UI.escapeHtml(itemsPreview + extraItems)}</div>` : ''}
              </td>
              <td>${payMeta.badgeHtml}</td>
              <td class="tabular-num">${UI.formatDate(inv.date)}</td>
              <td class="table-amount" style="color: ${inv.paymentMethod === 'shekek' ? 'var(--danger)' : 'var(--success)'};">
                ${UI.formatCurrency(inv.invoiceTotal)}
              </td>
              <td>
                <div class="table-actions">
                  <button type="button" class="btn btn-primary btn-sm" onclick="Archive.openInvoiceDetails(${storeArg}, ${inv.id})" title="عرض تفاصيل الفاتورة">👁️ التفاصيل</button>
                  <button type="button" class="btn btn-secondary btn-sm" onclick="Archive.printInvoice(${storeArg}, ${inv.id})" title="طباعة / PDF">🖨️ PDF</button>
                  <button type="button" class="btn btn-secondary btn-sm" onclick="Archive.shareInvoiceWhatsApp(${storeArg}, ${inv.id})" title="واتساب">💬</button>
                </div>
              </td>
            </tr>
          `;
        })
        .join('');
      return;
    }

    if (cat === 'suppliers') {
      tbody.innerHTML = filtered
        .map((r, idx) => {
          const isPay = r.type === 'payment';
          const isSaleBack = r.type === 'sale_to_supplier';
          const badge = isPay
            ? `<span class="badge badge-success">💵 سداد</span>`
            : isSaleBack
              ? `<span class="badge badge-info">📤 بيع للمورد</span>`
              : `<span class="badge badge-primary">🧾 شراء</span>`;
          const valAmount = isPay ? Number(r.paidAmount) || 0 : Number(r.totalAmount) || 0;
          const paidVal = Number(r.paidAmount) || 0;
          const remVal = isPay || isSaleBack ? 0 : Math.max(0, valAmount - paidVal);
          const itemsPreview = (r.items || [])
            .slice(0, 2)
            .map((it) => `${it.productName || it.name}${Number(it.qty) > 1 ? ` ×${it.qty}` : ''}`)
            .join('، ');
          const extraItems = (r.items || []).length > 2 ? ` (+${r.items.length - 2})` : '';
          const paidCell = isPay
            ? `<span style="color: var(--success); font-weight: 700;">مسدد: ${UI.formatCurrency(paidVal)}</span>`
            : isSaleBack
              ? `<span style="color: var(--primary); font-weight: 700;">خصم من الحساب</span>`
              : `<div>مدفوع: ${UI.formatCurrency(paidVal)}</div>
                 <div style="font-size: 0.76rem; font-weight: 800; color: ${remVal > 0 ? 'var(--danger)' : 'var(--success)'};">متبقي: ${UI.formatCurrency(remVal)}</div>`;

          return `
            <tr>
              <td class="tabular-num">${idx + 1}</td>
              <td>
                <div>${badge}</div>
                <div class="tabular-num" style="font-size: 0.78rem; font-weight: 800; color: var(--text-muted); margin-top: 3px;">${UI.escapeHtml(r.invoiceNumber || `OP-${r.id}`)}</div>
              </td>
              <td style="font-weight: 700;">${UI.escapeHtml(r.supplierName || `مورد #${r.supplierId}`)}</td>
              <td>
                <div style="font-weight: 700;">${UI.escapeHtml(r.warehouseName || (isPay ? 'سداد مالي' : 'غير محدد'))}</div>
                ${itemsPreview ? `<div style="font-size: 0.76rem; color: var(--text-muted);">${UI.escapeHtml(itemsPreview + extraItems)}</div>` : ''}
                ${r.notes ? `<div style="font-size: 0.74rem; color: var(--text-muted);">${UI.escapeHtml(r.notes)}</div>` : ''}
              </td>
              <td class="tabular-num">${UI.formatDate(r.date)}</td>
              <td class="table-amount tabular-num">${UI.formatCurrency(valAmount)}</td>
              <td class="tabular-num">${paidCell}</td>
              <td>
                <div class="table-actions">
                  ${isSaleBack ? `<button type="button" class="btn btn-secondary btn-sm" onclick="Suppliers.printSupplierSaleInvoice(${r.id})" title="طباعة / PDF">🖨️ PDF</button>` : !isPay ? `<button type="button" class="btn btn-secondary btn-sm" onclick="Suppliers.printPurchaseInvoice(${r.id})" title="طباعة / PDF">🖨️ PDF</button>` : ''}
                  <button type="button" class="btn btn-primary btn-sm" onclick="Suppliers.openSupplierDetails(${Number(r.supplierId)})" title="ملف المورد">🏢 المورد</button>
                </div>
              </td>
            </tr>
          `;
        })
        .join('');
      return;
    }

    if (cat === 'customers') {
      tbody.innerHTML = filtered
        .map((r, idx) => {
          const isPay = r.type === 'payment' || Number(r.price) < 0;
          const absAmount = Math.abs(Number(r.price) || 0);
          const badge = isPay
            ? `<span class="badge badge-success">💵 دفعة سداد</span>`
            : `<span class="badge badge-danger">📒 مديونية / بضاعة</span>`;
          const trMeta = r.treasuryId ? getTreasuryAccountMeta(r.treasuryId) : null;
          const extra = [trMeta ? `${trMeta.icon} ${trMeta.shortName}` : '', r.notes || ''].filter(Boolean).join(' · ') || '—';

          return `
            <tr>
              <td class="tabular-num">${idx + 1}</td>
              <td style="font-weight: 700;">
                <button type="button" class="archive-inv-link" onclick="CustomerProducts.openCustomerDetails(${Number(r.customerId)})">
                  ${UI.escapeHtml(r.customerName || `عميل #${r.customerId}`)}
                </button>
              </td>
              <td>${badge}</td>
              <td style="font-weight: 700;">${UI.escapeHtml(r.name || (isPay ? 'تحصيل دفعة' : 'بضاعة شكك'))}</td>
              <td style="font-size: 0.84rem; color: var(--text-secondary);">${UI.escapeHtml(extra)}</td>
              <td class="tabular-num">${UI.formatDate(r.date)}</td>
              <td class="table-amount tabular-num" style="color: ${isPay ? 'var(--success)' : 'var(--danger)'};">
                ${isPay ? `- ${UI.formatCurrency(absAmount)}` : UI.formatCurrency(absAmount)}
              </td>
            </tr>
          `;
        })
        .join('');
      return;
    }

    if (cat === 'treasuries') {
      tbody.innerHTML = filtered
        .map((tx, idx) => {
          const tMeta = getTreasuryAccountMeta(tx.treasuryId);
          const isOut = tx.direction === 'out';
          const isTransfer = tx.type === 'transfer_in' || tx.type === 'transfer_out';
          const dirBadge = isTransfer
            ? `<span class="badge badge-info">🔄 تحويل داخلي</span>`
            : isOut
              ? `<span class="badge badge-danger">⬆️ صادر (-)</span>`
              : `<span class="badge badge-success">⬇️ وارد (+)</span>`;
          return `
            <tr>
              <td class="tabular-num">${idx + 1}</td>
              <td><span class="treasury-pill treasury-pill-${tMeta.id}">${tMeta.icon} ${UI.escapeHtml(tMeta.shortName)}</span></td>
              <td>${dirBadge}</td>
              <td>
                <div style="font-weight: 700;">${UI.escapeHtml(tx.title || '-')}</div>
                ${tx.partyName ? `<div style="font-size: 0.76rem; color: var(--text-muted);">${UI.escapeHtml(tx.partyName)}</div>` : ''}
              </td>
              <td style="font-size: 0.84rem; color: var(--text-secondary);">${UI.escapeHtml(tx.notes || '—')}</td>
              <td class="tabular-num">${UI.formatDate(tx.date)}</td>
              <td class="table-amount tabular-num" style="color: ${isOut ? 'var(--danger)' : 'var(--success)'};">
                ${isOut ? '-' : '+'}${UI.formatCurrency(tx.amount || 0)}
              </td>
            </tr>
          `;
        })
        .join('');
      return;
    }

    if (cat === 'financials') {
      tbody.innerHTML = filtered
        .map((f, idx) => {
          const isRev = f.entryType === 'revenue';
          const tMeta = getTreasuryAccountMeta(f.treasuryId || 'cash');
          return `
            <tr>
              <td class="tabular-num">${idx + 1}</td>
              <td>${isRev ? `<span class="badge badge-success">💵 إيراد</span>` : `<span class="badge badge-danger">💸 مصروف</span>`}</td>
              <td>
                <div style="font-weight: 700;">${UI.escapeHtml(f.title || '-')}</div>
                ${f.notes ? `<div style="font-size: 0.76rem; color: var(--text-muted);">${UI.escapeHtml(f.notes)}</div>` : ''}
              </td>
              <td>${UI.escapeHtml(f.category || '-')}</td>
              <td><span class="treasury-pill treasury-pill-${tMeta.id}">${tMeta.icon} ${UI.escapeHtml(tMeta.shortName)}</span></td>
              <td class="tabular-num">${UI.formatDate(f.date)}</td>
              <td class="table-amount tabular-num" style="color: ${isRev ? 'var(--success)' : 'var(--danger)'};">
                ${UI.formatCurrency(f.amount || 0)}
              </td>
            </tr>
          `;
        })
        .join('');
      return;
    }

    // transfers
    tbody.innerHTML = filtered
      .map(
        (tr, idx) => `
          <tr>
            <td class="tabular-num">${idx + 1}</td>
            <td style="font-weight: 700;">🔧 ${UI.escapeHtml(tr.productName || tr.itemName || 'صنف غير محدد')}</td>
            <td><span class="badge badge-warning">📤 ${UI.escapeHtml(tr.fromWarehouseName || '-')}</span></td>
            <td><span class="badge badge-success">📥 ${UI.escapeHtml(tr.toWarehouseName || '-')}</span></td>
            <td class="table-amount tabular-num" style="color: var(--primary);">${UI.formatNumber(tr.qty || 0)} قطعة</td>
            <td>
              <div class="tabular-num" style="font-weight: 700;">${UI.formatDate(tr.date)}</div>
              ${tr.notes ? `<div style="font-size: 0.76rem; color: var(--text-muted);">${UI.escapeHtml(tr.notes)}</div>` : ''}
            </td>
          </tr>
        `
      )
      .join('');
  },

  async openInvoiceDetails(storeName, id) {
    try {
      const inv = await getPosInvoiceRecord(storeName, id);
      if (!inv) {
        UI.showToast('لم يتم العثور على بيانات الفاتورة', 'error');
        return;
      }

      this.currentDetailInvoice = inv;
      const payMeta = this.getPaymentMeta(inv);

      let batchLabel = 'غير مؤرشفة (نشطة)';
      if (inv.isArchived) {
        if (inv.archiveBatchId) {
          const b = this.allBatchesCache.find((x) => Number(x.id) === Number(inv.archiveBatchId));
          batchLabel = b ? b.label : `مؤرشفة · دفعة #${inv.archiveBatchId}`;
        } else {
          batchLabel = 'مؤرشفة (سابقاً)';
        }
      }

      const bodyEl = document.getElementById('archivedInvoiceDetailBody');
      if (bodyEl) {
        const itemsRows = (inv.items || [])
          .map(
            (it, i) => `
              <tr>
                <td class="tabular-num" style="text-align: center;">${i + 1}</td>
                <td style="font-weight: 700;">${UI.escapeHtml(it.name)}</td>
                <td class="tabular-num" style="text-align: center;">${UI.formatNumber(it.qty || 1)}</td>
                <td class="tabular-num">${UI.formatCurrency(it.unitPrice || 0)}</td>
                <td class="tabular-num" style="font-weight: 800;">${UI.formatCurrency((Number(it.qty) || 1) * (Number(it.unitPrice) || 0))}</td>
              </tr>
            `
          )
          .join('');

        bodyEl.innerHTML = `
          <div class="archive-inv-detail-head">
            <div>
              <div style="font-size: 0.78rem; color: var(--text-muted); font-weight: 700;">رقم الفاتورة</div>
              <div class="tabular-num" style="font-size: 1.25rem; font-weight: 900; color: var(--primary);">${UI.escapeHtml(inv.invoiceNumber)}</div>
            </div>
            <div style="text-align: left;">
              <div style="font-size: 0.78rem; color: var(--text-muted); font-weight: 700;">حالة الأرشفة</div>
              <div style="font-size: 0.85rem; font-weight: 800; color: var(--text-primary);">${UI.escapeHtml(batchLabel)}</div>
            </div>
          </div>

          <div class="archive-inv-meta-grid">
            <div><span class="meta-k">العميل:</span> <strong class="meta-v">${UI.escapeHtml(inv.customerName)}</strong></div>
            <div><span class="meta-k">المخزن / الفرع:</span> <strong class="meta-v">${UI.escapeHtml(inv.warehouseName || 'غير محدد')}</strong></div>
            <div><span class="meta-k">التاريخ:</span> <strong class="meta-v tabular-num">${UI.formatDate(inv.date)}</strong></div>
            <div><span class="meta-k">طريقة الدفع:</span> <strong class="meta-v">${UI.escapeHtml(payMeta.labelText)}</strong></div>
          </div>

          ${inv.notes ? `<div class="budget-audit-note" style="margin-bottom: 14px;">📝 ملاحظات: ${UI.escapeHtml(inv.notes)}</div>` : ''}

          <div class="table-responsive" style="margin-bottom: 14px;">
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width: 45px; text-align: center;">#</th>
                  <th>اسم قطعة الغيار</th>
                  <th style="width: 80px; text-align: center;">الكمية</th>
                  <th>سعر الوحدة</th>
                  <th>الإجمالي</th>
                </tr>
              </thead>
              <tbody>
                ${itemsRows || `<tr><td colspan="5" style="text-align: center; padding: 18px; color: var(--text-muted);">لا توجد بنود مفصلة</td></tr>`}
              </tbody>
            </table>
          </div>

          <div class="order-live-total-box" style="margin-bottom: 0;">
            <div>
              <div class="total-label">إجمالي الفاتورة</div>
              ${
                inv.paymentMethod === 'partial'
                  ? `<div style="font-size: 0.8rem; color: var(--text-secondary); margin-top: 2px;">مدفوع: ${UI.formatCurrency(inv.paidAmount)} · متبقي شكك: ${UI.formatCurrency(inv.shekekAmount)}</div>`
                  : ''
              }
            </div>
            <div class="total-value tabular-num">${UI.formatCurrency(inv.invoiceTotal)}</div>
          </div>
        `;
      }

      const printBtn = document.getElementById('modalArchivePrintBtn');
      const waBtn = document.getElementById('modalArchiveWhatsAppBtn');
      const dlBtn = document.getElementById('modalArchiveDownloadBtn');
      const storeArg = `'${inv.store}'`;

      if (printBtn) printBtn.setAttribute('onclick', `Archive.printInvoice(${storeArg}, ${inv.id})`);
      if (waBtn) waBtn.setAttribute('onclick', `Archive.shareInvoiceWhatsApp(${storeArg}, ${inv.id})`);
      if (dlBtn) dlBtn.setAttribute('onclick', `Archive.downloadInvoiceHtml(${storeArg}, ${inv.id})`);

      UI.openModal('archivedInvoiceDetailModal');
    } catch (err) {
      console.error('Error opening archived invoice details:', err);
      UI.showToast('حدث خطأ أثناء تحميل تفاصيل الفاتورة', 'error');
    }
  },

  buildPrintableInvoiceHtml(inv) {
    const payMeta = this.getPaymentMeta(inv);
    const storeName = (typeof Auth !== 'undefined' && Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts';

    const rows = (inv.items || [])
      .map(
        (it, i) => `
        <tr>
          <td style="text-align: center;">${i + 1}</td>
          <td style="font-weight: 700;">${UI.escapeHtml(it.name)}</td>
          <td style="text-align: center;">${UI.formatNumber(it.qty || 1)}</td>
          <td>${UI.formatCurrency(it.unitPrice || 0)}</td>
          <td style="font-weight: 800;">${UI.formatCurrency((Number(it.qty) || 1) * (Number(it.unitPrice) || 0))}</td>
        </tr>
      `
      )
      .join('');

    const docSubtitle =
      inv.paymentMethod === 'shekek'
        ? 'فاتورة مبيعات آجل (شكك) - قطع غيار النقل الثقيل'
        : 'فاتورة مبيعات - قطع غيار النقل الثقيل';

    const totalTitle =
      inv.paymentMethod === 'partial'
        ? 'إجمالي الفاتورة (المدفوع + المتبقي شكك)'
        : inv.paymentMethod === 'shekek'
          ? 'إجمالي الفاتورة المُرحّلة لحساب الشكك'
          : 'إجمالي الفاتورة المسددة';

    return `
      <div class="printable-sheet">
        <div class="statement-header">
          <div class="statement-title-group">
            <h2>${UI.escapeHtml(storeName)}</h2>
            <p>${docSubtitle}</p>
          </div>
          <div class="statement-badge">
            <div><strong>رقم الفاتورة:</strong> ${UI.escapeHtml(inv.invoiceNumber)}</div>
            <div><strong>التاريخ:</strong> ${UI.formatDate(inv.date)}</div>
            ${inv.isArchived ? `<div><strong>الحالة:</strong> مؤرشفة</div>` : ''}
          </div>
        </div>
        <div class="statement-client-info">
          <div class="statement-info-item"><label>العميل:</label><span>${UI.escapeHtml(inv.customerName)}</span></div>
          <div class="statement-info-item"><label>الفرع / المخزن:</label><span>${UI.escapeHtml(inv.warehouseName || '-')}</span></div>
          <div class="statement-info-item"><label>طريقة الدفع:</label><span>${UI.escapeHtml(payMeta.labelText)}</span></div>
        </div>
        <table class="statement-table">
          <thead>
            <tr>
              <th style="width: 45px; text-align: center;">#</th>
              <th>اسم قطعة الغيار</th>
              <th style="text-align: center;">الكمية</th>
              <th>سعر الوحدة</th>
              <th>الإجمالي</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="statement-total-bar">
          <div class="total-title">${totalTitle}</div>
          <div class="total-num">${UI.formatCurrency(inv.invoiceTotal)}</div>
        </div>
        ${inv.notes ? `<div style="margin-top: 10px; font-size: 0.9rem; color: #475569;"><strong>ملاحظات:</strong> ${UI.escapeHtml(inv.notes)}</div>` : ''}
      </div>
    `;
  },

  async printInvoice(storeName, id) {
    const inv = await getPosInvoiceRecord(storeName, id);
    if (!inv) {
      UI.showToast('لم يتم العثور على الفاتورة', 'error');
      return;
    }
    const html = this.buildPrintableInvoiceHtml(inv);
    UI.printHtmlDocument(`فاتورة مبيعات - ${inv.invoiceNumber}`, html, `فاتورة_${inv.invoiceNumber || inv.id}`);
  },

  async downloadInvoiceHtml(storeName, id) {
    const inv = await getPosInvoiceRecord(storeName, id);
    if (!inv) return;
    const storeTitle = (typeof Auth !== 'undefined' && Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts';
    const htmlBody = this.buildPrintableInvoiceHtml(inv);
    const fullDoc = UI.buildStandaloneHtmlDoc(`فاتورة ${inv.invoiceNumber} - ${storeTitle}`, htmlBody);
    const safeRef = (inv.invoiceNumber || `INV-${inv.id}`).replace(/[^a-zA-Z0-9\u0600-\u06FF_-]+/g, '_');
    UI.downloadBlobFile(`فاتورة_${safeRef}.html`, fullDoc, 'text/html;charset=utf-8');
    UI.showToast('تم تنزيل الفاتورة بنجاح', 'success');
  },

  async shareInvoiceWhatsApp(storeName, id) {
    const inv = await getPosInvoiceRecord(storeName, id);
    if (!inv) return;
    const payMeta = this.getPaymentMeta(inv);
    const storeTitle = (typeof Auth !== 'undefined' && Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts';

    const lines = [
      `*${storeTitle}*`,
      `🧾 *فاتورة مبيعات رقم:* ${inv.invoiceNumber}`,
      `👤 *العميل:* ${inv.customerName}`,
      `💳 *طريقة الدفع:* ${payMeta.labelText}`,
      `📅 *التاريخ:* ${UI.formatDate(inv.date)}`,
      `────────────────────`,
    ];

    (inv.items || []).forEach((it, idx) => {
      lines.push(
        `${idx + 1}. 🔧 ${it.name} (×${it.qty || 1}) = ${UI.formatCurrency((Number(it.qty) || 1) * (Number(it.unitPrice) || 0))}`
      );
    });

    lines.push(`────────────────────`);
    lines.push(`💰 *إجمالي الفاتورة:* *${UI.formatCurrency(inv.invoiceTotal)}*`);
    lines.push(`شكراً لتعاملكم معنا 🙏`);

    await UI.copyAndShareWhatsApp(lines.join('\n'));
  },

  async printBatchSummary(batchId) {
    try {
      const details = await getArchiveBatchDetails(batchId);
      if (!details) {
        UI.showToast('تعذر العثور على الدفعة للطباعة', 'error');
        return;
      }

      const cat = details.category || details.batch?.category || 'sales';
      if (!this.isManagerUser() && !CASHIER_ALLOWED_ARCHIVE_CATEGORIES.includes(cat)) {
        UI.showToast('هذا القسم من الأرشيف مخصص للمدير فقط', 'error');
        return;
      }

      const { batch } = details;
      const records = details.records || details.invoices || [];
      const meta = this.getCatMeta(cat);
      const storeName = (typeof Auth !== 'undefined' && Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts';
      const scopeName = batch.scopeContext && batch.scopeContext.partyName ? ` — ${batch.scopeContext.partyName}` : '';
      const title = batch.isLegacyFallback
        ? 'كشف فواتير مؤرشفة سابقة'
        : `كشف دفعة أرشفة #${UI.formatNumber(batch.batchNumber)} (${meta.label}${scopeName})`;

      let theadHtml = '';
      let rowsHtml = '';
      let summaryLabel = '';
      let summaryVal = '';

      if (cat === 'sales') {
        theadHtml = `<tr>
          <th style="width: 40px; text-align: center;">#</th>
          <th>رقم الفاتورة</th>
          <th>العميل</th>
          <th>طريقة الدفع</th>
          <th style="text-align: center;">التاريخ</th>
          <th style="text-align: left;">الإجمالي</th>
        </tr>`;
        rowsHtml = records
          .map((inv, idx) => {
            const payMeta = this.getPaymentMeta(inv);
            return `<tr>
              <td style="text-align: center;">${idx + 1}</td>
              <td style="font-weight: 700;">${UI.escapeHtml(inv.invoiceNumber)}</td>
              <td style="font-weight: 700;">${UI.escapeHtml(inv.customerName)}</td>
              <td>${UI.escapeHtml(payMeta.labelText)}</td>
              <td style="text-align: center;">${UI.formatDate(inv.date)}</td>
              <td style="font-weight: 800; text-align: left;">${UI.formatCurrency(inv.invoiceTotal)}</td>
            </tr>`;
          })
          .join('');
        const totalVal = records.reduce((s, inv) => s + (Number(inv.invoiceTotal) || 0), 0);
        summaryLabel = `إجمالي قيمة فواتير الدفعة (${UI.formatNumber(records.length)} فاتورة)`;
        summaryVal = UI.formatCurrency(totalVal);
      } else if (cat === 'suppliers') {
        theadHtml = `<tr>
          <th style="width: 40px; text-align: center;">#</th>
          <th>النوع والرقم</th>
          <th>المورد</th>
          <th>المخزن / البيان</th>
          <th style="text-align: center;">التاريخ</th>
          <th>المدفوع</th>
          <th style="text-align: left;">القيمة</th>
        </tr>`;
        rowsHtml = records
          .map((r, idx) => {
            const typeText = r.type === 'payment' ? 'سداد' : r.type === 'sale_to_supplier' ? 'بيع/مرتجع للمورد' : 'فاتورة شراء';
            const valAmount = r.type === 'payment' ? Number(r.paidAmount) || 0 : Number(r.totalAmount) || 0;
            return `<tr>
              <td style="text-align: center;">${idx + 1}</td>
              <td style="font-weight: 700;">${typeText} (${UI.escapeHtml(r.invoiceNumber || `OP-${r.id}`)})</td>
              <td style="font-weight: 700;">${UI.escapeHtml(r.supplierName || `مورد #${r.supplierId}`)}</td>
              <td>${UI.escapeHtml(r.warehouseName || r.notes || '-')}</td>
              <td style="text-align: center;">${UI.formatDate(r.date)}</td>
              <td>${UI.formatCurrency(r.paidAmount || 0)}</td>
              <td style="font-weight: 800; text-align: left;">${UI.formatCurrency(valAmount)}</td>
            </tr>`;
          })
          .join('');
        const totalVal = this.computeRecordsTotalAmount(cat, records, batch.totalAmount);
        summaryLabel = `إجمالي قيمة عمليات الموردين (${UI.formatNumber(records.length)} عملية)`;
        summaryVal = UI.formatCurrency(totalVal);
      } else if (cat === 'customers') {
        theadHtml = `<tr>
          <th style="width: 40px; text-align: center;">#</th>
          <th>العميل</th>
          <th>النوع</th>
          <th>البيان / الصنف</th>
          <th style="text-align: center;">التاريخ</th>
          <th style="text-align: left;">المبلغ</th>
        </tr>`;
        rowsHtml = records
          .map((r, idx) => {
            const isPay = r.type === 'payment' || Number(r.price) < 0;
            const absAmt = Math.abs(Number(r.price) || 0);
            return `<tr>
              <td style="text-align: center;">${idx + 1}</td>
              <td style="font-weight: 700;">${UI.escapeHtml(r.customerName || `عميل #${r.customerId}`)}</td>
              <td>${isPay ? 'دفعة سداد' : 'مسحوبات شكك'}</td>
              <td>${UI.escapeHtml(r.name || '-')}</td>
              <td style="text-align: center;">${UI.formatDate(r.date)}</td>
              <td style="font-weight: 800; text-align: left;">${isPay ? `- ${UI.formatCurrency(absAmt)}` : UI.formatCurrency(absAmt)}</td>
            </tr>`;
          })
          .join('');
        const totalVal = this.computeRecordsTotalAmount(cat, records, batch.totalAmount);
        summaryLabel = `إجمالي قيمة قيود العملاء (${UI.formatNumber(records.length)} قيد)`;
        summaryVal = UI.formatCurrency(totalVal);
      } else if (cat === 'treasuries') {
        theadHtml = `<tr>
          <th style="width: 40px; text-align: center;">#</th>
          <th>الخزنة</th>
          <th>النوع</th>
          <th>البيان</th>
          <th style="text-align: center;">التاريخ</th>
          <th style="text-align: left;">المبلغ</th>
        </tr>`;
        rowsHtml = records
          .map((tx, idx) => {
            const tMeta = getTreasuryAccountMeta(tx.treasuryId);
            const isOut = tx.direction === 'out';
            return `<tr>
              <td style="text-align: center;">${idx + 1}</td>
              <td style="font-weight: 700;">${UI.escapeHtml(tMeta.shortName)}</td>
              <td>${isOut ? 'صادر (-)' : 'وارد (+)'}</td>
              <td>${UI.escapeHtml(tx.title || '-')}</td>
              <td style="text-align: center;">${UI.formatDate(tx.date)}</td>
              <td style="font-weight: 800; text-align: left;">${isOut ? '-' : '+'}${UI.formatCurrency(tx.amount || 0)}</td>
            </tr>`;
          })
          .join('');
        const totalVal = this.computeRecordsTotalAmount(cat, records, batch.totalAmount);
        summaryLabel = `إجمالي حركة الخزائن بالدفعة (${UI.formatNumber(records.length)} حركة)`;
        summaryVal = UI.formatCurrency(totalVal);
      } else if (cat === 'financials') {
        theadHtml = `<tr>
          <th style="width: 40px; text-align: center;">#</th>
          <th>النوع</th>
          <th>البيان</th>
          <th>التصنيف</th>
          <th style="text-align: center;">التاريخ</th>
          <th style="text-align: left;">المبلغ</th>
        </tr>`;
        rowsHtml = records
          .map((f, idx) => {
            const isRev = f.entryType === 'revenue';
            return `<tr>
              <td style="text-align: center;">${idx + 1}</td>
              <td>${isRev ? 'إيراد آخر' : 'مصروف يومي'}</td>
              <td style="font-weight: 700;">${UI.escapeHtml(f.title || '-')}</td>
              <td>${UI.escapeHtml(f.category || '-')}</td>
              <td style="text-align: center;">${UI.formatDate(f.date)}</td>
              <td style="font-weight: 800; text-align: left;">${UI.formatCurrency(f.amount || 0)}</td>
            </tr>`;
          })
          .join('');
        const totalVal = this.computeRecordsTotalAmount(cat, records, batch.totalAmount);
        summaryLabel = `إجمالي البنود بالدفعة (${UI.formatNumber(records.length)} بند)`;
        summaryVal = UI.formatCurrency(totalVal);
      } else {
        // transfers
        theadHtml = `<tr>
          <th style="width: 40px; text-align: center;">#</th>
          <th>الصنف</th>
          <th>من مخزن</th>
          <th>إلى مخزن</th>
          <th style="text-align: center;">التاريخ</th>
          <th style="text-align: left;">الكمية</th>
        </tr>`;
        rowsHtml = records
          .map(
            (tr, idx) => `<tr>
              <td style="text-align: center;">${idx + 1}</td>
              <td style="font-weight: 700;">${UI.escapeHtml(tr.productName || tr.itemName || 'صنف غير محدد')}</td>
              <td>${UI.escapeHtml(tr.fromWarehouseName || '-')}</td>
              <td>${UI.escapeHtml(tr.toWarehouseName || '-')}</td>
              <td style="text-align: center;">${UI.formatDate(tr.date)}</td>
              <td style="font-weight: 800; text-align: left;">${UI.formatNumber(tr.qty || 0)} قطعة</td>
            </tr>`
          )
          .join('');
        const totalQty = records.reduce((s, tr) => s + (Number(tr.qty) || 0), 0);
        summaryLabel = `إجمالي القطع المحولة (${UI.formatNumber(records.length)} تحويل)`;
        summaryVal = `${UI.formatNumber(totalQty)} قطعة`;
      }

      const html = `
        <div class="printable-sheet">
          <div class="statement-header">
            <div class="statement-title-group">
              <h2>${UI.escapeHtml(storeName)}</h2>
              <p>${UI.escapeHtml(title)}</p>
            </div>
            <div class="statement-badge">
              <div><strong>القسم:</strong> ${UI.escapeHtml(meta.label)}</div>
              <div><strong>تاريخ الأرشفة:</strong> ${UI.escapeHtml(batch.dateFormatted || UI.formatDate(batch.date))}</div>
              ${batch.timeFormatted ? `<div><strong>الوقت:</strong> ${UI.escapeHtml(batch.timeFormatted)}</div>` : ''}
              <div><strong>عدد السجلات:</strong> ${UI.formatNumber(records.length)} ${UI.escapeHtml(meta.unitLabel)}</div>
            </div>
          </div>
          <table class="statement-table">
            <thead>${theadHtml}</thead>
            <tbody>${rowsHtml}</tbody>
          </table>
          <div class="statement-total-bar">
            <div class="total-title">${summaryLabel}</div>
            <div class="total-num">${summaryVal}</div>
          </div>
        </div>
      `;

      const fileTag = batch.isLegacyFallback ? 'سابق' : `${cat}_دفعة_${batch.batchNumber}`;
      UI.printHtmlDocument(title, html, `أرشيف_${fileTag}`);
    } catch (err) {
      console.error('Error printing archive batch summary:', err);
      UI.showToast('حدث خطأ أثناء إعداد كشف الدفعة للطباعة', 'error');
    }
  },
};
