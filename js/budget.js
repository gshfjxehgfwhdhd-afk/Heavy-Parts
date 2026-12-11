/**
 * ==========================================================================
 * Store Budget & Profit Dashboard Controller (ميزانية المحل والأرباح)
 * حساب المركز المالي الحالي (رأس المال) وصافي الأرباح بدقة محاسبية عالية
 * متاحة للمدير فقط
 * ==========================================================================
 */

const Budget = {
  periodPreset: 'month', // 'today' | 'week' | 'month' | 'all' | 'custom'
  dateFrom: '',
  dateTo: '',
  invoiceSearchQuery: '',
  _isSavingExpense: false,
  _lastReport: null,

  async init() {
    this.applyPresetDates('month', false);
    this.bindEvents();
  },

  bindEvents() {
    const expForm = document.getElementById('budgetExpenseForm');
    if (expForm && !expForm.dataset.bound) {
      expForm.dataset.bound = 'true';
      expForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleAddExpense();
      });
    }

    const fromEl = document.getElementById('budgetDateFrom');
    const toEl = document.getElementById('budgetDateTo');
    [fromEl, toEl].forEach((el) => {
      if (el && !el.dataset.bound) {
        el.dataset.bound = 'true';
        el.addEventListener('change', () => {
          this.periodPreset = 'custom';
          this.dateFrom = fromEl ? fromEl.value : '';
          this.dateTo = toEl ? toEl.value : '';
          this.updatePresetButtonsUI();
          this.render();
        });
      }
    });

    const invSearchEl = document.getElementById('budgetInvoicesSearchInput');
    if (invSearchEl && !invSearchEl.dataset.bound) {
      invSearchEl.dataset.bound = 'true';
      invSearchEl.addEventListener('input', (e) => {
        this.invoiceSearchQuery = (e.target.value || '').trim();
        if (this._lastReport) this.renderProfitInvoicesTable(this._lastReport);
      });
    }
  },

  getWeekStartDateStr() {
    // بداية الأسبوع التجاري (السبت) حتى اليوم
    const now = new Date();
    const day = now.getDay(); // 0=الأحد .. 6=السبت
    const diffToSaturday = (day + 1) % 7;
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToSaturday);
    const y = start.getFullYear();
    const m = String(start.getMonth() + 1).padStart(2, '0');
    const d = String(start.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  },

  getMonthStartDateStr() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    return `${y}-${m}-01`;
  },

  applyPresetDates(preset, shouldRender = true) {
    this.periodPreset = preset || 'month';
    const today = UI.getTodayDate();

    if (this.periodPreset === 'today') {
      this.dateFrom = today;
      this.dateTo = today;
    } else if (this.periodPreset === 'week') {
      this.dateFrom = this.getWeekStartDateStr();
      this.dateTo = today;
    } else if (this.periodPreset === 'month') {
      this.dateFrom = this.getMonthStartDateStr();
      this.dateTo = today;
    } else if (this.periodPreset === 'all') {
      this.dateFrom = '';
      this.dateTo = '';
    }

    const fromEl = document.getElementById('budgetDateFrom');
    const toEl = document.getElementById('budgetDateTo');
    if (fromEl) fromEl.value = this.dateFrom;
    if (toEl) toEl.value = this.dateTo;

    this.updatePresetButtonsUI();
    if (shouldRender) this.render();
  },

  setPeriodPreset(preset) {
    this.applyPresetDates(preset, true);
  },

  updatePresetButtonsUI() {
    document.querySelectorAll('#budgetPeriodPresets .filter-chip').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.preset === this.periodPreset);
    });
  },

  setQuickExpenseCategory(catName, defaultTitle = '') {
    const catEl = document.getElementById('budgetExpCategory');
    const titleEl = document.getElementById('budgetExpTitle');
    if (catEl) catEl.value = catName;
    if (titleEl && !titleEl.value.trim() && defaultTitle) {
      titleEl.value = defaultTitle;
    }
    const amtEl = document.getElementById('budgetExpAmount');
    if (amtEl) amtEl.focus();
  },

  getActivePeriodLabel() {
    if (this.periodPreset === 'today') return `اليوم (${UI.formatDate(this.dateFrom)})`;
    if (this.periodPreset === 'week') return `هذا الأسبوع (${UI.formatDate(this.dateFrom)} إلى ${UI.formatDate(this.dateTo)})`;
    if (this.periodPreset === 'month') return `هذا الشهر (${UI.formatDate(this.dateFrom)} إلى ${UI.formatDate(this.dateTo)})`;
    if (!this.dateFrom && !this.dateTo) return 'كافة الفترات الزمنية';
    const fromTxt = this.dateFrom ? UI.formatDate(this.dateFrom) : 'البداية';
    const toTxt = this.dateTo ? UI.formatDate(this.dateTo) : 'اليوم';
    return `من ${fromTxt} إلى ${toTxt}`;
  },

  async render() {
    if (!Auth.isManager()) return;

    try {
      const expDateEl = document.getElementById('budgetExpDate');
      if (expDateEl && !expDateEl.value) expDateEl.value = UI.getTodayDate();

      const report = await getStoreBudgetAndProfitReport({
        dateFrom: this.dateFrom,
        dateTo: this.dateTo,
      });
      this._lastReport = report;

      const labelEl = document.getElementById('budgetActivePeriodLabel');
      if (labelEl) {
        labelEl.textContent = `نطاق الاحتساب: ${this.getActivePeriodLabel()}`;
      }

      this.renderBalanceSheetCards(report.balanceSheet);
      this.renderProfitSummary(report.profitAndLoss);
      this.renderExpensesSection(report);
      this.renderProfitInvoicesTable(report);
    } catch (err) {
      console.error('Error rendering Store Budget & Profit Dashboard:', err);
      UI.showToast('حدث خطأ أثناء احتساب ميزانية المحل والأرباح', 'error');
    }
  },

  renderBalanceSheetCards(bs) {
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    const tb = bs.treasuryBalances || {};
    setVal('budgetInventoryCostValue', UI.formatCurrency(bs.inventoryCostValue));
    setVal(
      'budgetInventorySub',
      `${UI.formatNumber(bs.inventoryItemsCount)} صنف · ${UI.formatNumber(bs.inventoryTotalPieces)} قطعة (بسعر البيع: ${UI.formatCurrency(bs.inventorySellValue)})`
    );

    setVal('budgetTotalLiquidity', UI.formatCurrency(bs.totalLiquidity));
    setVal(
      'budgetLiquiditySub',
      `كاش: ${UI.formatCurrency(tb.cash || 0)} · فودافون كاش: ${UI.formatCurrency(tb.vodafone_cash || 0)} · إنستا باي: ${UI.formatCurrency(tb.instapay || 0)}`
    );

    setVal('budgetMarketReceivables', UI.formatCurrency(bs.marketReceivables));
    setVal(
      'budgetMarketReceivablesSub',
      `مستحق لدى ${UI.formatNumber(bs.activeDebtorsCount)} عميل شَكك نشط`
    );

    setVal('budgetTotalCapital', UI.formatCurrency(bs.totalStoreCapital));
    setVal(
      'budgetCapitalFormulaLine',
      `البضاعة (${UI.formatCurrency(bs.inventoryCostValue)}) + السيولة (${UI.formatCurrency(bs.totalLiquidity)}) + الشكك (${UI.formatCurrency(bs.marketReceivables)})`
    );

    const supNoteEl = document.getElementById('budgetCapitalAuditNote');
    if (supNoteEl) {
      supNoteEl.innerHTML =
        bs.supplierDebt > 0
          ? `صافي المركز المالي بعد خصم مديونية الموردين (${UI.formatCurrency(bs.supplierDebt)}): <strong class="tabular-num" style="color: ${bs.netCapitalAfterSuppliers >= 0 ? 'var(--primary)' : 'var(--danger)'};">${UI.formatCurrency(bs.netCapitalAfterSuppliers)}</strong>`
          : `لا توجد مديونيات مستحقة للموردين حالياً · إجمالي رأس مال المحل يطابق الأصول بالكامل.`;
    }
  },

  renderProfitSummary(pl) {
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setVal('budgetTotalSales', UI.formatCurrency(pl.totalSales));
    setVal(
      'budgetSalesSub',
      `كاش ومحافظ: ${UI.formatCurrency(pl.directSalesTotal)} · شكك: ${UI.formatCurrency(pl.shekekSalesTotal)}`
    );

    setVal('budgetTotalCogs', UI.formatCurrency(pl.totalCogs));
    setVal(
      'budgetCogsSub',
      `محسوبة من سعر الشراء المسجل وقت الفاتورة (${UI.formatNumber(pl.totalInvoicesCount)} فاتورة)`
    );

    const grossEl = document.getElementById('budgetGrossProfit');
    if (grossEl) {
      grossEl.textContent = UI.formatCurrency(pl.grossProfit);
      grossEl.style.color = pl.grossProfit >= 0 ? 'var(--success)' : 'var(--danger)';
    }
    setVal('budgetGrossSub', `المبيعات − التكلفة · هامش الربح: ${pl.grossMarginPct}%`);

    setVal('budgetTotalExpenses', UI.formatCurrency(pl.totalExpenses));
    setVal(
      'budgetExpensesSub',
      pl.otherRevenues > 0
        ? `مصروفات يومية مسجلة (وإيرادات أخرى: ${UI.formatCurrency(pl.otherRevenues)})`
        : 'مصروفات المحل اليومية (إيجار، كهرباء، رواتب، أكياس...)'
    );

    const netEl = document.getElementById('budgetNetProfit');
    if (netEl) {
      netEl.textContent = UI.formatCurrency(pl.netProfit);
      netEl.style.color = pl.netProfit >= 0 ? 'var(--success)' : 'var(--danger)';
    }
    setVal('budgetNetSub', `مجمل الربح − المصروفات · صافي الهامش: ${pl.netMarginPct}%`);

    const eqEl = document.getElementById('budgetProfitFormulaDisplay');
    if (eqEl) {
      eqEl.innerHTML = `
        <span class="eq-part eq-plus">المبيعات ${UI.formatCurrency(pl.totalSales)}</span>
        <span class="eq-op">−</span>
        <span class="eq-part eq-minus">التكلفة ${UI.formatCurrency(pl.totalCogs)}</span>
        <span class="eq-op">=</span>
        <span class="eq-part">مجمل الربح ${UI.formatCurrency(pl.grossProfit)}</span>
        <span class="eq-op">−</span>
        <span class="eq-part eq-minus">المصروفات ${UI.formatCurrency(pl.totalExpenses)}</span>
        <span class="eq-op">=</span>
        <span class="eq-result tabular-num" style="color: ${pl.netProfit >= 0 ? '#10b981' : '#f87171'};">صافي الربح ${UI.formatCurrency(pl.netProfit)}</span>
      `;
    }

    const auditBar = document.getElementById('budgetIntegrityAuditBar');
    if (auditBar) {
      auditBar.innerHTML = `
        <span>الفواتير المشمولة: <strong class="tabular-num">${UI.formatNumber(pl.totalInvoicesCount)}</strong> (نشطة: ${UI.formatNumber(pl.activeInvoicesCount)} · مؤرشفة: ${UI.formatNumber(pl.archivedInvoicesCount)} بقيمة ${UI.formatCurrency(pl.archivedSalesTotal)})</span>
        <span>·</span>
        <span>التحويلات الداخلية بين الخزائن: <strong class="tabular-num">${UI.formatNumber(pl.internalTransfersCount)}</strong> حركة (${UI.formatCurrency(pl.internalTransfersVolume)}) — محايدة لا تدخل في الربح أو المصروف</span>
      `;
    }
  },

  renderExpensesSection(report) {
    const tbody = document.getElementById('budgetExpensesTableBody');
    const summaryEl = document.getElementById('budgetExpensesBreakdownStrip');
    const hintEl = document.getElementById('budgetExpensesActiveHint');
    const archBtn = document.getElementById('archiveBudgetExpensesBtn');
    if (!tbody) return;

    const allRows = report.expenseRows || [];
    const rows = allRows.filter((e) => !e.isArchived);
    const archivedCount = allRows.length - rows.length;
    const byCat = report.expenseByCategory || {};

    if (hintEl) {
      hintEl.textContent = archivedCount > 0
        ? `المصروفات النشطة: ${UI.formatNumber(rows.length)} · (${UI.formatNumber(archivedCount)} مصروف في الأرشيف محسوب ضمن صافي الربح)`
        : `سجل المصروفات اليومية النشطة (${UI.formatNumber(rows.length)})`;
    }
    if (archBtn) {
      archBtn.disabled = rows.length === 0;
    }

    if (summaryEl) {
      const catEntries = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
      if (catEntries.length === 0) {
        summaryEl.innerHTML = `<span style="color: var(--text-muted); font-size: 0.85rem;">لا توجد مصروفات مسجلة في هذه الفترة الزمنية.</span>`;
      } else {
        summaryEl.innerHTML = catEntries
          .map(
            ([cat, amt]) =>
              `<span class="budget-cat-summary-item">${UI.escapeHtml(cat)}: <strong class="tabular-num" style="color: var(--danger);">${UI.formatCurrency(amt)}</strong></span>`
          )
          .join(' <span style="color: var(--border-medium);">·</span> ');
      }
    }

    if (rows.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; padding: 24px; color: var(--text-muted);">
            ${archivedCount > 0
              ? 'تم ترحيل مصروفات هذه الفترة إلى الأرشيف (محسوبة بالكامل ضمن صافي الربح أعلاه).'
              : 'لا توجد مصروفات مسجلة خلال هذه الفترة. استخدم النموذج أعلاه لتسجيل الإيجار أو الكهرباء أو الرواتب وخصمها من الخزنة مباشرة.'}
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = rows
      .map((item, idx) => {
        const tMeta = getTreasuryAccountMeta(item.treasuryId || 'cash');
        return `
          <tr>
            <td class="tabular-num" style="font-weight: 700; color: var(--text-muted);">${idx + 1}</td>
            <td style="font-weight: 800; color: var(--text-primary);">${UI.escapeHtml(item.title)}</td>
            <td style="color: var(--text-secondary); font-weight: 600;">${UI.escapeHtml(item.category || 'مصروفات يومية')}</td>
            <td>
              <span class="treasury-pill treasury-pill-${tMeta.id}">${tMeta.icon} ${UI.escapeHtml(tMeta.shortName)}</span>
            </td>
            <td class="tabular-num">${UI.formatDate(item.date)}</td>
            <td class="table-amount tabular-num" style="color: var(--danger); font-weight: 800;">
              - ${UI.formatCurrency(item.amount)}
            </td>
            <td>
              <button type="button" class="btn btn-danger btn-sm" onclick="Budget.deleteExpensePrompt(${item.id})" title="حذف المصروف وإعادة المبلغ للخزنة">🗑️</button>
            </td>
          </tr>
        `;
      })
      .join('');
  },

  renderProfitInvoicesTable(report) {
    const tbody = document.getElementById('budgetProfitInvoicesBody');
    const countEl = document.getElementById('budgetProfitInvoicesCount');
    if (!tbody) return;

    let rows = [...(report.profitInvoices || [])];
    if (this.invoiceSearchQuery) {
      const q = UI.normalizeText(this.invoiceSearchQuery);
      rows = rows.filter(
        (r) =>
          UI.normalizeText(r.ref).includes(q) ||
          UI.normalizeText(r.customerName).includes(q) ||
          UI.normalizeText(r.itemsSummary).includes(q) ||
          UI.normalizeText(r.paymentLabel).includes(q) ||
          UI.normalizeText(r.source).includes(q)
      );
    }

    if (countEl) {
      countEl.textContent = `${UI.formatNumber(rows.length)} فاتورة (نشطة + مؤرشفة)`;
    }

    if (rows.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; padding: 26px; color: var(--text-muted);">
            لا توجد فواتير مبيعات مطابقة في هذه الفترة.
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = rows
      .slice(0, 120)
      .map((r, idx) => {
        const profitColor = r.profit >= 0 ? 'var(--success)' : 'var(--danger)';
        const marginPct = r.saleAmount > 0 ? Math.round((r.profit / r.saleAmount) * 1000) / 10 : 0;
        const statusTag = r.isArchived ? '📦 مؤرشف' : r.source;
        return `
          <tr>
            <td class="tabular-num" style="font-weight: 700; color: var(--text-muted);">${idx + 1}</td>
            <td>
              <div class="tabular-num" style="font-weight: 800;">${UI.escapeHtml(r.ref)}</div>
              <div style="font-size: 0.76rem; color: var(--text-muted);">${UI.escapeHtml(statusTag)} · ${UI.escapeHtml(r.paymentLabel)}</div>
            </td>
            <td>
              <div style="font-weight: 700;">${UI.escapeHtml(r.customerName)}</div>
              <div style="font-size: 0.76rem; color: var(--text-muted); max-width: 280px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;" title="${UI.escapeHtml(r.itemsSummary)}">${UI.escapeHtml(r.itemsSummary || '-')}</div>
            </td>
            <td class="tabular-num">${UI.formatDate(r.date)}</td>
            <td class="table-amount tabular-num" style="color: var(--primary);">${UI.formatCurrency(r.saleAmount)}</td>
            <td class="table-amount tabular-num" style="color: var(--text-secondary);">${UI.formatCurrency(r.costSnapshot)}</td>
            <td class="table-amount tabular-num" style="color: ${profitColor}; font-weight: 900;">
              <div>${r.profit >= 0 ? '+' : ''}${UI.formatCurrency(r.profit)}</div>
              <div style="font-size: 0.74rem; color: var(--text-muted); font-weight: 700;">هامش: ${marginPct}%</div>
            </td>
          </tr>
        `;
      })
      .join('');
  },

  async handleAddExpense() {
    if (this._isSavingExpense) return;
    if (!Auth.isManager()) {
      UI.showToast('هذه الصلاحية للمدير فقط', 'error');
      return;
    }

    const titleEl = document.getElementById('budgetExpTitle');
    const catEl = document.getElementById('budgetExpCategory');
    const amountEl = document.getElementById('budgetExpAmount');
    const treasuryEl = document.getElementById('budgetExpTreasuryId');
    const dateEl = document.getElementById('budgetExpDate');
    const submitBtn = document.getElementById('budgetExpSubmitBtn');

    const title = (titleEl ? titleEl.value : '').trim();
    const category = (catEl ? catEl.value : '').trim() || 'مصروفات يومية';
    const amount = UI.parseNumber(amountEl ? amountEl.value : 0);
    const treasuryId = normalizeTreasuryId(treasuryEl ? treasuryEl.value : 'cash');
    const tMeta = getTreasuryAccountMeta(treasuryId);
    const date = (dateEl && dateEl.value) ? dateEl.value : UI.getTodayDate();

    if (!title) {
      UI.showToast('يرجى إدخال بيان المصروف (مثال: إيجار المحل أو فاتورة كهرباء)', 'error');
      if (titleEl) titleEl.focus();
      return;
    }

    if (amount <= 0) {
      UI.showToast('يرجى إدخال مبلغ المصروف بشكل صحيح', 'error');
      if (amountEl) amountEl.focus();
      return;
    }

    this._isSavingExpense = true;
    UI.setButtonLoading(submitBtn, true);
    try {
      await addFinancialEntry({
        entryType: 'expense',
        title,
        category,
        amount,
        treasuryId,
        date,
        notes: `صرف من ${tMeta.shortName}`,
      });

      if (titleEl) titleEl.value = '';
      if (amountEl) amountEl.value = '';
      UI.showToast(`تم تسجيل المصروف (${UI.formatCurrency(amount)}) وخصمه من ${tMeta.shortName}`, 'success');

      await this.render();
      if (typeof Dashboard !== 'undefined') await Dashboard.render();
      if (typeof Treasuries !== 'undefined') await Treasuries.render();
      if (typeof Reports !== 'undefined') await Reports.render();
    } catch (err) {
      console.error('Error adding budget expense:', err);
      UI.showToast('تعذر حفظ المصروف', 'error');
    } finally {
      UI.setButtonLoading(submitBtn, false);
      this._isSavingExpense = false;
    }
  },

  async deleteExpensePrompt(id) {
    const confirmed = await UI.confirmAction({
      title: 'حذف المصروف',
      message: 'هل تريد حذف هذا المصروف؟ سيتم إعادة قيمته تلقائياً إلى الخزنة / المحفظة التي خرج منها وتحديث صافي الربح.',
      confirmText: 'نعم، حذف المصروف',
      cancelText: 'إلغاء',
      isDanger: true,
    });
    if (!confirmed) return;

    await deleteFinancialEntry(id);
    UI.showToast('تم حذف المصروف وإرجاع المبلغ للخزنة', 'success');

    await this.render();
    if (typeof Dashboard !== 'undefined') await Dashboard.render();
    if (typeof Treasuries !== 'undefined') await Treasuries.render();
    if (typeof Reports !== 'undefined') await Reports.render();
  },

  async archiveExpensesRegister() {
    const allEntries = await getAllFinancialEntries();
    const activeExpenses = allEntries.filter((f) => !f.isArchived && f.entryType !== 'revenue');
    if (activeExpenses.length === 0) {
      UI.showToast('لا توجد مصروفات حالية لترحيلها إلى الأرشيف', 'warning');
      return;
    }

    const confirmed = await UI.confirmAction({
      title: 'ترحيل المصروفات اليومية للأرشيف',
      message: `هل أنت متأكد من ترحيل جميع المصروفات النشطة (${UI.formatNumber(activeExpenses.length)} مصروف) إلى الأرشيف؟ (لن تتأثر الخزائن أو حسابات صافي الربح نهائياً)`,
      confirmText: 'نعم، ترحيل إلى الأرشيف',
      cancelText: 'إلغاء',
      isDanger: false,
    });
    if (!confirmed) return;

    const btn = document.getElementById('archiveBudgetExpensesBtn');
    try {
      UI.setButtonLoading(btn, true);
      const batch = await archiveFinancialEntriesBatch('expense');
      UI.showToast(`تم ترحيل ${UI.formatNumber(batch.recordsCount)} مصروف إلى دفعة الأرشيف #${batch.batchNumber} دون تغيير صافي الربح`, 'success');
      await this.render();
      if (typeof Reports !== 'undefined') await Reports.render();
      if (typeof Archive !== 'undefined') await Archive.render();
    } catch (err) {
      UI.showToast(err.message || 'تعذر ترحيل المصروفات للأرشيف', 'error');
    } finally {
      UI.setButtonLoading(btn, false);
    }
  },

  async downloadBudgetReportHtml() {
    const report = await getStoreBudgetAndProfitReport({
      dateFrom: this.dateFrom,
      dateTo: this.dateTo,
    });
    const bs = report.balanceSheet;
    const pl = report.profitAndLoss;
    const tb = bs.treasuryBalances || {};
    const periodLabel = this.getActivePeriodLabel();
    const storeName = (Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts';

    const expenseRowsHtml = (report.expenseRows || [])
      .map((ex, idx) => {
        const tMeta = getTreasuryAccountMeta(ex.treasuryId);
        return `
          <tr>
            <td style="text-align: center;">${idx + 1}</td>
            <td style="font-weight: 700;">${UI.escapeHtml(ex.title)}</td>
            <td>${UI.escapeHtml(ex.category || '-')}</td>
            <td>${UI.escapeHtml(tMeta.shortName)}</td>
            <td style="text-align: center;">${UI.formatDate(ex.date)}</td>
            <td style="color: #b91c1c; font-weight: 800;">- ${UI.formatCurrency(ex.amount)}</td>
          </tr>
        `;
      })
      .join('');

    const html = `
      <div class="printable-sheet">
        <div class="statement-header">
          <div class="statement-title-group">
            <h2>${UI.escapeHtml(storeName)}</h2>
            <p>تقرير ميزانية المحل والمركز المالي وصافي الأرباح</p>
          </div>
          <div class="statement-badge">
            <div><strong>الفترة:</strong> ${UI.escapeHtml(periodLabel)}</div>
            <div><strong>تاريخ الإصدار:</strong> ${UI.formatDate(UI.getTodayDate())}</div>
          </div>
        </div>

        <h3 style="margin-bottom: 10px; font-size: 15px;">أولاً: ميزانية المحل والمركز المالي الحالي (رأس المال)</h3>
        <table class="statement-table">
          <thead>
            <tr>
              <th>بند المركز المالي</th>
              <th>التفاصيل</th>
              <th>القيمة</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="font-weight: 800;">1. قيمة البضاعة في المخزن</td>
              <td>${UI.formatNumber(bs.inventoryItemsCount)} صنف · ${UI.formatNumber(bs.inventoryTotalPieces)} قطعة (بسعر الشراء)</td>
              <td style="font-weight: 800;">${UI.formatCurrency(bs.inventoryCostValue)}</td>
            </tr>
            <tr>
              <td style="font-weight: 800;">2. إجمالي السيولة المتاحة</td>
              <td>كاش: ${UI.formatCurrency(tb.cash || 0)} · فودافون كاش: ${UI.formatCurrency(tb.vodafone_cash || 0)} · إنستا باي: ${UI.formatCurrency(tb.instapay || 0)}</td>
              <td style="font-weight: 800;">${UI.formatCurrency(bs.totalLiquidity)}</td>
            </tr>
            <tr>
              <td style="font-weight: 800;">3. إجمالي فلوس السوق (الشكك)</td>
              <td>مستحقات عند ${UI.formatNumber(bs.activeDebtorsCount)} عميل</td>
              <td style="font-weight: 800;">${UI.formatCurrency(bs.marketReceivables)}</td>
            </tr>
          </tbody>
        </table>

        <div class="statement-total-bar">
          <div class="total-title">4. إجمالي رأس مال المحل الحالي (البضاعة + السيولة + الشكك)</div>
          <div class="total-num">${UI.formatCurrency(bs.totalStoreCapital)}</div>
        </div>

        <h3 style="margin-bottom: 10px; font-size: 15px;">ثانياً: حساب الأرباح والمصروفات (${UI.escapeHtml(periodLabel)})</h3>
        <table class="statement-table">
          <thead>
            <tr>
              <th>البند المحاسبي</th>
              <th>البيان</th>
              <th>القيمة</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td style="font-weight: 800;">إجمالي المبيعات</td>
              <td>كاش ومحافظ: ${UI.formatCurrency(pl.directSalesTotal)} · شكك: ${UI.formatCurrency(pl.shekekSalesTotal)} (${UI.formatNumber(pl.totalInvoicesCount)} فاتورة شاملة الأرشيف)</td>
              <td style="font-weight: 800; color: #1d4ed8;">${UI.formatCurrency(pl.totalSales)}</td>
            </tr>
            <tr>
              <td style="font-weight: 800;">(−) تكلفة البضاعة المباعة (COGS)</td>
              <td>محسوبة وفق سعر الشراء الأصلي المحفوظ وقت إنشاء كل فاتورة</td>
              <td style="font-weight: 800; color: #b91c1c;">- ${UI.formatCurrency(pl.totalCogs)}</td>
            </tr>
            <tr style="background: #f0fdf4; font-weight: 800;">
              <td>(=) مجمل الربح (Gross Profit)</td>
              <td>إجمالي المبيعات − تكلفة البضاعة المباعة (هامش ${pl.grossMarginPct}%)</td>
              <td style="color: #059669;">${UI.formatCurrency(pl.grossProfit)}</td>
            </tr>
            <tr>
              <td style="font-weight: 800;">(−) إجمالي المصروفات اليومية</td>
              <td>${UI.formatNumber((report.expenseRows || []).length)} مصروف مسجل (بدون احتساب التحويلات الداخلية)</td>
              <td style="font-weight: 800; color: #b91c1c;">- ${UI.formatCurrency(pl.totalExpenses)}</td>
            </tr>
          </tbody>
        </table>

        <div class="statement-total-bar" style="background: ${pl.netProfit >= 0 ? '#065f46' : '#991b1b'};">
          <div class="total-title">صافي الربح النهائي للفترة (مجمل الربح − المصروفات)</div>
          <div class="total-num" style="color: #fff;">${UI.formatCurrency(pl.netProfit)}</div>
        </div>

        ${
          expenseRowsHtml
            ? `
          <h3 style="margin-bottom: 10px; font-size: 15px;">تفاصيل المصروفات المسجلة</h3>
          <table class="statement-table">
            <thead>
              <tr>
                <th style="width: 45px; text-align: center;">#</th>
                <th>البيان</th>
                <th>التصنيف</th>
                <th>الخزنة / المحفظة</th>
                <th style="text-align: center;">التاريخ</th>
                <th>المبلغ</th>
              </tr>
            </thead>
            <tbody>${expenseRowsHtml}</tbody>
          </table>
        `
            : ''
        }
      </div>
    `;

    const fileName = `ميزانية_المحل_والأرباح_${UI.getTodayDate()}.html`;
    UI.openDocumentPreviewModal(`ميزانية المحل والأرباح - ${periodLabel}`, html, fileName);
  },

  async downloadBudgetReportExcel() {
    const report = await getStoreBudgetAndProfitReport({
      dateFrom: this.dateFrom,
      dateTo: this.dateTo,
    });
    const bs = report.balanceSheet;
    const pl = report.profitAndLoss;
    const tb = bs.treasuryBalances || {};
    const periodLabel = this.getActivePeriodLabel();
    const storeName = (Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts';

    const expRows = (report.expenseRows || [])
      .map((ex, idx) => {
        const tMeta = getTreasuryAccountMeta(ex.treasuryId);
        return `
          <tr>
            <td>${idx + 1}</td>
            <td>${UI.escapeHtml(ex.title)}</td>
            <td>${UI.escapeHtml(ex.category || '-')}</td>
            <td>${UI.escapeHtml(tMeta.shortName)}</td>
            <td>${UI.formatDate(ex.date)}</td>
            <td>${Number(ex.amount) || 0}</td>
          </tr>
        `;
      })
      .join('');

    const invRows = (report.profitInvoices || [])
      .map(
        (r, idx) => `
        <tr>
          <td>${idx + 1}</td>
          <td>${UI.escapeHtml(r.ref)}</td>
          <td>${UI.escapeHtml(r.isArchived ? 'مؤرشف' : r.source)}</td>
          <td>${UI.escapeHtml(r.customerName)}</td>
          <td>${UI.escapeHtml(r.paymentLabel)}</td>
          <td>${UI.formatDate(r.date)}</td>
          <td>${Number(r.saleAmount) || 0}</td>
          <td>${Number(r.costSnapshot) || 0}</td>
          <td>${Number(r.profit) || 0}</td>
        </tr>
      `
      )
      .join('');

    const excelHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" lang="ar" dir="rtl">
      <head><meta charset="UTF-8"></head>
      <body dir="rtl">
        <h3>${UI.escapeHtml(storeName)} - ميزانية المحل والأرباح (${UI.escapeHtml(periodLabel)})</h3>
        <h4>المركز المالي الحالي (رأس المال)</h4>
        <table border="1">
          <tr><th>البند</th><th>القيمة (ج.م)</th></tr>
          <tr><td>قيمة البضاعة في المخزن (بسعر الشراء)</td><td>${bs.inventoryCostValue}</td></tr>
          <tr><td>رصيد الخزنة الرئيسية (كاش)</td><td>${tb.cash || 0}</td></tr>
          <tr><td>رصيد فودافون كاش</td><td>${tb.vodafone_cash || 0}</td></tr>
          <tr><td>رصيد إنستا باي</td><td>${tb.instapay || 0}</td></tr>
          <tr><td>إجمالي السيولة المتاحة</td><td>${bs.totalLiquidity}</td></tr>
          <tr><td>إجمالي فلوس السوق (الشكك)</td><td>${bs.marketReceivables}</td></tr>
          <tr><td><b>إجمالي رأس مال المحل الحالي</b></td><td><b>${bs.totalStoreCapital}</b></td></tr>
        </table>
        <br>
        <h4>قائمة الأرباح والمصروفات</h4>
        <table border="1">
          <tr><th>البند</th><th>القيمة (ج.م)</th></tr>
          <tr><td>إجمالي المبيعات (شامل الكاش والمحافظ والشكك والمؤرشف)</td><td>${pl.totalSales}</td></tr>
          <tr><td>تكلفة البضاعة المباعة (COGS)</td><td>${pl.totalCogs}</td></tr>
          <tr><td>مجمل الربح (Gross Profit)</td><td>${pl.grossProfit}</td></tr>
          <tr><td>إجمالي المصروفات</td><td>${pl.totalExpenses}</td></tr>
          <tr><td><b>صافي الربح النهائي (Net Profit)</b></td><td><b>${pl.netProfit}</b></td></tr>
        </table>
        <br>
        <h4>تفاصيل المصروفات</h4>
        <table border="1">
          <tr><th>#</th><th>البيان</th><th>التصنيف</th><th>الخزنة / المحفظة</th><th>التاريخ</th><th>المبلغ</th></tr>
          ${expRows}
        </table>
        <br>
        <h4>تحليل ربحية الفواتير</h4>
        <table border="1">
          <tr><th>#</th><th>رقم المرجع</th><th>الحالة</th><th>العميل</th><th>الدفع</th><th>التاريخ</th><th>قيمة البيع</th><th>التكلفة المحفوظة</th><th>الربح</th></tr>
          ${invRows}
        </table>
      </body>
      </html>
    `;

    const fileName = `ميزانية_المحل_والأرباح_${UI.getTodayDate()}.xls`;
    UI.downloadBlobFile(fileName, '\uFEFF' + excelHtml, 'application/vnd.ms-excel;charset=utf-8');
    UI.showToast('تم تنزيل ملف Excel لميزانية المحل والأرباح بنجاح', 'success');
  },

  async shareBudgetWhatsApp() {
    const report = await getStoreBudgetAndProfitReport({
      dateFrom: this.dateFrom,
      dateTo: this.dateTo,
    });
    const bs = report.balanceSheet;
    const pl = report.profitAndLoss;
    const tb = bs.treasuryBalances || {};
    const storeName = (Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts';

    const lines = [
      `*💼 ميزانية المحل والأرباح - ${storeName}*`,
      `📅 *الفترة:* ${this.getActivePeriodLabel()}`,
      `────────────────────`,
      `*🏦 المركز المالي الحالي (رأس المال):*`,
      `• قيمة البضاعة بالمخزن: ${UI.formatCurrency(bs.inventoryCostValue)}`,
      `• السيولة المتاحة: ${UI.formatCurrency(bs.totalLiquidity)} (كاش ${UI.formatCurrency(tb.cash || 0)} | فودافون ${UI.formatCurrency(tb.vodafone_cash || 0)} | إنستا ${UI.formatCurrency(tb.instapay || 0)})`,
      `• فلوس السوق (الشكك): ${UI.formatCurrency(bs.marketReceivables)}`,
      `💰 *إجمالي رأس مال المحل:* *${UI.formatCurrency(bs.totalStoreCapital)}*`,
      `────────────────────`,
      `*📈 الأرباح والمصروفات للفترة:*`,
      `• إجمالي المبيعات: ${UI.formatCurrency(pl.totalSales)}`,
      `• تكلفة البضاعة (COGS): ${UI.formatCurrency(pl.totalCogs)}`,
      `• مجمل الربح: ${UI.formatCurrency(pl.grossProfit)} (${pl.grossMarginPct}%)`,
      `• إجمالي المصروفات: ${UI.formatCurrency(pl.totalExpenses)}`,
      `✅ *صافي الربح النهائي:* *${UI.formatCurrency(pl.netProfit)}*`,
    ];

    await UI.copyAndShareWhatsApp(lines.join('\n'));
  },
};
