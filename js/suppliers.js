/**
 * ==========================================================================
 * Suppliers, Purchase Invoices & Dedicated Supplier Details Controller
 * الموردين، فواتير الشراء، وصفحة التفاصيل المستقلة لكل مورد (الشراء والبيع والمدفوعات)
 * ==========================================================================
 */

const Suppliers = {
  currentSupplierId: null,
  activeDetailTab: 'ledger', // 'ledger' | 'itemSales'
  ledgerFilterType: 'all', // 'all' | 'invoice' | 'sale_to_supplier' | 'payment'
  ledgerSearchQuery: '',
  itemSalesSearchQuery: '',
  purchaseDraftItems: [],
  supplierSaleDraftItems: [],
  inventoryCache: [],
  searchQuery: '',
  globalRegFilterType: 'all', // 'all' | 'invoice' | 'sale_to_supplier' | 'payment'
  globalRegSupplierId: 'all',
  globalRegSearchQuery: '',
  _detailReportCache: null,
  statementMode: 'detailed', // 'detailed' | 'summary'

  async init() {
    this.bindEvents();
  },

  bindEvents() {
    const supForm = document.getElementById('saveSupplierForm');
    if (supForm) {
      supForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSaveSupplier();
      });
    }

    const purForm = document.getElementById('purchaseInvoiceForm');
    if (purForm) {
      purForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSavePurchaseInvoice();
      });
    }

    const supSaleForm = document.getElementById('supplierSaleForm');
    if (supSaleForm) {
      supSaleForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSaveSupplierSale();
      });
    }

    const supPayForm = document.getElementById('supplierPaymentForm');
    if (supPayForm) {
      supPayForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSaveSupplierPayment();
      });
    }

    const paidInput = document.getElementById('purPaidAmount');
    if (paidInput) {
      paidInput.addEventListener('input', () => this.updatePurchaseTotalsUI());
    }

    const supSalePaidInput = document.getElementById('supSalePaidAmount');
    if (supSalePaidInput) {
      supSalePaidInput.addEventListener('input', () => this.updateSupplierSaleTotalsUI());
    }

    const searchInput = document.getElementById('suppliersSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.searchQuery = (e.target.value || '').trim();
        this.renderSuppliersList();
      });
    }
  },

  async render() {
    if (!Auth.isManager()) return;
    await this.renderSummaryStats();
    await this.renderSuppliersAlerts();
    await this.renderSuppliersList();
    await this.renderGlobalInvoicesRegister();
  },

  async refreshActiveViews() {
    if (App.currentView === 'supplier-details' && this.currentSupplierId) {
      await this.renderSupplierDetails();
    }
    await this.renderSummaryStats();
    await this.renderSuppliersAlerts();
    await this.renderSuppliersList();
    await this.renderGlobalInvoicesRegister();
    if (typeof Dashboard !== 'undefined') await Dashboard.render();
    if (typeof Warehouses !== 'undefined' && Auth.isManager()) await Warehouses.render();
    if (typeof Treasuries !== 'undefined' && Auth.isManager()) await Treasuries.render();
    if (typeof Budget !== 'undefined' && Auth.isManager()) await Budget.render();
    if (typeof Archive !== 'undefined') await Archive.render();
  },

  async renderSummaryStats() {
    const suppliers = await getSuppliersWithBalanceSummary();

    let totalRemaining = 0;
    suppliers.forEach((s) => {
      totalRemaining += Math.max(0, s.remainingBalance);
    });

    const elRem = document.getElementById('supStatTotalRemaining');
    const elCount = document.getElementById('supStatSuppliersCount');

    if (elRem) elRem.textContent = UI.formatCurrency(totalRemaining);
    if (elCount) elCount.textContent = `${suppliers.length} مورد`;
  },

  async renderSuppliersAlerts() {
    const container = document.getElementById('supplierAlertsSection');
    if (!container) return;

    const [suppliers, alertLimit] = await Promise.all([
      getSuppliersWithBalanceSummary(),
      getSupplierAlertLimit(),
    ]);

    const overLimit = suppliers
      .filter((s) => (Number(s.remainingBalance) || 0) > alertLimit)
      .sort((a, b) => (Number(b.remainingBalance) || 0) - (Number(a.remainingBalance) || 0));

    if (overLimit.length === 0) {
      container.innerHTML = `
        <div class="card alert-banner-ok" style="margin-bottom: 0;">
          <div class="card-body" style="padding: 12px 18px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
            <div class="alert-banner-ok-text">
              ✓ جميع الموردين ضمن حد التنبيه المحدد (<span class="tabular-num">${UI.formatCurrency(alertLimit)}</span>)
            </div>
            <button type="button" class="btn btn-secondary btn-sm" onclick="App.navigateTo('backup')">⚙️ تعديل حد التنبيه</button>
          </div>
        </div>
      `;
      return;
    }

    const rowsHtml = overLimit
      .map((s, idx) => {
        const rem = Number(s.remainingBalance) || 0;
        const excess = rem - alertLimit;
        return `
          <tr>
            <td class="tabular-num text-danger-strong">#${idx + 1}</td>
            <td>
              <a href="#supplier/${s.id}" onclick="event.preventDefault(); App.navigateToSupplier(${s.id});" style="font-weight: 800; color: var(--text-primary); text-decoration: underline;">
                ${UI.escapeHtml(s.name)}
              </a>
              <div style="font-size: 0.78rem; color: var(--text-muted);">
                ${UI.escapeHtml(s.company || 'مورد قطع غيار')}${s.phone ? ` · 📞 ${UI.escapeHtml(s.phone)}` : ''}
              </div>
            </td>
            <td class="table-amount tabular-num" style="color: var(--danger); font-size: 1.05rem;">${UI.formatCurrency(rem)}</td>
            <td class="table-amount tabular-num text-danger-strong" style="font-size: 0.9rem;">+ ${UI.formatCurrency(excess)}</td>
            <td>
              <div class="table-actions">
                <button class="btn btn-success btn-sm" onclick="Suppliers.openSupplierPaymentModal(${s.id})">💵 سداد الآن</button>
                <button class="btn btn-secondary btn-sm" onclick="App.navigateToSupplier(${s.id})">📂 التفاصيل</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="card alert-card-danger" style="margin-bottom: 0;">
        <div class="card-header alert-card-danger-header">
          <div>
            <div class="card-title alert-card-danger-title">
              <span>🔔</span>
              <span>تنبيهات أولويات السداد (${overLimit.length} مورد تجاوزوا حد ${UI.formatCurrency(alertLimit)})</span>
            </div>
            <div class="alert-card-danger-sub">
              مرتبة من الأعلى مديونية إلى الأقل لتسهيل ترتيب أولويات السداد
            </div>
          </div>
          <button type="button" class="btn btn-secondary btn-sm" onclick="App.navigateTo('backup')">⚙️ تعديل حد التنبيه</button>
        </div>
        <div class="card-body" style="padding: 0;">
          <div class="table-responsive">
            <table class="data-table">
              <thead>
                <tr>
                  <th style="width: 65px;">الأولوية</th>
                  <th>المورد</th>
                  <th>الصافي المستحق</th>
                  <th>الزيادة عن الحد</th>
                  <th style="width: 190px;">الإجراء السريع</th>
                </tr>
              </thead>
              <tbody>${rowsHtml}</tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  },

  async renderSuppliersList() {
    const grid = document.getElementById('suppliersGrid');
    if (!grid) return;

    let [suppliers, alertLimit] = await Promise.all([
      getSuppliersWithBalanceSummary(),
      getSupplierAlertLimit(),
    ]);

    if (this.searchQuery) {
      const q = UI.normalizeText(this.searchQuery);
      suppliers = suppliers.filter(
        (s) =>
          UI.normalizeText(s.name).includes(q) ||
          UI.normalizeText(s.company).includes(q) ||
          UI.normalizeText(s.phone).includes(q)
      );
    }

    if (suppliers.length === 0) {
      grid.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1;">
          <div class="empty-state-icon">🏢</div>
          <div class="empty-state-title">لا يوجد موردون مسجلون</div>
          <div class="empty-state-text">أضف الموردين لتتمكن من فتح صفحة مستقلة لكل مورد ومتابعة الشراء والبيع والمدفوعات بوضوح.</div>
          <button class="btn btn-primary" onclick="Suppliers.openSupplierModal()">➕ إضافة مورد جديد</button>
        </div>
      `;
      return;
    }

    grid.innerHTML = suppliers
      .map((s) => {
        const rem = s.remainingBalance || 0;
        const isOverLimit = rem > alertLimit;
        const remLabel = rem > 0 ? 'الصافي المتبقي للمورد:' : rem < 0 ? 'رصيد لنا عند المورد:' : 'الحساب خالص:';
        const remColor = rem > 0 ? 'var(--danger)' : 'var(--success)';

        return `
          <div class="customer-card ${isOverLimit ? 'customer-card-overlimit' : ''}">
            <div>
              <div class="customer-card-header">
                <div>
                  <h3 class="customer-card-name" style="cursor: pointer;" onclick="App.navigateToSupplier(${s.id})">${UI.escapeHtml(s.name)}</h3>
                  <div class="customer-card-vehicle">${UI.escapeHtml(s.company || 'مورد قطع غيار')}</div>
                  ${s.phone ? `<div class="customer-card-phone">📞 ${UI.escapeHtml(s.phone)}</div>` : ''}
                </div>
              </div>

              <div class="customer-card-debt-box ${isOverLimit ? 'debt-box-danger' : ''}" style="margin-top: 14px;">
                <span class="customer-debt-label">${remLabel}</span>
                <span class="customer-debt-amount" style="color: ${remColor};">
                  ${UI.formatCurrency(Math.abs(rem))}
                </span>
              </div>
              ${isOverLimit ? `<div class="text-danger-strong" style="margin-top: 6px; font-size: 0.78rem;">⚠️ تجاوز حد التنبيه (${UI.formatCurrency(alertLimit)})</div>` : ''}
            </div>

            <div style="display: flex; flex-direction: column; gap: 8px; border-top: 1px solid var(--border-light); padding-top: 12px;">
              <button class="btn btn-primary" style="width: 100%;" onclick="App.navigateToSupplier(${s.id})">📂 فتح صفحة المورد (الشراء والبيع)</button>
              <div style="display: flex; gap: 6px;">
                <button class="btn btn-secondary btn-sm" style="flex: 1;" onclick="Suppliers.openPurchaseInvoiceModal(${s.id})">🧾 شراء</button>
                <button class="btn btn-success btn-sm" style="flex: 1;" onclick="Suppliers.openSupplierPaymentModal(${s.id})">💵 سداد</button>
                <button class="btn btn-secondary btn-icon" onclick="Suppliers.openSupplierModal(${s.id})" title="تعديل">✏️</button>
                <button class="btn btn-danger btn-icon" onclick="Suppliers.deleteSupplierPrompt(${s.id})" title="حذف">🗑️</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');
  },

  // ==========================================================================
  // صفحة تفاصيل المورد المستقلة (Dedicated Supplier Details Page)
  // ==========================================================================

  async openSupplierDetails(supplierId) {
    if (!Auth.isManager()) {
      await App.switchView('supplier-details');
      return;
    }

    this.currentSupplierId = Number(supplierId);
    this.activeDetailTab = 'ledger';
    this.ledgerFilterType = 'all';
    this.ledgerSearchQuery = '';
    this.itemSalesSearchQuery = '';
    App.currentSupplierId = this.currentSupplierId;

    const ledgerSearch = document.getElementById('supLedgerSearchInput');
    if (ledgerSearch) ledgerSearch.value = '';
    const itemSalesSearch = document.getElementById('supItemSalesSearchInput');
    if (itemSalesSearch) itemSalesSearch.value = '';
    const directPayAmt = document.getElementById('directSupPayAmount');
    if (directPayAmt) directPayAmt.value = '';
    const directPayDate = document.getElementById('directSupPayDate');
    if (directPayDate) directPayDate.value = UI.getTodayDate();

    this.updateDetailTabButtonsUI();
    this.updateLedgerFilterChipsUI();

    await this.renderSupplierDetails();
    await App.switchView('supplier-details');
  },

  async renderSupplierDetails() {
    if (!Auth.isManager() || !this.currentSupplierId) return;

    const report = await getSupplierDetailedReport(this.currentSupplierId);
    if (!report) {
      UI.showToast('لم يتم العثور على بيانات المورد', 'error');
      App.navigateTo('suppliers');
      return;
    }

    this._detailReportCache = report;
    const { supplier, summary } = report;

    const nameEl = document.getElementById('supplierDetailName');
    const compEl = document.getElementById('supplierDetailCompany');
    const phoneEl = document.getElementById('supplierDetailPhone');
    const notesEl = document.getElementById('supplierDetailNotes');
    const bannerNetEl = document.getElementById('supplierDetailNetBanner');
    const bannerLabelEl = document.getElementById('supplierDetailNetBannerLabel');

    if (nameEl) nameEl.textContent = supplier.name;
    if (compEl) compEl.textContent = `🏢 ${supplier.company || 'مورد قطع غيار'}`;
    if (phoneEl) {
      phoneEl.innerHTML = supplier.phone
        ? `<a href="tel:${UI.escapeHtml(supplier.phone)}" style="color: inherit; text-decoration: none;">📞 ${UI.escapeHtml(supplier.phone)}</a>`
        : '📞 لا يوجد هاتف';
    }
    if (notesEl) {
      notesEl.textContent = supplier.notes ? `📝 ${supplier.notes}` : '';
      notesEl.style.display = supplier.notes ? 'inline-flex' : 'none';
    }

    const net = summary.netRemaining;
    if (bannerLabelEl) {
      bannerLabelEl.textContent = net > 0 ? 'صافي المستحق للمورد' : net < 0 ? 'رصيد لنا عند المورد' : 'حساب المورد خالص';
    }
    if (bannerNetEl) {
      bannerNetEl.textContent = UI.formatCurrency(Math.abs(net));
      bannerNetEl.style.color = net > 0 ? '#f87171' : '#34d399';
    }

    const netRemEl = document.getElementById('supDetailNetRemaining');
    const netHintEl = document.getElementById('supDetailNetHint');

    if (netRemEl) {
      netRemEl.textContent = UI.formatCurrency(Math.abs(net));
      netRemEl.style.color = net > 0 ? 'var(--danger)' : 'var(--success)';
    }
    if (netHintEl) {
      netHintEl.textContent = net > 0
        ? 'المبلغ المتبقي الواجب سداده لهذا المورد'
        : net < 0
          ? 'رصيد دائن لصالحنا عند هذا المورد'
          : 'الحساب مسدد بالكامل (0 ج.م)';
    }

    const directDateEl = document.getElementById('directSupPayDate');
    if (directDateEl && !directDateEl.value) {
      directDateEl.value = UI.getTodayDate();
    }

    UI.setBreadcrumbs([
      { label: 'الرئيسية', onclick: "App.navigateTo('dashboard')" },
      { label: 'الموردين وفواتير الشراء', onclick: "App.navigateTo('suppliers')" },
      { label: supplier.name },
    ]);

    this.renderSupplierLedger();
    this.renderSupplierItemSales();
  },

  setDetailTab(tab) {
    this.activeDetailTab = tab === 'itemSales' ? 'itemSales' : 'ledger';
    this.updateDetailTabButtonsUI();
  },

  updateDetailTabButtonsUI() {
    document.querySelectorAll('#supDetailTabSwitcher .filter-chip').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === this.activeDetailTab);
    });
    const ledgerPanel = document.getElementById('supTabLedgerPanel');
    const salesPanel = document.getElementById('supTabItemSalesPanel');
    if (ledgerPanel) ledgerPanel.style.display = this.activeDetailTab === 'ledger' ? '' : 'none';
    if (salesPanel) salesPanel.style.display = this.activeDetailTab === 'itemSales' ? '' : 'none';
  },

  setLedgerFilter(filterType) {
    this.ledgerFilterType = filterType || 'all';
    this.updateLedgerFilterChipsUI();
    this.renderSupplierLedger();
  },

  updateLedgerFilterChipsUI() {
    document.querySelectorAll('#supLedgerFilterChips .filter-chip').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.filter === this.ledgerFilterType);
    });
  },

  handleLedgerSearch(val) {
    this.ledgerSearchQuery = (val || '').trim();
    this.renderSupplierLedger();
  },

  handleItemSalesSearch(val) {
    this.itemSalesSearchQuery = (val || '').trim();
    this.renderSupplierItemSales();
  },

  renderSupplierLedger() {
    const tbody = document.getElementById('supDetailLedgerBody');
    if (!tbody || !this._detailReportCache) return;

    const allLedgerRows = this._detailReportCache.ledger || [];
    const activeBaseRows = allLedgerRows.filter((r) => !r.isArchived);
    const archivedCount = allLedgerRows.length - activeBaseRows.length;

    const archNoticeEl = document.getElementById('supLedgerArchivedNotice');
    if (archNoticeEl) {
      if (archivedCount > 0) {
        archNoticeEl.style.display = 'block';
        archNoticeEl.textContent = `ℹ️ توجد ${UI.formatNumber(archivedCount)} معاملة مرحلة للأرشيف (محسوبة بالكامل ضمن الرصيد أعلاه)`;
      } else {
        archNoticeEl.style.display = 'none';
      }
    }

    const archBtn = document.getElementById('archiveSupLedgerBtn');
    if (archBtn) archBtn.disabled = activeBaseRows.length === 0;

    let rows = [...activeBaseRows];

    if (this.ledgerFilterType !== 'all') {
      rows = rows.filter((r) => {
        const type = r.type || 'invoice';
        return type === this.ledgerFilterType;
      });
    }

    if (this.ledgerSearchQuery) {
      const q = UI.normalizeText(this.ledgerSearchQuery);
      rows = rows.filter((r) => {
        const itemsText = (r.items || []).map((it) => it.name).join(' ');
        return (
          UI.normalizeText(r.invoiceNumber).includes(q) ||
          UI.normalizeText(r.notes).includes(q) ||
          UI.normalizeText(r.warehouseName).includes(q) ||
          UI.normalizeText(itemsText).includes(q) ||
          UI.normalizeText(r.date).includes(q)
        );
      });
    }

    if (rows.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; padding: 32px; color: var(--text-muted);">
            ${activeBaseRows.length === 0 && archivedCount > 0
              ? 'جميع معاملات هذا المورد مرحّلة حالياً إلى الأرشيف. الجدول جاهز لاستقبال معاملات جديدة.'
              : 'لا توجد معاملات شراء أو بيع أو مدفوعات مطابقة لهذا المورد.'}
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = rows
      .map((r, idx) => {
        const type = r.type || 'invoice';

        if (type === 'payment') {
          return `
            <tr class="row-tint-payment">
              <td class="tabular-num" style="font-weight: 700; color: var(--text-muted);">${idx + 1}</td>
              <td>
                <div class="row-tint-payment-title">💵 سداد دفعة نقدية</div>
                <div class="tabular-num" style="font-size: 0.78rem; color: var(--text-muted);">${UI.escapeHtml(r.invoiceNumber)}</div>
              </td>
              <td class="row-tint-payment-sub">${UI.escapeHtml(r.notes || 'سداد دفعة للمورد')}</td>
              <td class="tabular-num">${UI.formatDate(r.date)}</td>
              <td class="table-amount">-</td>
              <td class="table-amount" style="color: var(--success);">- ${UI.formatCurrency(r.paidAmount)}</td>
              <td>
                <div class="table-actions">
                  <button class="btn btn-danger btn-sm" onclick="Suppliers.deletePurchasePrompt(${r.id})" title="حذف">🗑️</button>
                </div>
              </td>
            </tr>
          `;
        }

        const itemsListHtml = (r.items || [])
          .map(
            (it) =>
              `<div style="font-size: 0.84rem; color: var(--text-primary);">• <strong>${UI.escapeHtml(it.name)}</strong> — كمية: <span class="tabular-num">${UI.formatNumber(it.qty)}</span> × <span class="tabular-num">${UI.formatCurrency(type === 'sale_to_supplier' ? it.unitPrice : it.unitCost)}</span></div>`
          )
          .join('');

        if (type === 'sale_to_supplier') {
          const deduction = (Number(r.totalAmount) || 0) - (Number(r.paidAmount) || 0);
          return `
            <tr class="row-tint-info">
              <td class="tabular-num" style="font-weight: 700; color: var(--text-muted);">${idx + 1}</td>
              <td>
                <div class="row-tint-info-title">📤 بيع / مرتجع للمورد</div>
                <div class="tabular-num" style="font-size: 0.78rem; color: var(--text-muted);">${UI.escapeHtml(r.invoiceNumber)}</div>
              </td>
              <td>
                <div class="row-tint-info-sub" style="margin-bottom: 4px;">من مخزن: ${UI.escapeHtml(r.warehouseName || '-')}</div>
                ${itemsListHtml || '<span style="color: var(--text-muted);">-</span>'}
                ${r.notes ? `<div style="font-size: 0.78rem; color: var(--text-muted); margin-top: 4px;">📝 ${UI.escapeHtml(r.notes)}</div>` : ''}
              </td>
              <td class="tabular-num">${UI.formatDate(r.date)}</td>
              <td class="table-amount" style="color: var(--primary);">${UI.formatCurrency(r.totalAmount)}</td>
              <td class="table-amount" style="color: var(--primary);">
                <div>خصم من الرصيد: ${UI.formatCurrency(deduction)}</div>
                ${Number(r.paidAmount) > 0 ? `<div style="font-size: 0.78rem; color: var(--success);">استلمنا نقداً: ${UI.formatCurrency(r.paidAmount)}</div>` : ''}
              </td>
              <td>
                <div class="table-actions">
                  <button class="btn btn-secondary btn-sm" onclick="Suppliers.printSupplierSaleInvoice(${r.id})" title="طباعة / PDF">🖨️</button>
                  <button class="btn btn-danger btn-sm" onclick="Suppliers.deletePurchasePrompt(${r.id})" title="حذف">🗑️</button>
                </div>
              </td>
            </tr>
          `;
        }

        const rem = Math.max(0, (Number(r.totalAmount) || 0) - (Number(r.paidAmount) || 0));
        return `
          <tr>
            <td class="tabular-num" style="font-weight: 700; color: var(--text-muted);">${idx + 1}</td>
            <td>
              <div style="font-weight: 800; color: var(--text-primary);">🧾 فاتورة شراء</div>
              <div class="tabular-num" style="font-size: 0.78rem; color: var(--text-muted);">${UI.escapeHtml(r.invoiceNumber)}</div>
            </td>
            <td>
              <div style="font-size: 0.8rem; color: var(--primary); font-weight: 700; margin-bottom: 4px;">إلى مخزن: ${UI.escapeHtml(r.warehouseName || '-')}</div>
              ${itemsListHtml || '<span style="color: var(--text-muted);">-</span>'}
              ${r.notes ? `<div style="font-size: 0.78rem; color: var(--text-muted); margin-top: 4px;">📝 ${UI.escapeHtml(r.notes)}</div>` : ''}
            </td>
            <td class="tabular-num">${UI.formatDate(r.date)}</td>
            <td class="table-amount" style="color: var(--danger);">${UI.formatCurrency(r.totalAmount)}</td>
            <td class="table-amount">
              <div style="color: var(--success);">مدفوع: ${UI.formatCurrency(r.paidAmount)}</div>
              <div style="font-size: 0.8rem; color: ${rem > 0 ? 'var(--danger)' : 'var(--success)'};">متبقي: ${UI.formatCurrency(rem)}</div>
            </td>
            <td>
              <div class="table-actions">
                <button class="btn btn-secondary btn-sm" onclick="Suppliers.printPurchaseInvoice(${r.id})" title="طباعة / PDF">🖨️</button>
                <button class="btn btn-danger btn-sm" onclick="Suppliers.deletePurchasePrompt(${r.id})" title="حذف">🗑️</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  },

  renderSupplierItemSales() {
    const tbody = document.getElementById('supDetailItemSalesBody');
    const summaryEl = document.getElementById('supItemSalesSummaryBar');
    if (!tbody || !this._detailReportCache) return;

    let sales = [...(this._detailReportCache.suppliedItemSales || [])];

    if (this.itemSalesSearchQuery) {
      const q = UI.normalizeText(this.itemSalesSearchQuery);
      sales = sales.filter(
        (s) =>
          UI.normalizeText(s.itemName).includes(q) ||
          UI.normalizeText(s.customerName).includes(q) ||
          UI.normalizeText(s.source).includes(q) ||
          UI.normalizeText(s.date).includes(q)
      );
    }

    let totalRev = 0;
    let totalCost = 0;
    let totalProfit = 0;
    sales.forEach((s) => {
      totalRev += s.saleTotal;
      totalCost += s.costTotal;
      totalProfit += s.profit;
    });

    if (summaryEl) {
      summaryEl.innerHTML = `
        <span>عدد حركات البيع: <strong class="tabular-num">${sales.length}</strong></span>
        <span>إجمالي المبيعات: <strong class="tabular-num" style="color: var(--primary);">${UI.formatCurrency(totalRev)}</strong></span>
        <span>إجمالي التكلفة: <strong class="tabular-num">${UI.formatCurrency(totalCost)}</strong></span>
        <span>صافي الربح: <strong class="tabular-num" style="color: ${totalProfit >= 0 ? 'var(--success)' : 'var(--danger)'};">${UI.formatCurrency(totalProfit)}</strong></span>
      `;
    }

    if (sales.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; padding: 32px; color: var(--text-muted);">
            لا توجد مبيعات مسجلة للعملاء من أصناف هذا المورد بعد.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = sales
      .map(
        (s, idx) => `
        <tr>
          <td class="tabular-num" style="font-weight: 700; color: var(--text-muted);">${idx + 1}</td>
          <td>
            <span style="font-weight: 800; color: ${s.source === 'كاش' ? 'var(--success)' : 'var(--primary)'};">
              ${s.source === 'كاش' ? '💵 بيع كاش' : '📋 بيع شكك'}
            </span>
          </td>
          <td style="font-weight: 700;">${UI.escapeHtml(s.customerName)}</td>
          <td style="font-weight: 700;">${UI.escapeHtml(s.itemName)}</td>
          <td class="tabular-num" style="font-weight: 700;">${UI.formatNumber(s.qty)}</td>
          <td class="tabular-num">${UI.formatDate(s.date)}</td>
          <td class="table-amount">
            <div style="color: var(--primary);">${UI.formatCurrency(s.saleTotal)}</div>
            <div style="font-size: 0.78rem; color: var(--success);">الربح: ${UI.formatCurrency(s.profit)}</div>
          </td>
        </tr>
      `
      )
      .join('');
  },

  setDirectSupplierPaymentAmount(amount) {
    const input = document.getElementById('directSupPayAmount');
    if (input) {
      input.value = amount;
      input.focus();
    }
  },

  async handleDirectSupplierPayment() {
    if (this._isSaving || !this.currentSupplierId || !this._detailReportCache) return;

    const amountEl = document.getElementById('directSupPayAmount');
    const treasuryEl = document.getElementById('directSupPayTreasuryId');
    const notesEl = document.getElementById('directSupPayNotes');
    const dateEl = document.getElementById('directSupPayDate');

    const amount = UI.parseNumber(amountEl ? amountEl.value : 0);
    const treasuryId = normalizeTreasuryId(treasuryEl ? treasuryEl.value : 'cash');
    const tMeta = getTreasuryAccountMeta(treasuryId);
    const notes = (notesEl ? notesEl.value : '').trim() || `سداد دفعة للمورد (${tMeta.shortName})`;
    const date = (dateEl && dateEl.value) ? dateEl.value : UI.getTodayDate();

    if (amount <= 0) {
      UI.showToast('يرجى إدخال مبلغ سداد صحيح', 'error');
      if (amountEl) amountEl.focus();
      return;
    }

    this._isSaving = true;
    try {
      await addSupplierPayment({
        supplierId: this.currentSupplierId,
        supplierName: this._detailReportCache.supplier.name,
        amount,
        date,
        notes,
        treasuryId,
      });

      if (amountEl) amountEl.value = '';
      UI.showToast(`تم تسجيل سداد ${UI.formatCurrency(amount)} للمورد من ${tMeta.shortName} بنجاح`, 'success');
      await this.refreshActiveViews();
    } catch (err) {
      console.error('Error recording supplier payment:', err);
      UI.showToast((err && err.message) || 'تعذر تسجيل الدفعة للمورد', 'error');
    } finally {
      this._isSaving = false;
    }
  },

  // ==========================================================================
  // إدارة الموردين (إضافة / تعديل / حذف)
  // ==========================================================================

  async openSupplierModal(supplierId = null) {
    const form = document.getElementById('saveSupplierForm');
    if (form) form.reset();
    document.getElementById('editSupplierId').value = supplierId || '';

    const titleEl = document.getElementById('supplierModalTitle');
    if (supplierId) {
      const sup = await getByIdFromStore('suppliers', supplierId);
      if (sup) {
        document.getElementById('supName').value = sup.name || '';
        document.getElementById('supCompany').value = sup.company || '';
        document.getElementById('supPhone').value = sup.phone || '';
        document.getElementById('supNotes').value = sup.notes || '';
      }
      if (titleEl) titleEl.textContent = 'تعديل بيانات المورد';
    } else {
      if (titleEl) titleEl.textContent = 'إضافة مورد جديد';
    }

    UI.openModal('supplierModal');
  },

  async handleSaveSupplier() {
    if (this._isSaving) return;
    const id = document.getElementById('editSupplierId').value;
    const name = (document.getElementById('supName').value || '').trim();
    const company = (document.getElementById('supCompany').value || '').trim();
    const phone = (document.getElementById('supPhone').value || '').trim();
    const notes = (document.getElementById('supNotes').value || '').trim();

    if (!name) {
      UI.showToast('يرجى إدخال اسم المورد', 'error');
      return;
    }

    this._isSaving = true;
    try {
      if (id) {
        await updateSupplier({ id, name, company, phone, notes });
        UI.showToast('تم تحديث بيانات المورد بنجاح', 'success');
      } else {
        await addSupplier({ name, company, phone, notes });
        UI.showToast(`تمت إضافة المورد "${name}" بنجاح`, 'success');
      }

      UI.closeModal('supplierModal');
      await this.refreshActiveViews();
    } catch (err) {
      console.error('Error saving supplier:', err);
      UI.showToast((err && err.message) || 'تعذر حفظ بيانات المورد', 'error');
    } finally {
      this._isSaving = false;
    }
  },

  async deleteSupplierPrompt(id, name = '') {
    let resolvedName = name;
    if (!resolvedName && id) {
      const sup = await getSupplier(id);
      if (sup) resolvedName = sup.name;
    }
    resolvedName = resolvedName || 'المورد';

    const confirmed = await UI.confirmAction({
      title: `حذف المورد: ${resolvedName}`,
      message: `هل أنت متأكد من حذف المورد "${resolvedName}"؟`,
      confirmText: 'حذف المورد',
      isDanger: true,
    });
    if (!confirmed) return;

    await deleteSupplier(id);
    UI.showToast('تم حذف المورد', 'success');
    if (App.currentView === 'supplier-details' && Number(this.currentSupplierId) === Number(id)) {
      this.currentSupplierId = null;
      App.navigateTo('suppliers');
    } else {
      await this.refreshActiveViews();
    }
  },

  // ==========================================================================
  // فواتير الشراء من المورد (تزيد المخزن)
  // ==========================================================================

  async openPurchaseInvoiceModal(preselectedSupplierId = null) {
    const [suppliers, warehouses, inventory, categories] = await Promise.all([
      getAllSuppliers(),
      getAllWarehouses(),
      getAllInventory(),
      getProductCategories(),
    ]);

    if (suppliers.length === 0) {
      UI.showToast('يرجى إضافة مورد واحد على الأقل أولاً', 'warning');
      this.openSupplierModal();
      return;
    }

    this.inventoryCache = inventory;
    this.purchaseCategoriesCache = categories;

    const supSelect = document.getElementById('purSupplierId');
    supSelect.innerHTML = suppliers.map((s) => `<option value="${s.id}">${UI.escapeHtml(s.name)}</option>`).join('');
    const targetSupId = preselectedSupplierId || (App.currentView === 'supplier-details' ? this.currentSupplierId : null);
    if (targetSupId) supSelect.value = String(targetSupId);

    const whSelect = document.getElementById('purWarehouseId');
    whSelect.innerHTML = warehouses.map((w) => `<option value="${w.id}">${UI.escapeHtml(w.name)}</option>`).join('');

    document.getElementById('purDate').value = UI.getTodayDate();
    document.getElementById('purInvoiceNumber').value = `PUR-${Date.now().toString().slice(-5)}`;
    document.getElementById('purPaidAmount').value = 0;
    const purTrEl = document.getElementById('purTreasuryId');
    if (purTrEl) purTrEl.value = 'cash';
    document.getElementById('purNotes').value = '';

    this.purchaseDraftItems = [
      { inventoryId: '', name: '', category: categories[0] || 'الحدادة', qty: 1, unitCost: 0, unitSell: 0 },
    ];
    this.renderPurchaseDraftRows();
    UI.openModal('purchaseInvoiceModal');
  },

  addPurchaseItemRow() {
    const defaultCat = (this.purchaseCategoriesCache && this.purchaseCategoriesCache[0]) || 'الحدادة';
    this.purchaseDraftItems.push({ inventoryId: '', name: '', category: defaultCat, qty: 1, unitCost: 0, unitSell: 0 });
    this.renderPurchaseDraftRows();
  },

  removePurchaseItemRow(index) {
    if (this.purchaseDraftItems.length <= 1) return;
    this.purchaseDraftItems.splice(index, 1);
    this.renderPurchaseDraftRows();
  },

  onPurchaseInvSelectChange(index, invId) {
    const row = this.purchaseDraftItems[index];
    if (!row) return;
    row.inventoryId = invId;
    if (invId) {
      const inv = this.inventoryCache.find((x) => String(x.id) === String(invId));
      if (inv) {
        row.name = inv.name;
        row.category = inv.category || row.category;
        row.unitCost = Number(inv.costPrice) || 0;
        row.unitSell = Number(inv.sellPrice) || 0;
      }
    }
    this.renderPurchaseDraftRows();
  },

  updatePurchaseDraftField(index, field, val) {
    const row = this.purchaseDraftItems[index];
    if (!row) return;
    if (field === 'name' || field === 'category') {
      row[field] = val;
    } else {
      row[field] = UI.parseNumber(val);
    }
    this.updatePurchaseTotalsUI();
  },

  renderPurchaseDraftRows() {
    const container = document.getElementById('purchaseItemsContainer');
    if (!container) return;

    const invOptions =
      `<option value="">-- صنف جديد (اكتب اسمه) --</option>` +
      this.inventoryCache.map((it) => `<option value="${it.id}">${UI.escapeHtml(it.name)}</option>`).join('');

    const cats = this.purchaseCategoriesCache || ['الحدادة'];
    const defaultCat = cats[0] || 'الحدادة';

    container.innerHTML = this.purchaseDraftItems
      .map((row, idx) => {
        const selectedCat = row.category || defaultCat;
        const catOptions = cats
          .map((c) => `<option value="${UI.escapeHtml(c)}" ${c === selectedCat ? 'selected' : ''}>🏷️ ${UI.escapeHtml(c)}</option>`)
          .join('');
        return `
        <div class="purchase-item-row">
          <div>
            <select class="form-control pur-inv-select" style="margin-bottom: 6px; font-size: 0.85rem;" onchange="Suppliers.onPurchaseInvSelectChange(${idx}, this.value)">
              ${invOptions}
            </select>
            <input type="text" class="form-control" placeholder="اسم الصنف (بدون باركود)" value="${UI.escapeHtml(row.name)}" oninput="Suppliers.updatePurchaseDraftField(${idx}, 'name', this.value)" required>
            ${
              !row.inventoryId
                ? `<select class="form-control" style="margin-top: 6px; font-size: 0.8rem;" onchange="Suppliers.updatePurchaseDraftField(${idx}, 'category', this.value)">${catOptions}</select>`
                : ''
            }
          </div>
          <div>
            <label style="font-size: 0.75rem; color: var(--text-muted); font-weight: 700;">الكمية</label>
            <input type="number" min="1" step="any" class="form-control" value="${row.qty}" oninput="Suppliers.updatePurchaseDraftField(${idx}, 'qty', this.value)" required>
          </div>
          <div>
            <label style="font-size: 0.75rem; color: var(--text-muted); font-weight: 700;">سعر الشراء</label>
            <input type="number" min="0" step="any" class="form-control" value="${row.unitCost}" oninput="Suppliers.updatePurchaseDraftField(${idx}, 'unitCost', this.value)" required>
          </div>
          <div>
            <label style="font-size: 0.75rem; color: var(--text-muted); font-weight: 700;">سعر البيع</label>
            <input type="number" min="0" step="any" class="form-control" value="${row.unitSell}" oninput="Suppliers.updatePurchaseDraftField(${idx}, 'unitSell', this.value)">
          </div>
          <button type="button" class="btn-remove-row" onclick="Suppliers.removePurchaseItemRow(${idx})" title="حذف السطر">✕</button>
        </div>
      `;
      })
      .join('');

    const selects = container.querySelectorAll('select.pur-inv-select');
    this.purchaseDraftItems.forEach((row, idx) => {
      if (selects[idx] && row.inventoryId) {
        selects[idx].value = String(row.inventoryId);
      }
    });

    this.updatePurchaseTotalsUI();
  },

  updatePurchaseTotalsUI() {
    const total = this.purchaseDraftItems.reduce(
      (sum, it) => sum + ((Number(it.qty) || 0) * (Number(it.unitCost) || 0)),
      0
    );
    const paid = UI.parseNumber((document.getElementById('purPaidAmount') || {}).value);
    const remaining = Math.max(0, total - paid);

    const totEl = document.getElementById('purLiveTotal');
    const remEl = document.getElementById('purLiveRemaining');
    if (totEl) totEl.textContent = UI.formatCurrency(total);
    if (remEl) remEl.textContent = UI.formatCurrency(remaining);
  },

  async handleSavePurchaseInvoice() {
    if (this._isSaving) return;
    const supplierId = document.getElementById('purSupplierId').value;
    const warehouseId = document.getElementById('purWarehouseId').value;
    const date = document.getElementById('purDate').value || UI.getTodayDate();
    const invoiceNumber = document.getElementById('purInvoiceNumber').value;
    const paidAmount = UI.parseNumber(document.getElementById('purPaidAmount').value);
    const treasuryEl = document.getElementById('purTreasuryId');
    const treasuryId = normalizeTreasuryId(treasuryEl ? treasuryEl.value : 'cash');
    const notes = document.getElementById('purNotes').value;

    const validItems = this.purchaseDraftItems.filter((it) => (it.name || '').trim() && Number(it.qty) > 0);
    if (validItems.length === 0) {
      UI.showToast('يرجى إضافة صنف واحد على الأقل بكمية صحيحة', 'error');
      return;
    }

    this._isSaving = true;
    try {
      const sup = await getByIdFromStore('suppliers', supplierId);
      const wh = await getByIdFromStore('warehouses', warehouseId);

      await addPurchaseInvoice({
        supplierId,
        supplierName: sup ? sup.name : 'مورد',
        warehouseId,
        warehouseName: wh ? wh.name : 'المخزن',
        date,
        invoiceNumber,
        items: validItems,
        paidAmount,
        treasuryId,
        notes,
      });

      UI.closeModal('purchaseInvoiceModal');
      UI.showToast('تم حفظ فاتورة الشراء وزيادة كميات المخزن تلقائياً', 'success');
      await this.refreshActiveViews();
    } catch (err) {
      console.error('Error saving purchase invoice:', err);
      UI.showToast((err && err.message) || 'تعذر حفظ فاتورة الشراء', 'error');
    } finally {
      this._isSaving = false;
    }
  },

  // ==========================================================================
  // فاتورة بيع أو مرتجع بضاعة للمورد (تُخصم من المخزن ومن رصيد المورد)
  // ==========================================================================

  async openSupplierSaleModal(preselectedSupplierId = null) {
    const [suppliers, warehouses, inventory] = await Promise.all([
      getAllSuppliers(),
      getAllWarehouses(),
      getAllInventory(),
    ]);

    if (suppliers.length === 0) {
      UI.showToast('يرجى إضافة مورد أولاً', 'warning');
      return;
    }

    this.inventoryCache = inventory;

    const supSelect = document.getElementById('supSaleSupplierId');
    supSelect.innerHTML = suppliers.map((s) => `<option value="${s.id}">${UI.escapeHtml(s.name)}</option>`).join('');
    const targetSupId = preselectedSupplierId || this.currentSupplierId;
    if (targetSupId) supSelect.value = String(targetSupId);

    const whSelect = document.getElementById('supSaleWarehouseId');
    whSelect.innerHTML = warehouses.map((w) => `<option value="${w.id}">${UI.escapeHtml(w.name)}</option>`).join('');

    document.getElementById('supSaleDate').value = UI.getTodayDate();
    document.getElementById('supSaleInvoiceNumber').value = `SUP-SLS-${Date.now().toString().slice(-5)}`;
    document.getElementById('supSalePaidAmount').value = 0;
    const supSaleTrEl = document.getElementById('supSaleTreasuryId');
    if (supSaleTrEl) supSaleTrEl.value = 'cash';
    document.getElementById('supSaleNotes').value = 'مرتجع / بيع بضاعة للمورد';

    this.supplierSaleDraftItems = [
      { inventoryId: '', name: '', qty: 1, unitPrice: 0 },
    ];
    this.renderSupplierSaleDraftRows();
    UI.openModal('supplierSaleModal');
  },

  addSupplierSaleRow() {
    this.supplierSaleDraftItems.push({ inventoryId: '', name: '', qty: 1, unitPrice: 0 });
    this.renderSupplierSaleDraftRows();
  },

  removeSupplierSaleRow(index) {
    if (this.supplierSaleDraftItems.length <= 1) return;
    this.supplierSaleDraftItems.splice(index, 1);
    this.renderSupplierSaleDraftRows();
  },

  onSupplierSaleInvChange(index, invId) {
    const row = this.supplierSaleDraftItems[index];
    if (!row) return;
    row.inventoryId = invId;
    if (invId) {
      const inv = this.inventoryCache.find((x) => String(x.id) === String(invId));
      if (inv) {
        row.name = inv.name;
        row.unitPrice = Number(inv.costPrice || inv.sellPrice) || 0;
      }
    }
    this.renderSupplierSaleDraftRows();
  },

  updateSupplierSaleField(index, field, val) {
    const row = this.supplierSaleDraftItems[index];
    if (!row) return;
    if (field === 'name') {
      row.name = val;
    } else {
      row[field] = UI.parseNumber(val);
    }
    this.updateSupplierSaleTotalsUI();
  },

  renderSupplierSaleDraftRows() {
    const container = document.getElementById('supplierSaleItemsContainer');
    if (!container) return;

    const whId = (document.getElementById('supSaleWarehouseId') || {}).value;
    const invOptions =
      `<option value="">-- صنف يدوي حر --</option>` +
      this.inventoryCache
        .map((it) => {
          const avail = whId ? (Number((it.stockByWarehouse || {})[whId]) || 0) : 0;
          return `<option value="${it.id}">${UI.escapeHtml(it.name)} (متاح: ${avail})</option>`;
        })
        .join('');

    container.innerHTML = this.supplierSaleDraftItems
      .map(
        (row, idx) => `
        <div class="product-row-item">
          <div>
            <select class="form-control" style="margin-bottom: 6px; font-size: 0.85rem;" onchange="Suppliers.onSupplierSaleInvChange(${idx}, this.value)">
              ${invOptions}
            </select>
            <input type="text" class="form-control" placeholder="اسم الصنف المباع/المرتجع" value="${UI.escapeHtml(row.name)}" oninput="Suppliers.updateSupplierSaleField(${idx}, 'name', this.value)" required>
          </div>
          <div>
            <label style="font-size: 0.75rem; color: var(--text-muted); font-weight: 700;">الكمية</label>
            <input type="number" min="1" step="any" class="form-control" value="${row.qty}" oninput="Suppliers.updateSupplierSaleField(${idx}, 'qty', this.value)" required>
          </div>
          <div>
            <label style="font-size: 0.75rem; color: var(--text-muted); font-weight: 700;">سعر الوحدة</label>
            <input type="number" min="0" step="any" class="form-control" value="${row.unitPrice}" oninput="Suppliers.updateSupplierSaleField(${idx}, 'unitPrice', this.value)" required>
          </div>
          <button type="button" class="btn-remove-row" onclick="Suppliers.removeSupplierSaleRow(${idx})" title="حذف السطر">✕</button>
        </div>
      `
      )
      .join('');

    const selects = container.querySelectorAll('select');
    this.supplierSaleDraftItems.forEach((row, idx) => {
      if (selects[idx] && row.inventoryId) {
        selects[idx].value = String(row.inventoryId);
      }
    });

    this.updateSupplierSaleTotalsUI();
  },

  updateSupplierSaleTotalsUI() {
    const total = this.supplierSaleDraftItems.reduce(
      (sum, it) => sum + ((Number(it.qty) || 0) * (Number(it.unitPrice) || 0)),
      0
    );
    const paidCash = UI.parseNumber((document.getElementById('supSalePaidAmount') || {}).value);
    const creditDeduction = total - paidCash;

    const totEl = document.getElementById('supSaleLiveTotal');
    const dedEl = document.getElementById('supSaleLiveDeduction');
    if (totEl) totEl.textContent = UI.formatCurrency(total);
    if (dedEl) dedEl.textContent = UI.formatCurrency(creditDeduction);
  },

  async handleSaveSupplierSale() {
    if (this._isSaving) return;
    const supplierId = document.getElementById('supSaleSupplierId').value;
    const warehouseId = document.getElementById('supSaleWarehouseId').value;
    const date = document.getElementById('supSaleDate').value || UI.getTodayDate();
    const invoiceNumber = document.getElementById('supSaleInvoiceNumber').value;
    const paidAmount = UI.parseNumber(document.getElementById('supSalePaidAmount').value);
    const treasuryEl = document.getElementById('supSaleTreasuryId');
    const treasuryId = normalizeTreasuryId(treasuryEl ? treasuryEl.value : 'cash');
    const notes = document.getElementById('supSaleNotes').value;

    const validItems = this.supplierSaleDraftItems.filter((it) => (it.name || '').trim() && Number(it.qty) > 0);
    if (validItems.length === 0) {
      UI.showToast('يرجى إضافة صنف واحد على الأقل بكمية صحيحة', 'error');
      return;
    }

    // التحقق من كفاية المخزون قبل الخصم للمورد
    if (warehouseId) {
      const reqByInv = new Map();
      for (const it of validItems) {
        if (it.inventoryId) {
          const invId = Number(it.inventoryId);
          const prev = reqByInv.get(invId) || { name: it.name, qty: 0 };
          prev.qty += Number(it.qty) || 1;
          reqByInv.set(invId, prev);
        }
      }
      const shortages = [];
      for (const [invId, req] of reqByInv.entries()) {
        const inv = this.inventoryCache.find((x) => Number(x.id) === invId);
        if (inv) {
          const available = Number((inv.stockByWarehouse || {})[warehouseId]) || 0;
          if (req.qty > available) {
            shortages.push(`• ${req.name} (المطلوب: ${UI.formatNumber(req.qty)}، المتاح: ${UI.formatNumber(available)})`);
          }
        }
      }
      if (shortages.length > 0) {
        const proceed = await UI.confirmAction({
          title: 'تنبيه نقص رصيد المخزن',
          message: `الكمية المطلوبة أكبر من الرصيد المتاح في المخزن:\n${shortages.join('\n')}\nهل تريد إتمام فاتورة البيع/المرتجع على أي حال؟`,
          confirmText: 'نعم، إتمام العملية',
          cancelText: 'تعديل الكمية',
          isDanger: true,
        });
        if (!proceed) return;
      }
    }

    this._isSaving = true;
    try {
      const sup = await getByIdFromStore('suppliers', supplierId);
      const wh = await getByIdFromStore('warehouses', warehouseId);

      await addSupplierSaleOrReturn({
        supplierId,
        supplierName: sup ? sup.name : 'مورد',
        warehouseId,
        warehouseName: wh ? wh.name : 'المخزن',
        date,
        invoiceNumber,
        items: validItems,
        paidAmount,
        treasuryId,
        notes,
      });

      UI.closeModal('supplierSaleModal');
      UI.showToast('تم تسجيل فاتورة البيع/المرتجع للمورد وخصمها من المخزن وحساب المورد', 'success');
      await this.refreshActiveViews();
    } catch (err) {
      console.error('Error saving supplier sale/return:', err);
      UI.showToast((err && err.message) || 'تعذر حفظ فاتورة البيع/المرتجع للمورد', 'error');
    } finally {
      this._isSaving = false;
    }
  },

  // ==========================================================================
  // سداد دفعات وحذف وتصدير وطباعة كشف حساب المورد
  // ==========================================================================

  async openSupplierPaymentModal(supplierId, supplierName = '') {
    let resolvedName = supplierName;
    if (!resolvedName && supplierId) {
      const sup = await getSupplier(supplierId);
      if (sup) resolvedName = sup.name;
    }
    document.getElementById('supPaySupplierId').value = supplierId;
    document.getElementById('supPaySupplierNameLabel').textContent = resolvedName || 'المورد';
    document.getElementById('supPayAmount').value = '';
    const trEl = document.getElementById('supPayTreasuryId');
    if (trEl) trEl.value = 'cash';
    document.getElementById('supPayDate').value = UI.getTodayDate();
    document.getElementById('supPayNotes').value = 'سداد دفعة نقدية للمورد';
    UI.openModal('supplierPaymentModal');
  },

  async handleSaveSupplierPayment() {
    if (this._isSaving) return;
    const supplierId = document.getElementById('supPaySupplierId').value;
    const supplierName = document.getElementById('supPaySupplierNameLabel').textContent;
    const amount = UI.parseNumber(document.getElementById('supPayAmount').value);
    const treasuryEl = document.getElementById('supPayTreasuryId');
    const treasuryId = normalizeTreasuryId(treasuryEl ? treasuryEl.value : 'cash');
    const tMeta = getTreasuryAccountMeta(treasuryId);
    const date = document.getElementById('supPayDate').value || UI.getTodayDate();
    const notes = document.getElementById('supPayNotes').value;

    if (amount <= 0) {
      UI.showToast('يرجى إدخال مبلغ صحيح', 'error');
      return;
    }

    this._isSaving = true;
    try {
      await addSupplierPayment({ supplierId, supplierName, amount, date, notes, treasuryId });
      UI.closeModal('supplierPaymentModal');
      UI.showToast(`تم تسجيل سداد ${UI.formatCurrency(amount)} للمورد من ${tMeta.shortName} بنجاح`, 'success');
      await this.refreshActiveViews();
    } catch (err) {
      console.error('Error saving supplier payment:', err);
      UI.showToast((err && err.message) || 'تعذر تسجيل الدفعة للمورد', 'error');
    } finally {
      this._isSaving = false;
    }
  },

  async deletePurchasePrompt(id) {
    const confirmed = await UI.confirmAction({
      title: 'حذف السجل',
      message: 'هل تريد حذف هذا السجل من حساب المورد؟ سيتم عكس أثره من المخزن والخزنة تلقائياً.',
      confirmText: 'حذف',
      isDanger: true,
    });
    if (!confirmed) return;

    try {
      await deletePurchaseRecord(id);
      UI.showToast('تم حذف السجل وعكس أثره المخزني والمالي بنجاح', 'success');
      await this.refreshActiveViews();
    } catch (err) {
      console.error('Error deleting purchase record:', err);
      UI.showToast((err && err.message) || 'تعذر حذف السجل', 'error');
    }
  },

  async printPurchaseInvoice(id) {
    const p = await getByIdFromStore('purchases', id);
    if (!p) return;

    const rem = Math.max(0, (Number(p.totalAmount) || 0) - (Number(p.paidAmount) || 0));
    const rows = (p.items || [])
      .map(
        (it, i) => `
        <tr>
          <td style="text-align: center;">${i + 1}</td>
          <td style="font-weight: 700;">${UI.escapeHtml(it.name)}</td>
          <td style="text-align: center;">${UI.formatNumber(it.qty)}</td>
          <td>${UI.formatCurrency(it.unitCost)}</td>
          <td style="font-weight: 800;">${UI.formatCurrency((Number(it.qty) || 0) * (Number(it.unitCost) || 0))}</td>
        </tr>
      `
      )
      .join('');

    const html = `
      <div class="printable-sheet">
        <div class="statement-header">
          <div class="statement-title-group">
            <h2>${UI.escapeHtml(Auth.settings.storeName || 'T-Heavy-Parts')}</h2>
            <p>فاتورة مشتريات وتوريد مخزني</p>
          </div>
          <div class="statement-badge">
            <div><strong>رقم الفاتورة:</strong> ${UI.escapeHtml(p.invoiceNumber)}</div>
            <div><strong>التاريخ:</strong> ${UI.formatDate(p.date)}</div>
          </div>
        </div>
        <div class="statement-client-info">
          <div class="statement-info-item"><label>المورد:</label><span>${UI.escapeHtml(p.supplierName)}</span></div>
          <div class="statement-info-item"><label>المخزن المستلم:</label><span>${UI.escapeHtml(p.warehouseName || '-')}</span></div>
          <div class="statement-info-item"><label>ملاحظات:</label><span>${UI.escapeHtml(p.notes || '-')}</span></div>
        </div>
        <table class="statement-table">
          <thead>
            <tr>
              <th style="width: 45px; text-align: center;">#</th>
              <th>اسم الصنف</th>
              <th style="text-align: center;">الكمية</th>
              <th>سعر الشراء</th>
              <th>الإجمالي</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="report-grid-2">
          <div class="report-box"><strong>المدفوع للمورد:</strong> <span style="color: #059669;">${UI.formatCurrency(p.paidAmount)}</span></div>
          <div class="report-box"><strong>المتبقي للمورد:</strong> <span style="color: #b91c1c;">${UI.formatCurrency(rem)}</span></div>
        </div>
        <div class="statement-total-bar">
          <div class="total-title">إجمالي فاتورة الشراء</div>
          <div class="total-num">${UI.formatCurrency(p.totalAmount)}</div>
        </div>
      </div>
    `;

    UI.printHtmlDocument(`فاتورة شراء - ${p.invoiceNumber}`, html, `فاتورة_شراء_${p.invoiceNumber || p.id}`);
  },

  async printSupplierSaleInvoice(id) {
    const p = await getByIdFromStore('purchases', id);
    if (!p) return;

    const deduction = (Number(p.totalAmount) || 0) - (Number(p.paidAmount) || 0);
    const rows = (p.items || [])
      .map(
        (it, i) => `
        <tr>
          <td style="text-align: center;">${i + 1}</td>
          <td style="font-weight: 700;">${UI.escapeHtml(it.name)}</td>
          <td style="text-align: center;">${UI.formatNumber(it.qty)}</td>
          <td>${UI.formatCurrency(it.unitPrice)}</td>
          <td style="font-weight: 800;">${UI.formatCurrency((Number(it.qty) || 0) * (Number(it.unitPrice) || 0))}</td>
        </tr>
      `
      )
      .join('');

    const html = `
      <div class="printable-sheet">
        <div class="statement-header">
          <div class="statement-title-group">
            <h2>${UI.escapeHtml(Auth.settings.storeName || 'T-Heavy-Parts')}</h2>
            <p>فاتورة بيع / مرتجع بضاعة للمورد</p>
          </div>
          <div class="statement-badge">
            <div><strong>رقم الفاتورة:</strong> ${UI.escapeHtml(p.invoiceNumber)}</div>
            <div><strong>التاريخ:</strong> ${UI.formatDate(p.date)}</div>
          </div>
        </div>
        <div class="statement-client-info">
          <div class="statement-info-item"><label>المورد:</label><span>${UI.escapeHtml(p.supplierName)}</span></div>
          <div class="statement-info-item"><label>المخزن الصادر:</label><span>${UI.escapeHtml(p.warehouseName || '-')}</span></div>
          <div class="statement-info-item"><label>ملاحظات:</label><span>${UI.escapeHtml(p.notes || '-')}</span></div>
        </div>
        <table class="statement-table">
          <thead>
            <tr>
              <th style="width: 45px; text-align: center;">#</th>
              <th>اسم الصنف</th>
              <th style="text-align: center;">الكمية</th>
              <th>السعر</th>
              <th>الإجمالي</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="report-grid-2">
          <div class="report-box"><strong>المستلم نقداً:</strong> <span style="color: #059669;">${UI.formatCurrency(p.paidAmount || 0)}</span></div>
          <div class="report-box"><strong>المخصوم من حساب المورد:</strong> <span style="color: #2563eb;">${UI.formatCurrency(deduction)}</span></div>
        </div>
        <div class="statement-total-bar">
          <div class="total-title">إجمالي فاتورة البيع/المرتجع</div>
          <div class="total-num">${UI.formatCurrency(p.totalAmount)}</div>
        </div>
      </div>
    `;

    UI.printHtmlDocument(`بيع للمورد - ${p.invoiceNumber}`, html, `بيع_للمورد_${p.invoiceNumber || p.id}`);
  },

  getChronologicalSupplierEntries(ledger) {
    const sorted = [...(ledger || [])].sort((a, b) => {
      const da = String(a.date || (a.createdAt ? a.createdAt.split('T')[0] : ''));
      const db = String(b.date || (b.createdAt ? b.createdAt.split('T')[0] : ''));
      const dc = da.localeCompare(db);
      if (dc !== 0) return dc;
      const ta = String(a.createdAt || '');
      const tb = String(b.createdAt || '');
      const tc = ta.localeCompare(tb);
      if (tc !== 0) return tc;
      return (Number(a.id) || 0) - (Number(b.id) || 0);
    });

    let running = 0;
    return sorted.map((r) => {
      const type = r.type || 'invoice';
      const totalAmt = Number(r.totalAmount) || 0;
      const paidAmt = Number(r.paidAmount) || 0;
      let delta = 0;
      if (type === 'payment') {
        delta = -paidAmt;
      } else if (type === 'sale_to_supplier') {
        delta = -(totalAmt - paidAmt);
      } else {
        delta = totalAmt - paidAmt;
      }
      running += delta;
      return {
        ...r,
        _type: type,
        _totalAmt: totalAmt,
        _paidAmt: paidAmt,
        _runningBalance: running,
      };
    });
  },

  buildSupplierStatementBodyHtml(report, mode = 'detailed') {
    const { supplier, ledger, summary } = report;
    const isSummary = mode === 'summary';
    const entries = this.getChronologicalSupplierEntries(ledger);
    const storeName = (Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts';
    const todayFormatted = UI.formatDate(UI.getTodayDate());

    if (isSummary) {
      const summaryRowsHtml = entries
        .map((r, i) => {
          const type = r._type;
          const typeLabel =
            type === 'payment'
              ? '💵 سداد دفعة'
              : type === 'sale_to_supplier'
                ? '📤 بيع / مرتجع'
                : '🧾 فاتورة شراء';
          const rowBg =
            type === 'payment'
              ? 'background: #f0fdf4;'
              : type === 'sale_to_supplier'
                ? 'background: #eff6ff;'
                : '';
          const debitVal = type === 'invoice' ? UI.formatCurrency(r._totalAmt) : '-';
          const creditVal =
            type === 'payment'
              ? `- ${UI.formatCurrency(r._paidAmt)}`
              : type === 'sale_to_supplier'
                ? `- ${UI.formatCurrency(r._totalAmt)}`
                : r._paidAmt > 0
                  ? UI.formatCurrency(r._paidAmt)
                  : '-';

          return `
            <tr style="${rowBg}">
              <td style="text-align: center;">${i + 1}</td>
              <td style="font-weight: 700;">${typeLabel} <span style="font-size: 11px; color: #64748b;">(${UI.escapeHtml(r.invoiceNumber || '-')})</span></td>
              <td style="text-align: center; white-space: nowrap;">${UI.formatDate(r.date)}</td>
              <td style="font-weight: 800; color: #b91c1c; white-space: nowrap;">${debitVal}</td>
              <td style="font-weight: 800; color: #059669; white-space: nowrap;">${creditVal}</td>
              <td style="font-weight: 900; color: ${r._runningBalance > 0 ? '#991b1b' : '#059669'}; white-space: nowrap;">${UI.formatCurrency(Math.abs(r._runningBalance))}</td>
            </tr>
          `;
        })
        .join('');

      return `
        <div class="printable-sheet">
          <div class="statement-header">
            <div class="statement-title-group">
              <h2>${UI.escapeHtml(storeName)}</h2>
              <p>كشف حساب مورد مختصر (ملخص الرصيد والحركات)</p>
            </div>
            <div class="statement-badge">
              <div><strong>النوع:</strong> كشف مختصر</div>
              <div><strong>التاريخ:</strong> ${todayFormatted}</div>
              <div><strong>كود المورد:</strong> #${supplier.id}</div>
            </div>
          </div>

          <div class="statement-client-info">
            <div class="statement-info-item"><label>اسم المورد:</label><span>${UI.escapeHtml(supplier.name)}</span></div>
            <div class="statement-info-item"><label>الشركة / التخصص:</label><span>${UI.escapeHtml(supplier.company || '-')}</span></div>
            <div class="statement-info-item"><label>رقم الهاتف:</label><span>${UI.escapeHtml(supplier.phone || '-')}</span></div>
          </div>

          <div class="report-grid-2" style="margin-bottom: 14px;">
            <div class="report-box">
              <strong>🧾 إجمالي المشتريات (${UI.formatNumber(summary.invoicesCount || 0)} فاتورة):</strong>
              <div style="font-size: 16px; font-weight: 900; color: #b91c1c; margin-top: 4px;">${UI.formatCurrency(summary.totalPurchases)}</div>
            </div>
            <div class="report-box">
              <strong>💵 إجمالي المدفوع (${UI.formatNumber(summary.paymentsCount || 0)} دفعة):</strong>
              <div style="font-size: 16px; font-weight: 900; color: #059669; margin-top: 4px;">${UI.formatCurrency(summary.totalPaid)}</div>
            </div>
          </div>
          ${
            summary.totalSalesToSupplier > 0
              ? `
                <div class="report-box" style="margin-bottom: 14px;">
                  <strong>📤 إجمالي البيع / المرتجع للمورد (${UI.formatNumber(summary.salesToSupplierCount || 0)} عملية):</strong>
                  <span style="font-weight: 900; color: #2563eb; margin-right: 8px;">${UI.formatCurrency(summary.totalSalesToSupplier)}</span>
                </div>
              `
              : ''
          }

          <table class="statement-table">
            <thead>
              <tr>
                <th style="width: 36px; text-align: center;">#</th>
                <th>العملية والرقم</th>
                <th style="text-align: center;">التاريخ</th>
                <th>قيمة الشراء</th>
                <th>المدفوع / المرتجع</th>
                <th>الرصيد</th>
              </tr>
            </thead>
            <tbody>
              ${summaryRowsHtml || '<tr><td colspan="6" style="text-align: center; padding: 18px;">لا توجد معاملات مسجلة لهذا المورد</td></tr>'}
            </tbody>
          </table>

          <div class="statement-total-bar">
            <div class="total-title">${summary.netRemaining >= 0 ? 'صافي الحساب المتبقي للمورد' : 'رصيد لنا عند المورد'}</div>
            <div class="total-num">${UI.formatCurrency(Math.abs(summary.netRemaining))}</div>
          </div>

          <div class="statement-signatures">
            <div class="statement-sig-box"><span>توقيع المورد / المندوب</span><div class="statement-sig-line"></div></div>
            <div class="statement-sig-box"><span>توقيع وختم الإدارة</span><div class="statement-sig-line"></div></div>
          </div>
        </div>
      `;
    }

    // كشف الحساب التفصيلي الكامل
    const detailedRowsHtml = entries
      .map((r, i) => {
        const type = r._type;
        if (type === 'payment') {
          return `
            <tr style="background: #f0fdf4;">
              <td style="text-align: center;">${i + 1}</td>
              <td><strong>💵 سداد دفعة</strong><div style="font-size: 11px; color: #475569;">${UI.escapeHtml(r.invoiceNumber || '-')}</div></td>
              <td>${UI.escapeHtml(r.notes || 'سداد دفعة نقدية للمورد')}</td>
              <td style="text-align: center; white-space: nowrap;">${UI.formatDate(r.date)}</td>
              <td style="text-align: center;">-</td>
              <td style="color: #059669; font-weight: 800; white-space: nowrap;">- ${UI.formatCurrency(r._paidAmt)}</td>
              <td style="font-weight: 900; color: ${r._runningBalance > 0 ? '#991b1b' : '#059669'}; white-space: nowrap;">${UI.formatCurrency(Math.abs(r._runningBalance))}</td>
            </tr>
          `;
        }

        const itemsHtml = (r.items || [])
          .map((it) => {
            const unitP = type === 'sale_to_supplier' ? it.unitPrice : it.unitCost;
            const lineTotal = (Number(it.qty) || 0) * (Number(unitP) || 0);
            return `<div>• ${UI.escapeHtml(it.name)} (${UI.formatNumber(it.qty)} × ${UI.formatCurrency(unitP)} = <strong>${UI.formatCurrency(lineTotal)}</strong>)</div>`;
          })
          .join('');
        const warehouseInfo = r.warehouseName ? `<div style="font-size: 11px; color: #475569;">المخزن: ${UI.escapeHtml(r.warehouseName)}</div>` : '';
        const notesInfo = r.notes ? `<div style="font-size: 11px; color: #64748b;">ملاحظة: ${UI.escapeHtml(r.notes)}</div>` : '';

        if (type === 'sale_to_supplier') {
          return `
            <tr style="background: #eff6ff;">
              <td style="text-align: center;">${i + 1}</td>
              <td><strong>📤 بيع / مرتجع</strong><div style="font-size: 11px; color: #475569;">${UI.escapeHtml(r.invoiceNumber || '-')}</div></td>
              <td>${warehouseInfo}${itemsHtml || '-'}${notesInfo}</td>
              <td style="text-align: center; white-space: nowrap;">${UI.formatDate(r.date)}</td>
              <td style="color: #2563eb; font-weight: 800; white-space: nowrap;">- ${UI.formatCurrency(r._totalAmt)}</td>
              <td style="white-space: nowrap;">${r._paidAmt > 0 ? UI.formatCurrency(r._paidAmt) : '-'}</td>
              <td style="font-weight: 900; color: ${r._runningBalance > 0 ? '#991b1b' : '#059669'}; white-space: nowrap;">${UI.formatCurrency(Math.abs(r._runningBalance))}</td>
            </tr>
          `;
        }

        return `
          <tr>
            <td style="text-align: center;">${i + 1}</td>
            <td><strong>🧾 فاتورة شراء</strong><div style="font-size: 11px; color: #475569;">${UI.escapeHtml(r.invoiceNumber || '-')}</div></td>
            <td>${warehouseInfo}${itemsHtml || '-'}${notesInfo}</td>
            <td style="text-align: center; white-space: nowrap;">${UI.formatDate(r.date)}</td>
            <td style="color: #b91c1c; font-weight: 800; white-space: nowrap;">${UI.formatCurrency(r._totalAmt)}</td>
            <td style="color: #059669; font-weight: 700; white-space: nowrap;">${UI.formatCurrency(r._paidAmt)}</td>
            <td style="font-weight: 900; color: ${r._runningBalance > 0 ? '#991b1b' : '#059669'}; white-space: nowrap;">${UI.formatCurrency(Math.abs(r._runningBalance))}</td>
          </tr>
        `;
      })
      .join('');

    return `
      <div class="printable-sheet">
        <div class="statement-header">
          <div class="statement-title-group">
            <h2>${UI.escapeHtml(storeName)}</h2>
            <p>كشف حساب مورد تفصيلي (كافة الفواتير والأصناف والمدفوعات والرصيد التراكمي)</p>
          </div>
          <div class="statement-badge">
            <div><strong>النوع:</strong> كشف تفصيلي</div>
            <div><strong>التاريخ:</strong> ${todayFormatted}</div>
            <div><strong>كود المورد:</strong> #${supplier.id}</div>
          </div>
        </div>
        <div class="statement-client-info">
          <div class="statement-info-item"><label>اسم المورد:</label><span>${UI.escapeHtml(supplier.name)}</span></div>
          <div class="statement-info-item"><label>الشركة / التخصص:</label><span>${UI.escapeHtml(supplier.company || '-')}</span></div>
          <div class="statement-info-item"><label>رقم الهاتف:</label><span>${UI.escapeHtml(supplier.phone || '-')}</span></div>
        </div>
        <table class="statement-table">
          <thead>
            <tr>
              <th style="width: 36px; text-align: center;">#</th>
              <th>النوع والرقم</th>
              <th>الأصناف والأسعار والتفاصيل</th>
              <th style="text-align: center;">التاريخ</th>
              <th>قيمة الفاتورة</th>
              <th>المدفوع</th>
              <th>الرصيد</th>
            </tr>
          </thead>
          <tbody>
            ${detailedRowsHtml || '<tr><td colspan="7" style="text-align: center; padding: 20px;">لا توجد معاملات مسجلة لهذا المورد</td></tr>'}
          </tbody>
        </table>
        <div class="report-grid-2">
          <div class="report-box"><strong>إجمالي المشتريات:</strong> ${UI.formatCurrency(summary.totalPurchases)}</div>
          <div class="report-box"><strong>إجمالي المدفوع:</strong> <span style="color: #059669;">${UI.formatCurrency(summary.totalPaid)}</span></div>
        </div>
        ${summary.totalSalesToSupplier > 0 ? `<div class="report-box" style="margin-bottom: 14px;"><strong>إجمالي البيع/المرتجع للمورد:</strong> <span style="color: #2563eb;">${UI.formatCurrency(summary.totalSalesToSupplier)}</span></div>` : ''}
        <div class="statement-total-bar">
          <div class="total-title">${summary.netRemaining >= 0 ? 'صافي الرصيد المتبقي للمورد' : 'رصيد لنا عند المورد'}</div>
          <div class="total-num">${UI.formatCurrency(Math.abs(summary.netRemaining))}</div>
        </div>
        <div class="statement-signatures">
          <div class="statement-sig-box"><span>توقيع المورد / المندوب</span><div class="statement-sig-line"></div></div>
          <div class="statement-sig-box"><span>توقيع وختم الإدارة</span><div class="statement-sig-line"></div></div>
        </div>
      </div>
    `;
  },

  async openSupplierStatementModal(mode = 'detailed') {
    if (!this.currentSupplierId) {
      UI.showToast('يرجى فتح صفحة المورد أولاً', 'error');
      return;
    }

    this.statementMode = mode === 'summary' ? 'summary' : 'detailed';
    this.updateStatementModalTabsUI();
    await this.renderSupplierStatementPreview();
    UI.openModal('supplierStatementModal');
  },

  async setStatementModalMode(mode) {
    this.statementMode = mode === 'summary' ? 'summary' : 'detailed';
    this.updateStatementModalTabsUI();
    await this.renderSupplierStatementPreview();
  },

  updateStatementModalTabsUI() {
    document.querySelectorAll('#supplierStatementModeTabs .filter-chip').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.stmtMode === this.statementMode);
    });
  },

  async renderSupplierStatementPreview() {
    const area = document.getElementById('supplierStatementPreviewArea');
    if (!area || !this.currentSupplierId) return;

    const report = await getSupplierDetailedReport(this.currentSupplierId);
    if (!report) return;
    this._detailReportCache = report;
    area.innerHTML = this.buildSupplierStatementBodyHtml(report, this.statementMode);
  },

  async downloadSupplierStatementHtml(mode = null) {
    if (!this.currentSupplierId) return;
    const report = await getSupplierDetailedReport(this.currentSupplierId);
    if (!report) return;

    const resolvedMode = mode || this.statementMode || 'detailed';
    const isSummary = resolvedMode === 'summary';
    const { supplier } = report;
    const storeName = (Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts';
    const todayIso = UI.getTodayDate();
    const safeName = (supplier.name || 'مورد').replace(/[\\/:*?"<>|\s]+/g, '_');
    const modeLabel = isSummary ? 'مختصر' : 'تفصيلي';
    const bodyHtml = this.buildSupplierStatementBodyHtml(report, resolvedMode);

    const fullHtml = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>كشف حساب مورد ${modeLabel} - ${UI.escapeHtml(supplier.name)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background: #f8fafc; color: #0f172a; padding: 18px 12px; direction: rtl; line-height: 1.5; }
    .action-bar { max-width: 860px; margin: 0 auto 12px; text-align: center; }
    .print-btn { background: #0f172a; color: #fff; border: none; padding: 10px 22px; border-radius: 6px; font-size: 14px; font-weight: bold; cursor: pointer; }
    .printable-sheet { max-width: 860px; margin: 0 auto; background: #fff; border: 1px solid #0f172a; padding: 20px; border-radius: 8px; }
    .statement-header { border-bottom: 2px solid #0f172a; padding-bottom: 12px; margin-bottom: 14px; display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; flex-wrap: wrap; }
    .statement-title-group h2 { font-size: 20px; font-weight: 900; margin-bottom: 4px; color: #0f172a; }
    .statement-title-group p { font-size: 13px; color: #475569; }
    .statement-badge { background: #f1f5f9; border: 1px solid #cbd5e1; padding: 8px 12px; border-radius: 4px; font-size: 12px; }
    .statement-client-info { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 12px; margin-bottom: 14px; display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: 10px; }
    .statement-info-item label { display: block; font-size: 11px; color: #64748b; font-weight: bold; margin-bottom: 2px; }
    .statement-info-item span { font-size: 14px; font-weight: 800; color: #0f172a; }
    .statement-table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 12.5px; }
    .statement-table th { background: #0f172a; color: #fff; padding: 8px 7px; text-align: right; border: 1px solid #0f172a; }
    .statement-table td { padding: 7px; border: 1px solid #cbd5e1; vertical-align: top; }
    .statement-table tr:nth-child(even) { background-color: #f8fafc; }
    .report-grid-2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; margin-bottom: 12px; }
    .report-box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 10px 12px; background: #f8fafc; font-size: 13px; }
    .statement-total-bar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; background: #0f172a; color: #fff; padding: 12px 16px; border-radius: 6px; margin-bottom: 18px; }
    .statement-total-bar .total-title { font-size: 15px; font-weight: bold; }
    .statement-total-bar .total-num { font-size: 19px; font-weight: 900; color: #38bdf8; }
    .statement-signatures { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 16px; margin-top: 24px; padding-top: 12px; border-top: 1px dashed #cbd5e1; }
    .statement-sig-box { text-align: center; min-width: 150px; flex: 1; }
    .statement-sig-box span { display: block; font-size: 12px; font-weight: bold; color: #475569; margin-bottom: 32px; }
    .statement-sig-line { border-bottom: 1px dotted #64748b; }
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
    <button class="print-btn" onclick="window.print()">🖨️ طباعة / حفظ كـ PDF (${UI.escapeHtml(storeName)})</button>
  </div>
  ${bodyHtml}
</body>
</html>`;

    UI.downloadBlobFile(`كشف_حساب_مورد_${modeLabel}_${safeName}_${todayIso}.html`, fullHtml, 'text/html;charset=utf-8');
    UI.showToast(`تم تنزيل كشف حساب المورد (${modeLabel}) على جهازك بنجاح`, 'success');
  },

  async printSupplierStatement(mode = 'detailed') {
    return this.openSupplierStatementModal(mode);
  },

  async downloadSupplierStatementExcel(mode = null) {
    if (!this.currentSupplierId) return;
    const report = await getSupplierDetailedReport(this.currentSupplierId);
    if (!report) return;

    const resolvedMode = mode || this.statementMode || 'detailed';
    const isSummary = resolvedMode === 'summary';
    const { supplier, ledger, summary } = report;
    const entries = this.getChronologicalSupplierEntries(ledger);
    const today = UI.getTodayDate();
    const storeName = (Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts';
    const sanitized = (supplier.name || 'مورد').replace(/[\\/:*?"<>|\s]+/g, '_').trim();
    const modeLabel = isSummary ? 'مختصر' : 'تفصيلي';

    const rowsHtml = entries
      .map((r, idx) => {
        const type = r._type;
        const label =
          type === 'payment'
            ? 'سداد دفعة نقدية'
            : type === 'sale_to_supplier'
              ? 'بيع / مرتجع للمورد'
              : 'فاتورة شراء';
        const itemsText = isSummary
          ? (type === 'payment' ? (r.notes || 'سداد نقدي') : `${(r.items || []).length} صنف${r.notes ? ' - ' + r.notes : ''}`)
          : (type === 'payment'
              ? (r.notes || 'سداد نقدي')
              : (r.items || []).map((it) => `${it.name} (${it.qty} × ${type === 'sale_to_supplier' ? it.unitPrice : it.unitCost})`).join(' | '));

        return `
          <tr>
            <td style="text-align: center; border: 1px solid #cbd5e1; padding: 6px;">${idx + 1}</td>
            <td style="border: 1px solid #cbd5e1; padding: 6px;">${UI.escapeHtml(label)} - ${UI.escapeHtml(r.invoiceNumber || '-')}</td>
            ${isSummary ? '' : `<td style="border: 1px solid #cbd5e1; padding: 6px;">${UI.escapeHtml(itemsText || '-')}</td>`}
            <td style="text-align: center; border: 1px solid #cbd5e1; padding: 6px;">${UI.formatDate(r.date)}</td>
            <td style="border: 1px solid #cbd5e1; padding: 6px;">${(Number(r._totalAmt) || 0).toFixed(2)}</td>
            <td style="border: 1px solid #cbd5e1; padding: 6px;">${(Number(r._paidAmt) || 0).toFixed(2)}</td>
            <td style="border: 1px solid #cbd5e1; padding: 6px; font-weight: bold;">${Math.abs(r._runningBalance).toFixed(2)}</td>
          </tr>
        `;
      })
      .join('');

    const colCount = isSummary ? 6 : 7;
    const excelHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" dir="rtl">
      <head><meta http-equiv="Content-Type" content="text/html; charset=utf-8" /></head>
      <body style="font-family: Tahoma, Arial, sans-serif; direction: rtl;">
        <table>
          <tr><td colspan="${colCount}" style="font-size: 16pt; font-weight: bold;">${UI.escapeHtml(storeName)} - كشف حساب المورد (${modeLabel})</td></tr>
          <tr><td colspan="${colCount}">المورد: ${UI.escapeHtml(supplier.name)} | الشركة: ${UI.escapeHtml(supplier.company || '-')} | الهاتف: ${UI.escapeHtml(supplier.phone || '-')}</td></tr>
          <tr>
            <td colspan="2" style="font-weight: bold; padding: 6px;">إجمالي المشتريات: ${summary.totalPurchases.toFixed(2)} ج.م</td>
            <td colspan="2" style="font-weight: bold; padding: 6px;">إجمالي المدفوع: ${summary.totalPaid.toFixed(2)} ج.م</td>
            <td colspan="${colCount - 4}" style="font-weight: bold; padding: 6px;">المرتجع/البيع للمورد: ${(summary.totalSalesToSupplier || 0).toFixed(2)} ج.م</td>
          </tr>
          <thead>
            <tr>
              <th style="background:#0f172a;color:#fff;padding:8px;">#</th>
              <th style="background:#0f172a;color:#fff;padding:8px;">النوع والرقم</th>
              ${isSummary ? '' : '<th style="background:#0f172a;color:#fff;padding:8px;">الأصناف / البيان</th>'}
              <th style="background:#0f172a;color:#fff;padding:8px;">التاريخ</th>
              <th style="background:#0f172a;color:#fff;padding:8px;">القيمة</th>
              <th style="background:#0f172a;color:#fff;padding:8px;">المدفوع</th>
              <th style="background:#0f172a;color:#fff;padding:8px;">الرصيد التراكمي</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
          <tfoot>
            <tr>
              <td colspan="${colCount - 2}" style="font-weight: bold; padding: 8px;">${summary.netRemaining >= 0 ? 'صافي المتبقي للمورد:' : 'رصيد لنا عند المورد:'}</td>
              <td colspan="2" style="font-weight: bold; padding: 8px;">${Math.abs(summary.netRemaining).toFixed(2)} ج.م</td>
            </tr>
          </tfoot>
        </table>
      </body>
      </html>
    `;

    UI.downloadBlobFile(
      `كشف_حساب_مورد_${modeLabel}_${sanitized}_${today}.xls`,
      '\uFEFF' + excelHtml,
      'application/vnd.ms-excel;charset=utf-8'
    );
    UI.showToast(`تم تنزيل كشف حساب المورد (${modeLabel}) بصيغة Excel على جهازك بنجاح`, 'success');
  },

  async exportSupplierStatementExcel() {
    return this.downloadSupplierStatementExcel('detailed');
  },

  async shareSupplierStatementWhatsApp(mode = null) {
    if (!this.currentSupplierId) return;
    const report = await getSupplierDetailedReport(this.currentSupplierId);
    if (!report) return;

    const resolvedMode = mode || 'detailed';
    const isSummary = resolvedMode === 'summary';
    const { supplier, ledger, summary } = report;
    const lines = [
      `*📦 كشف حساب مورد (${isSummary ? 'مختصر' : 'تفصيلي'}) - ${(Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts'}*`,
      `────────────────────`,
      `🏢 *المورد:* ${supplier.name}`,
      supplier.company ? `🏷️ *الشركة:* ${supplier.company}` : '',
      `📅 *التاريخ:* ${UI.formatDate(UI.getTodayDate())}`,
      `────────────────────`,
      `🧾 *إجمالي المشتريات (${summary.invoicesCount || 0}):* ${UI.formatCurrency(summary.totalPurchases)}`,
      `💵 *إجمالي المدفوع (${summary.paymentsCount || 0}):* ${UI.formatCurrency(summary.totalPaid)}`,
      summary.totalSalesToSupplier > 0 ? `📤 *مبيعات/مرتجع للمورد:* ${UI.formatCurrency(summary.totalSalesToSupplier)}` : '',
      `⚖️ *${summary.netRemaining >= 0 ? 'صافي المتبقي للمورد' : 'رصيد لنا عند المورد'}:* *${UI.formatCurrency(Math.abs(summary.netRemaining))}*`,
    ].filter(Boolean);

    if (!isSummary && ledger.length > 0) {
      lines.push(`────────────────────`);
      lines.push(`*تفاصيل المعاملات:*`);
      this.getChronologicalSupplierEntries(ledger).forEach((r, idx) => {
        const type = r._type;
        if (type === 'payment') {
          lines.push(`${idx + 1}. 💵 سداد دفعة (${UI.formatCurrency(r._paidAmt)}) | ${UI.formatDate(r.date)} | الرصيد: ${UI.formatCurrency(Math.abs(r._runningBalance))}`);
        } else if (type === 'sale_to_supplier') {
          const itemsStr = (r.items || []).map((it) => `${it.name}×${it.qty}`).join('، ');
          lines.push(`${idx + 1}. 📤 بيع/مرتجع ${r.invoiceNumber} (${UI.formatCurrency(r._totalAmt)}) ${itemsStr ? '[' + itemsStr + ']' : ''} | ${UI.formatDate(r.date)}`);
        } else {
          const itemsStr = (r.items || []).map((it) => `${it.name}×${it.qty}`).join('، ');
          lines.push(`${idx + 1}. 🧾 فاتورة شراء ${r.invoiceNumber} (${UI.formatCurrency(r._totalAmt)}) ${itemsStr ? '[' + itemsStr + ']' : ''} | مدفوع: ${UI.formatCurrency(r._paidAmt)} | ${UI.formatDate(r.date)}`);
        }
      });
    }

    await UI.copyAndShareWhatsApp(lines.join('\n'), supplier.phone || '');
  },

  // ==========================================================================
  // سجل فواتير الموردين العام + الأرشفة (Global Supplier Invoices Register)
  // ==========================================================================

  setGlobalRegisterFilter(type) {
    this.globalRegFilterType = ['all', 'invoice', 'sale_to_supplier', 'payment'].includes(type) ? type : 'all';
    document.querySelectorAll('#supGlobalRegTypeTabs .filter-chip').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.type === this.globalRegFilterType);
    });
    this.renderGlobalInvoicesRegister();
  },

  setGlobalRegisterSupplier(supplierId) {
    this.globalRegSupplierId = supplierId || 'all';
    this.renderGlobalInvoicesRegister();
  },

  handleGlobalRegisterSearch(val) {
    this.globalRegSearchQuery = (val || '').trim();
    this.renderGlobalInvoicesRegister();
  },

  async renderGlobalInvoicesRegister() {
    const tbody = document.getElementById('suppliersGlobalRegisterBody');
    if (!tbody) return;

    const [activeRecords, allSuppliers] = await Promise.all([
      getActiveSupplierPurchases(),
      getAllSuppliers(),
    ]);

    const supSelect = document.getElementById('supGlobalRegSupplierFilter');
    if (supSelect) {
      const prevVal = this.globalRegSupplierId || 'all';
      supSelect.innerHTML =
        '<option value="all">كل الموردين</option>' +
        allSuppliers.map((s) => `<option value="${s.id}">${UI.escapeHtml(s.name)}</option>`).join('');
      if (prevVal !== 'all' && allSuppliers.some((s) => String(s.id) === String(prevVal))) {
        supSelect.value = String(prevVal);
      } else {
        this.globalRegSupplierId = 'all';
        supSelect.value = 'all';
      }
    }

    let invoiceCount = 0;
    let invoiceTotal = 0;
    let saleCount = 0;
    let saleTotal = 0;
    let payCount = 0;
    let payTotal = 0;

    for (const r of activeRecords) {
      const t = r.type || 'invoice';
      if (t === 'payment') {
        payCount += 1;
        payTotal += Number(r.paidAmount) || 0;
      } else if (t === 'sale_to_supplier') {
        saleCount += 1;
        saleTotal += Number(r.totalAmount) || 0;
      } else {
        invoiceCount += 1;
        invoiceTotal += Number(r.totalAmount) || 0;
      }
    }

    document.querySelectorAll('#supGlobalRegTypeTabs .filter-chip').forEach((btn) => {
      const t = btn.dataset.type;
      btn.classList.toggle('active', t === this.globalRegFilterType);
      if (t === 'all') btn.textContent = `الكل (${UI.formatNumber(activeRecords.length)})`;
      else if (t === 'invoice') btn.textContent = `🧾 شراء (${UI.formatNumber(invoiceCount)})`;
      else if (t === 'sale_to_supplier') btn.textContent = `📤 بيع للمورد (${UI.formatNumber(saleCount)})`;
      else if (t === 'payment') btn.textContent = `💵 مدفوعات (${UI.formatNumber(payCount)})`;
    });

    const summaryEl = document.getElementById('supGlobalRegSummary');
    if (summaryEl) {
      summaryEl.textContent =
        activeRecords.length > 0
          ? `${UI.formatNumber(activeRecords.length)} معاملة نشطة في السجل العام`
          : 'لا توجد فواتير موردين نشطة حالياً (تم ترحيل السجل للأرشيف أو لم يتم تسجيل فواتير بعد)';
    }

    const totalsBar = document.getElementById('supGlobalRegTotalsBar');
    if (totalsBar) {
      totalsBar.innerHTML = `
        <span>🧾 فواتير الشراء: <strong style="color: var(--danger);">${UI.formatCurrency(invoiceTotal)}</strong></span>
        <span class="strip-sep">|</span>
        <span>📤 بيع / مرتجع للمورد: <strong style="color: var(--primary);">${UI.formatCurrency(saleTotal)}</strong></span>
        <span class="strip-sep">|</span>
        <span>💵 مدفوعات نقدية: <strong style="color: var(--success);">${UI.formatCurrency(payTotal)}</strong></span>
      `;
    }

    const archiveBtn = document.getElementById('archiveSupplierRegBtn');
    if (archiveBtn) archiveBtn.disabled = activeRecords.length === 0;

    let rows = activeRecords;
    if (this.globalRegFilterType !== 'all') {
      rows = rows.filter((r) => (r.type || 'invoice') === this.globalRegFilterType);
    }
    if (this.globalRegSupplierId && this.globalRegSupplierId !== 'all') {
      rows = rows.filter((r) => String(r.supplierId) === String(this.globalRegSupplierId));
    }
    if (this.globalRegSearchQuery) {
      const q = UI.normalizeText(this.globalRegSearchQuery);
      rows = rows.filter((r) => {
        const itemsText = (r.items || []).map((it) => it.name).join(' ');
        return (
          UI.normalizeText(r.invoiceNumber).includes(q) ||
          UI.normalizeText(r.supplierName).includes(q) ||
          UI.normalizeText(r.warehouseName).includes(q) ||
          UI.normalizeText(r.notes).includes(q) ||
          UI.normalizeText(itemsText).includes(q) ||
          UI.normalizeText(r.date).includes(q)
        );
      });
    }

    this._lastGlobalRegisterRows = rows;

    if (rows.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align: center; padding: 34px 16px; color: var(--text-muted);">
            <div style="font-size: 1.5rem; margin-bottom: 6px;">📦</div>
            <div style="font-weight: 800; color: var(--text-primary); margin-bottom: 4px;">
              ${activeRecords.length > 0 ? 'لا توجد معاملات مطابقة للفلتر الحالي' : 'سجل فواتير الموردين فارغ وجاهز لاستقبال فواتير جديدة'}
            </div>
            <div style="font-size: 0.84rem; margin-bottom: 12px;">
              ${activeRecords.length > 0 ? 'غيّر نوع التصنيف أو مسح البحث لعرض المعاملات.' : 'كل فواتير الشراء والمدفوعات السابقة محفوظة بأمان في الأرشيف دون المساس بأرصدة الموردين.'}
            </div>
            ${
              activeRecords.length === 0
                ? '<button type="button" class="btn btn-secondary btn-sm" onclick="App.navigateTo(\'archive\')">🗂️ استعراض الأرشيف</button>'
                : '<button type="button" class="btn btn-secondary btn-sm" onclick="Suppliers.setGlobalRegisterFilter(\'all\')">عرض الكل</button>'
            }
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = rows
      .map((r, idx) => {
        const type = r.type || 'invoice';
        const supNameHtml = `
          <a href="#supplier/${r.supplierId}" onclick="event.preventDefault(); App.navigateToSupplier(${r.supplierId});" style="font-weight: 800; color: var(--primary); text-decoration: underline;">
            ${UI.escapeHtml(r.supplierName)}
          </a>
        `;

        if (type === 'payment') {
          const tMeta = getTreasuryAccountMeta(r.treasuryId || 'cash');
          return `
            <tr class="row-tint-payment">
              <td class="tabular-num" style="color: var(--text-muted); font-weight: 700;">${idx + 1}</td>
              <td>
                <div class="row-tint-payment-title">💵 سداد دفعة</div>
                <div class="tabular-num" style="font-size: 0.78rem; color: var(--text-muted);">${UI.escapeHtml(r.invoiceNumber || '')}</div>
              </td>
              <td>${supNameHtml}</td>
              <td>
                <span class="treasury-pill treasury-pill-${tMeta.id}">${tMeta.icon} ${UI.escapeHtml(tMeta.shortName)}</span>
                <div class="row-tint-payment-sub" style="margin-top: 3px;">${UI.escapeHtml(r.notes || 'سداد دفعة للمورد')}</div>
              </td>
              <td class="tabular-num">${UI.formatDate(r.date)}</td>
              <td class="table-amount">-</td>
              <td class="table-amount" style="color: var(--success);">- ${UI.formatCurrency(r.paidAmount)}</td>
              <td>
                <div class="table-actions">
                  <button type="button" class="btn btn-secondary btn-sm" onclick="App.navigateToSupplier(${r.supplierId})" title="صفحة المورد">📂</button>
                  <button type="button" class="btn btn-danger btn-sm" onclick="Suppliers.deletePurchasePrompt(${r.id})" title="حذف">🗑️</button>
                </div>
              </td>
            </tr>
          `;
        }

        const itemsSummary = (r.items || [])
          .map((it) => `${UI.escapeHtml(it.name)} (×${UI.formatNumber(it.qty)})`)
          .join('، ');

        if (type === 'sale_to_supplier') {
          const deduction = (Number(r.totalAmount) || 0) - (Number(r.paidAmount) || 0);
          return `
            <tr class="row-tint-info">
              <td class="tabular-num" style="color: var(--text-muted); font-weight: 700;">${idx + 1}</td>
              <td>
                <div class="row-tint-info-title">📤 بيع / مرتجع</div>
                <div class="tabular-num" style="font-size: 0.78rem; color: var(--text-muted);">${UI.escapeHtml(r.invoiceNumber || '')}</div>
              </td>
              <td>${supNameHtml}</td>
              <td>
                <div class="row-tint-info-sub">من مخزن: ${UI.escapeHtml(r.warehouseName || '-')}</div>
                <div style="font-size: 0.84rem; font-weight: 600;">${itemsSummary || '-'}</div>
              </td>
              <td class="tabular-num">${UI.formatDate(r.date)}</td>
              <td class="table-amount" style="color: var(--primary);">${UI.formatCurrency(r.totalAmount)}</td>
              <td class="table-amount" style="color: var(--primary);">
                <div>خصم: ${UI.formatCurrency(deduction)}</div>
                ${Number(r.paidAmount) > 0 ? `<div style="font-size: 0.76rem; color: var(--success);">استلمنا: ${UI.formatCurrency(r.paidAmount)}</div>` : ''}
              </td>
              <td>
                <div class="table-actions">
                  <button type="button" class="btn btn-secondary btn-sm" onclick="Suppliers.printSupplierSaleInvoice(${r.id})" title="طباعة / PDF">🖨️</button>
                  <button type="button" class="btn btn-danger btn-sm" onclick="Suppliers.deletePurchasePrompt(${r.id})" title="حذف">🗑️</button>
                </div>
              </td>
            </tr>
          `;
        }

        const rem = Math.max(0, (Number(r.totalAmount) || 0) - (Number(r.paidAmount) || 0));
        return `
          <tr>
            <td class="tabular-num" style="color: var(--text-muted); font-weight: 700;">${idx + 1}</td>
            <td>
              <div style="font-weight: 800; color: var(--text-primary);">🧾 فاتورة شراء</div>
              <div class="tabular-num" style="font-size: 0.78rem; color: var(--text-muted);">${UI.escapeHtml(r.invoiceNumber || '')}</div>
            </td>
            <td>${supNameHtml}</td>
            <td>
              <div style="font-size: 0.78rem; color: var(--primary); font-weight: 700;">إلى مخزن: ${UI.escapeHtml(r.warehouseName || '-')}</div>
              <div style="font-size: 0.84rem; font-weight: 600;">${itemsSummary || '-'}</div>
            </td>
            <td class="tabular-num">${UI.formatDate(r.date)}</td>
            <td class="table-amount" style="color: var(--danger);">${UI.formatCurrency(r.totalAmount)}</td>
            <td class="table-amount">
              <div style="color: var(--success);">مدفوع: ${UI.formatCurrency(r.paidAmount)}</div>
              <div style="font-size: 0.78rem; color: ${rem > 0 ? 'var(--danger)' : 'var(--success)'};">متبقي: ${UI.formatCurrency(rem)}</div>
            </td>
            <td>
              <div class="table-actions">
                <button type="button" class="btn btn-secondary btn-sm" onclick="Suppliers.printPurchaseInvoice(${r.id})" title="طباعة / PDF">🖨️</button>
                <button type="button" class="btn btn-danger btn-sm" onclick="Suppliers.deletePurchasePrompt(${r.id})" title="حذف">🗑️</button>
              </div>
            </td>
          </tr>
        `;
      })
      .join('');
  },

  async printGlobalRegisterPDF() {
    const rows = Array.isArray(this._lastGlobalRegisterRows) ? this._lastGlobalRegisterRows : await getActiveSupplierPurchases();
    if (!rows || rows.length === 0) {
      UI.showToast('لا توجد فواتير موردين حالية للطباعة', 'warning');
      return;
    }

    const storeName = (Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts';
    let sumPur = 0;
    let sumPaid = 0;
    let sumRet = 0;

    const rowsHtml = rows
      .map((r, idx) => {
        const type = r.type || 'invoice';
        if (type === 'payment') sumPaid += Number(r.paidAmount) || 0;
        else if (type === 'sale_to_supplier') sumRet += Number(r.totalAmount) || 0;
        else {
          sumPur += Number(r.totalAmount) || 0;
          sumPaid += Number(r.paidAmount) || 0;
        }
        const typeLabel = type === 'payment' ? 'سداد دفعة' : type === 'sale_to_supplier' ? 'بيع / مرتجع للمورد' : 'فاتورة شراء';
        const itemsTxt = (r.items || []).map((it) => `${it.name} (×${it.qty})`).join('، ') || r.notes || '-';
        return `
          <tr>
            <td style="text-align:center;">${idx + 1}</td>
            <td>${UI.escapeHtml(r.invoiceNumber || '-')}</td>
            <td>${UI.escapeHtml(typeLabel)}</td>
            <td style="font-weight:700;">${UI.escapeHtml(r.supplierName)}</td>
            <td>${UI.escapeHtml(itemsTxt)}</td>
            <td>${UI.formatDate(r.date)}</td>
            <td style="font-weight:700;">${type === 'payment' ? '-' : UI.formatCurrency(r.totalAmount)}</td>
            <td style="font-weight:700;">${UI.formatCurrency(r.paidAmount)}</td>
          </tr>
        `;
      })
      .join('');

    const html = `
      <div class="printable-sheet">
        <div class="statement-header">
          <div class="statement-title-group">
            <h2>${UI.escapeHtml(storeName)}</h2>
            <p>سجل فواتير ومعاملات الموردين النشطة</p>
          </div>
          <div class="statement-badge">
            <div><strong>عدد المعاملات:</strong> ${UI.formatNumber(rows.length)}</div>
            <div><strong>التاريخ:</strong> ${UI.formatDate(UI.getTodayDate())}</div>
          </div>
        </div>
        <table class="statement-table">
          <thead>
            <tr>
              <th style="width:40px;text-align:center;">#</th>
              <th>الرقم</th>
              <th>النوع</th>
              <th>المورد</th>
              <th>التفاصيل</th>
              <th>التاريخ</th>
              <th>القيمة</th>
              <th>المدفوع</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <div class="statement-total-bar">
          <div class="total-title">إجمالي الشراء: ${UI.formatCurrency(sumPur)} · المرتجع: ${UI.formatCurrency(sumRet)}</div>
          <div class="total-num">إجمالي المدفوع: ${UI.formatCurrency(sumPaid)}</div>
        </div>
      </div>
    `;
    UI.printHtmlDocument('سجل فواتير الموردين', html, `سجل_فواتير_الموردين_${UI.getTodayDate()}`);
  },

  async archiveGlobalRegister() {
    const activeRecords = await getActiveSupplierPurchases();
    if (activeRecords.length === 0) {
      UI.showToast('لا توجد فواتير موردين حالية لترحيلها إلى الأرشيف', 'warning');
      return;
    }

    const confirmed = await UI.confirmAction({
      title: 'ترحيل سجل فواتير الموردين للأرشيف',
      message: `هل أنت متأكد من ترحيل جميع فواتير ومعاملات الموردين الحالية (${UI.formatNumber(activeRecords.length)} معاملة) إلى الأرشيف؟ (لن تتأثر أرصدة الموردين أو الخزينة أو المخزون)`,
      confirmText: 'نعم، ترحيل إلى الأرشيف',
      cancelText: 'إلغاء',
      isDanger: false,
    });
    if (!confirmed) return;

    const btn = document.getElementById('archiveSupplierRegBtn');
    try {
      UI.setButtonLoading(btn, true);
      const batch = await archiveSuppliersBatch(null);
      UI.showToast(`تم ترحيل ${UI.formatNumber(batch.recordsCount)} معاملة موردين إلى دفعة الأرشيف #${batch.batchNumber} بنجاح`, 'success');
      await this.refreshActiveViews();
    } catch (err) {
      UI.showToast(err.message || 'تعذر ترحيل سجل الموردين للأرشيف', 'error');
    } finally {
      UI.setButtonLoading(btn, false);
    }
  },

  async archiveCurrentSupplierLedger() {
    if (!this.currentSupplierId) return;
    const activeRecords = await getActiveSupplierPurchases(this.currentSupplierId);
    if (activeRecords.length === 0) {
      UI.showToast('لا توجد معاملات حالية لهذا المورد لترحيلها إلى الأرشيف', 'warning');
      return;
    }

    const supName = (this._detailReportCache && this._detailReportCache.supplier && this._detailReportCache.supplier.name) || 'هذا المورد';
    const confirmed = await UI.confirmAction({
      title: `ترحيل معاملات المورد: ${supName}`,
      message: `هل أنت متأكد من ترحيل معاملات "${supName}" الحالية (${UI.formatNumber(activeRecords.length)} معاملة) إلى الأرشيف؟ (لن يتأثر صافي الرصيد المستحق للمورد نهائياً)`,
      confirmText: 'نعم، ترحيل إلى الأرشيف',
      cancelText: 'إلغاء',
      isDanger: false,
    });
    if (!confirmed) return;

    const btn = document.getElementById('archiveSupLedgerBtn');
    try {
      UI.setButtonLoading(btn, true);
      const batch = await archiveSuppliersBatch(this.currentSupplierId);
      UI.showToast(`تم ترحيل ${UI.formatNumber(batch.recordsCount)} معاملة إلى دفعة الأرشيف #${batch.batchNumber} دون المساس بالرصيد`, 'success');
      await this.refreshActiveViews();
    } catch (err) {
      UI.showToast(err.message || 'تعذر ترحيل دفتر المورد للأرشيف', 'error');
    } finally {
      UI.setButtonLoading(btn, false);
    }
  },
};
