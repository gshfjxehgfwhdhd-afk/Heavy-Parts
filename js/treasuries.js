/**
 * ==========================================================================
 * Multi-Treasury & E-Wallets Controller
 * إدارة الخزينة النقدية والمحافظ الإلكترونية (فودافون كاش + إنستا باي)
 * والتحويلات الداخلية وسجل الحركات للجرد اليومي
 * ==========================================================================
 */

const Treasuries = {
  selectedAccount: 'all', // 'all' | 'cash' | 'vodafone_cash' | 'instapay'
  selectedType: 'all',    // 'all' | 'sales' | 'collections' | 'transfers' | 'expenses_suppliers' | 'manual'
  dateFrom: '',
  dateTo: '',
  searchQuery: '',
  latestSummary: null,

  async init() {
    this.bindEvents();
  },

  bindEvents() {
    const transferForm = document.getElementById('internalTransferForm');
    if (transferForm && !transferForm.dataset.bound) {
      transferForm.dataset.bound = 'true';
      transferForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleTransferSubmit();
      });
    }

    const adjForm = document.getElementById('treasuryAdjustmentForm');
    if (adjForm && !adjForm.dataset.bound) {
      adjForm.dataset.bound = 'true';
      adjForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleAdjustmentSubmit();
      });
    }

    const searchInput = document.getElementById('treasurySearchInput');
    if (searchInput && !searchInput.dataset.bound) {
      searchInput.dataset.bound = 'true';
      let timer = null;
      searchInput.addEventListener('input', (e) => {
        clearTimeout(timer);
        timer = setTimeout(() => {
          this.searchQuery = e.target.value || '';
          this.render();
        }, 120);
      });
    }

    const fromInput = document.getElementById('treasuryDateFrom');
    const toInput = document.getElementById('treasuryDateTo');
    if (fromInput && !fromInput.dataset.bound) {
      fromInput.dataset.bound = 'true';
      fromInput.addEventListener('change', (e) => {
        this.dateFrom = e.target.value || '';
        this.updateQuickDateChips('');
        this.render();
      });
    }
    if (toInput && !toInput.dataset.bound) {
      toInput.dataset.bound = 'true';
      toInput.addEventListener('change', (e) => {
        this.dateTo = e.target.value || '';
        this.updateQuickDateChips('');
        this.render();
      });
    }

    ['trFromTreasuryId', 'trToTreasuryId', 'trAmount'].forEach((id) => {
      const el = document.getElementById(id);
      if (el && !el.dataset.boundPreview) {
        el.dataset.boundPreview = 'true';
        el.addEventListener('input', () => this.updateTransferPreview());
        el.addEventListener('change', () => this.updateTransferPreview());
      }
    });
  },

  setAccountFilter(accountId) {
    this.selectedAccount = accountId || 'all';
    document.querySelectorAll('#treasuryAccountTabs .filter-chip').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.account === this.selectedAccount);
    });
    this.render();
  },

  setTypeFilter(type) {
    this.selectedType = type || 'all';
    document.querySelectorAll('#treasuryTypeTabs .filter-chip').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.type === this.selectedType);
    });
    this.render();
  },

  setDatePreset(preset) {
    const today = UI.getTodayDate();
    const keys = UI.getMonthKeys();

    if (preset === 'today') {
      this.dateFrom = today;
      this.dateTo = today;
    } else if (preset === 'month') {
      this.dateFrom = `${keys.currentKey}-01`;
      this.dateTo = today;
    } else {
      this.dateFrom = '';
      this.dateTo = '';
    }

    const fromEl = document.getElementById('treasuryDateFrom');
    const toEl = document.getElementById('treasuryDateTo');
    if (fromEl) fromEl.value = this.dateFrom;
    if (toEl) toEl.value = this.dateTo;

    this.updateQuickDateChips(preset);
    this.render();
  },

  updateQuickDateChips(activePreset) {
    document.querySelectorAll('#treasuryDatePresets .filter-chip').forEach((btn) => {
      btn.classList.toggle('active', Boolean(activePreset) && btn.dataset.preset === activePreset);
    });
  },

  getMovementBadge(tx) {
    const map = {
      sale_in: { label: '🛒 مبيعات فورية', cls: 'tr-move-sale', bg: '#dcfce7', color: '#166534' },
      debt_collection: { label: '💵 تحصيل شكك', cls: 'tr-move-collect', bg: '#d1fae5', color: '#065f46' },
      transfer_in: { label: '📥 تحويل وارد', cls: 'tr-move-tr-in', bg: '#dbeafe', color: '#1e40af' },
      transfer_out: { label: '📤 تحويل صادر', cls: 'tr-move-tr-out', bg: '#fef3c7', color: '#92400e' },
      revenue_in: { label: '➕ إيراد إضافي', cls: 'tr-move-sale', bg: '#dcfce7', color: '#166534' },
      expense_out: { label: '➖ مصروف تشغيل', cls: 'tr-move-expense', bg: '#fee2e2', color: '#991b1b' },
      supplier_pay_out: { label: '📦 سداد لمورد', cls: 'tr-move-expense', bg: '#fee2e2', color: '#991b1b' },
      supplier_sale_in: { label: '🔄 تحصيل من مورد', cls: 'tr-move-sale', bg: '#dcfce7', color: '#166534' },
      opening_in: { label: '🏦 إيداع / افتتاحي', cls: 'tr-move-open', bg: '#e0e7ff', color: '#3730a3' },
      adjustment_out: { label: '📤 سحب / تسوية', cls: 'tr-move-adj', bg: '#ffedd5', color: '#9a3412' },
    };
    return map[tx.type] || { label: 'حركة مالية', cls: 'tr-move-default', bg: '#f1f5f9', color: '#334155' };
  },

  async render() {
    if (typeof Auth !== 'undefined' && !Auth.isManager()) return;

    try {
      const summary = await getTreasuryBalancesSummary({
        treasuryId: this.selectedAccount,
        type: this.selectedType,
        dateFrom: this.dateFrom,
        dateTo: this.dateTo,
        search: this.searchQuery,
      });

      this.latestSummary = summary;
      this.renderAccountCards(summary);
      this.renderAuditSummary(summary);
      this.renderLedgerTable(summary);

      document.querySelectorAll('#treasuryAccountTabs .filter-chip').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.account === this.selectedAccount);
      });
    } catch (err) {
      console.error('Error rendering treasuries:', err);
      UI.showToast('حدث خطأ أثناء تحميل بيانات الخزائن', 'error');
    }
  },

  renderAccountCards(summary) {
    const grid = document.getElementById('treasuryBalancesGrid');
    if (!grid) return;

    const { balances, totalLiquidity, accountStats } = summary;

    const cardsHtml = TREASURY_ACCOUNTS.map((acc) => {
      const bal = Number(balances[acc.id]) || 0;
      const st = accountStats[acc.id] || { inTotal: 0, outTotal: 0, transferIn: 0, transferOut: 0, txCount: 0 };
      const isSelected = this.selectedAccount === acc.id;
      const accentClass =
        acc.id === 'cash' ? 'stat-emerald' : acc.id === 'vodafone_cash' ? 'stat-amber' : 'stat-primary';

      return `
        <div class="stat-card ${accentClass} treasury-account-card ${isSelected ? 'selected' : ''}" onclick="Treasuries.setAccountFilter('${acc.id}')" style="cursor: pointer;">
          <div class="stat-card-header">
            <span class="stat-card-title">${UI.escapeHtml(acc.name)}</span>
            <span class="stat-card-icon">${acc.icon}</span>
          </div>
          <div class="stat-card-value tabular-num" style="color: ${bal >= 0 ? acc.color : 'var(--danger)'}; font-size: 1.7rem;">
            ${UI.formatCurrency(bal)}
          </div>
          <div class="stat-card-footer" style="flex-direction: column; align-items: stretch; gap: 6px;">
            <div style="display: flex; justify-content: space-between; font-size: 0.78rem;">
              <span>وارد: <strong style="color: var(--success);" class="tabular-num">${UI.formatCurrency(st.inTotal + st.transferIn)}</strong></span>
              <span>منصرف: <strong style="color: var(--danger);" class="tabular-num">${UI.formatCurrency(st.outTotal + st.transferOut)}</strong></span>
            </div>
            <div style="display: flex; gap: 6px; margin-top: 2px;">
              <button type="button" class="btn btn-secondary btn-sm" style="flex: 1; font-size: 0.76rem; padding: 5px 8px;" onclick="event.stopPropagation(); Treasuries.setAccountFilter('${acc.id}')">
                ${isSelected ? '✓ الحساب المحدد' : '📄 كشف الحساب'}
              </button>
              <button type="button" class="btn btn-primary btn-sm" style="font-size: 0.76rem; padding: 5px 8px;" onclick="event.stopPropagation(); Treasuries.openTransferModal('${acc.id}')">
                🔄 تحويل
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    const totalCardHtml = `
      <div class="stat-card stat-slate treasury-account-card ${this.selectedAccount === 'all' ? 'selected' : ''}" onclick="Treasuries.setAccountFilter('all')" style="cursor: pointer;">
        <div class="stat-card-header">
          <span class="stat-card-title">إجمالي السيولة النقدية الفعلية</span>
          <span class="stat-card-icon">🏦</span>
        </div>
        <div class="stat-card-value tabular-num" style="color: ${totalLiquidity >= 0 ? 'var(--primary)' : 'var(--danger)'}; font-size: 1.7rem;">
          ${UI.formatCurrency(totalLiquidity)}
        </div>
        <div class="stat-card-footer" style="flex-direction: column; align-items: flex-start; gap: 3px;">
          <span>مجموع الخزنة الرئيسية + فودافون كاش + إنستا باي</span>
          <span style="font-size: 0.75rem; color: var(--text-muted);">مبيعات الشكك الآجلة لا تُحسب ضمن السيولة حتى السداد</span>
        </div>
      </div>
    `;

    grid.innerHTML = cardsHtml + totalCardHtml;
  },

  renderAuditSummary(summary) {
    const el = document.getElementById('treasuryAuditSummary');
    if (!el) return;

    const fs = summary.filteredSummary;
    const accLabel =
      this.selectedAccount === 'all'
        ? 'جميع الحسابات (3 خزائن)'
        : getTreasuryAccountMeta(this.selectedAccount).name;
    const currentBal =
      this.selectedAccount === 'all'
        ? summary.totalLiquidity
        : Number(summary.balances[this.selectedAccount]) || 0;

    el.innerHTML = `
      <div class="treasury-audit-item">
        <span class="audit-label">نطاق العرض:</span>
        <strong class="audit-val">${UI.escapeHtml(accLabel)} (${UI.formatNumber(fs.count)} حركة)</strong>
      </div>
      <div class="treasury-audit-item">
        <span class="audit-label">الوارد (مبيعات وتحصيل):</span>
        <strong class="audit-val tabular-num" style="color: var(--success);">+ ${UI.formatCurrency(fs.totalIn)}</strong>
      </div>
      <div class="treasury-audit-item">
        <span class="audit-label">المنصرف (مصروفات وموردين):</span>
        <strong class="audit-val tabular-num" style="color: var(--danger);">- ${UI.formatCurrency(fs.totalOut)}</strong>
      </div>
      <div class="treasury-audit-item">
        <span class="audit-label">تحويلات داخلية:</span>
        <strong class="audit-val tabular-num" style="color: var(--primary);">
          وارد ${UI.formatCurrency(fs.transferIn)} · صادر ${UI.formatCurrency(fs.transferOut)}
        </strong>
      </div>
      <div class="treasury-audit-item">
        <span class="audit-label">الرصيد الحالي للحساب:</span>
        <strong class="audit-val tabular-num" style="font-size: 1.05rem; color: ${currentBal >= 0 ? 'var(--primary)' : 'var(--danger)'};">
          ${UI.formatCurrency(currentBal)}
        </strong>
      </div>
    `;
  },

  renderLedgerTable(summary) {
    const tbody = document.getElementById('treasuryLedgerBody');
    const hintEl = document.getElementById('treasuryActiveCountHint');
    const archBtn = document.getElementById('archiveTreasuriesBtn');
    if (!tbody) return;

    const list = summary.transactions || [];
    const hasActiveForAccount = (summary.allTransactions || []).some(
      (tx) => !tx.isArchived && (this.selectedAccount === 'all' || tx.treasuryId === this.selectedAccount)
    );
    const archivedCount = Number(summary.archivedCount) || 0;

    if (hintEl) {
      hintEl.textContent = archivedCount > 0
        ? `${UI.formatNumber(list.length)} حركة نشطة · (${UI.formatNumber(archivedCount)} حركة في الأرشيف محسوبة ضمن الأرصدة)`
        : `${UI.formatNumber(list.length)} حركة نشطة`;
    }
    if (archBtn) {
      archBtn.disabled = !hasActiveForAccount;
    }

    if (list.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="9" style="text-align: center; padding: 30px; color: var(--text-muted);">
            ${archivedCount > 0 && !hasActiveForAccount
              ? 'جميع حركات الخزائن مرحّلة للأرشيف حالياً (الأرصدة الحالية أعلاه مكتملة ودقيقة).'
              : 'لا توجد حركات مسجلة في النطاق المحدد. ابدأ بإتمام فاتورة بيع أو تحصيل شكك أو تسجيل رصيد افتتاحي.'}
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = list
      .map((tx, idx) => {
        const tMeta = getTreasuryAccountMeta(tx.treasuryId);
        const badge = this.getMovementBadge(tx);
        const isIn = tx.direction !== 'out';
        const isManualOrTransfer = !tx.refStore || tx.refStore === 'transfer';

        return `
          <tr>
            <td class="tabular-num">${idx + 1}</td>
            <td class="tabular-num" style="white-space: nowrap;">${UI.formatDate(tx.date)}</td>
            <td style="white-space: nowrap;">
              <span class="treasury-pill treasury-pill-${tMeta.id}">${tMeta.icon} ${UI.escapeHtml(tMeta.shortName)}</span>
            </td>
            <td style="white-space: nowrap;">
              <span class="badge tr-move-badge ${badge.cls}">
                ${badge.label}
              </span>
            </td>
            <td>
              <div style="font-weight: 800; color: var(--text-primary);">${UI.escapeHtml(tx.title || '-')}</div>
              <div style="font-size: 0.78rem; color: var(--text-muted);">
                ${tx.partyName ? `<span>${UI.escapeHtml(tx.partyName)}</span>` : ''}
                ${tx.partyName && tx.notes ? ' · ' : ''}
                ${tx.notes ? `<span>${UI.escapeHtml(tx.notes)}</span>` : ''}
              </div>
            </td>
            <td class="table-amount tabular-num" style="color: var(--success); font-weight: 800;">
              ${isIn ? `+ ${UI.formatCurrency(tx.amount)}` : '—'}
            </td>
            <td class="table-amount tabular-num" style="color: var(--danger); font-weight: 800;">
              ${!isIn ? `- ${UI.formatCurrency(tx.amount)}` : '—'}
            </td>
            <td class="table-amount tabular-num" style="font-weight: 900; color: ${tx.runningAccountBalance >= 0 ? 'var(--text-primary)' : 'var(--danger)'};">
              ${UI.formatCurrency(tx.runningAccountBalance)}
            </td>
            <td>
              ${
                isManualOrTransfer
                  ? `<button type="button" class="btn btn-danger btn-sm" onclick="Treasuries.deleteTransactionPrompt(${tx.id}, ${tx.transferGroupId ? 'true' : 'false'})" title="حذف الحركة">🗑️</button>`
                  : `<span style="font-size: 0.75rem; color: var(--text-muted); font-weight: 700;">مرتبط بعملية</span>`
              }
            </td>
          </tr>
        `;
      })
      .join('');
  },

  async openTransferModal(defaultFrom = 'vodafone_cash') {
    const summary = await getTreasuryBalancesSummary();
    this.latestSummary = summary;

    const fromSelect = document.getElementById('trFromTreasuryId');
    const toSelect = document.getElementById('trToTreasuryId');
    if (fromSelect && toSelect) {
      const optionsHtml = TREASURY_ACCOUNTS.map(
        (acc) => `<option value="${acc.id}">${acc.icon} ${UI.escapeHtml(acc.name)} (${UI.formatCurrency(summary.balances[acc.id] || 0)})</option>`
      ).join('');
      fromSelect.innerHTML = optionsHtml;
      toSelect.innerHTML = optionsHtml;

      fromSelect.value = defaultFrom;
      toSelect.value = defaultFrom === 'cash' ? 'vodafone_cash' : 'cash';
    }

    const amountEl = document.getElementById('trAmount');
    const dateEl = document.getElementById('trDate');
    const notesEl = document.getElementById('trNotes');
    if (amountEl) amountEl.value = '';
    if (dateEl) dateEl.value = UI.getTodayDate();
    if (notesEl) notesEl.value = '';

    this.updateTransferPreview();
    UI.openModal('internalTransferModal');
    setTimeout(() => {
      if (amountEl) amountEl.focus();
    }, 150);
  },

  swapTransferAccounts() {
    const fromSelect = document.getElementById('trFromTreasuryId');
    const toSelect = document.getElementById('trToTreasuryId');
    if (!fromSelect || !toSelect) return;
    const prevFrom = fromSelect.value;
    fromSelect.value = toSelect.value;
    toSelect.value = prevFrom;
    this.updateTransferPreview();
  },

  updateTransferPreview() {
    const box = document.getElementById('transferLivePreviewBox');
    if (!box || !this.latestSummary) return;

    const fromId = (document.getElementById('trFromTreasuryId') || {}).value || 'vodafone_cash';
    const toId = (document.getElementById('trToTreasuryId') || {}).value || 'cash';
    const amount = Math.max(0, UI.parseNumber((document.getElementById('trAmount') || {}).value));
    const fromBal = Number(this.latestSummary.balances[fromId]) || 0;
    const toBal = Number(this.latestSummary.balances[toId]) || 0;
    const fromMeta = getTreasuryAccountMeta(fromId);
    const toMeta = getTreasuryAccountMeta(toId);

    if (fromId === toId) {
      box.innerHTML = `<div style="color: var(--danger); font-weight: 800;">⚠️ يرجى اختيار حساب مستلم مختلف عن الحساب المُحوِّل</div>`;
      return;
    }

    box.innerHTML = `
      <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 10px;">
        <div>
          <div style="font-size: 0.78rem; color: var(--text-muted); font-weight: 700;">${fromMeta.icon} ${UI.escapeHtml(fromMeta.shortName)} (المُحوِّل)</div>
          <div style="font-weight: 800;" class="tabular-num">
            ${UI.formatCurrency(fromBal)} ← <strong style="color: var(--danger);">${UI.formatCurrency(fromBal - amount)}</strong>
          </div>
        </div>
        <div>
          <div style="font-size: 0.78rem; color: var(--text-muted); font-weight: 700;">${toMeta.icon} ${UI.escapeHtml(toMeta.shortName)} (المُستلِم)</div>
          <div style="font-weight: 800;" class="tabular-num">
            ${UI.formatCurrency(toBal)} ← <strong style="color: var(--success);">${UI.formatCurrency(toBal + amount)}</strong>
          </div>
        </div>
      </div>
    `;
  },

  async handleTransferSubmit() {
    if (this._isSaving) return;
    const fromTreasuryId = document.getElementById('trFromTreasuryId').value;
    const toTreasuryId = document.getElementById('trToTreasuryId').value;
    const amount = UI.parseNumber(document.getElementById('trAmount').value);
    const date = document.getElementById('trDate').value || UI.getTodayDate();
    const notes = document.getElementById('trNotes').value;

    if (fromTreasuryId === toTreasuryId) {
      UI.showToast('يجب اختيار حسابين مختلفين للتحويل الداخلي', 'error');
      return;
    }
    if (amount <= 0) {
      UI.showToast('يرجى إدخال مبلغ تحويل صحيح أكبر من صفر', 'error');
      return;
    }

    this._isSaving = true;
    try {
      await transferBetweenTreasuries({ fromTreasuryId, toTreasuryId, amount, date, notes });
      UI.closeModal('internalTransferModal');
      UI.showToast(`تم تنفيذ التحويل الداخلي بقيمة ${UI.formatCurrency(amount)} بنجاح دون التأثير على الأرباح`, 'success');
      await this.render();
      await Dashboard.render();
      if (typeof Budget !== 'undefined') await Budget.render();
    } catch (err) {
      UI.showToast(err.message || 'تعذر تنفيذ التحويل الداخلي', 'error');
    } finally {
      this._isSaving = false;
    }
  },

  openAdjustmentModal(defaultTreasury = 'cash') {
    const form = document.getElementById('treasuryAdjustmentForm');
    if (form) form.reset();
    const accEl = document.getElementById('adjTreasuryId');
    const dateEl = document.getElementById('adjDate');
    if (accEl) accEl.value = defaultTreasury;
    if (dateEl) dateEl.value = UI.getTodayDate();
    UI.openModal('treasuryAdjustmentModal');
  },

  async handleAdjustmentSubmit() {
    if (this._isSaving) return;
    const treasuryId = document.getElementById('adjTreasuryId').value;
    const direction = document.getElementById('adjDirection').value;
    const amount = UI.parseNumber(document.getElementById('adjAmount').value);
    const date = document.getElementById('adjDate').value || UI.getTodayDate();
    const title = (document.getElementById('adjTitle').value || '').trim();
    const notes = (document.getElementById('adjNotes').value || '').trim();

    if (amount <= 0) {
      UI.showToast('يرجى إدخال مبلغ صحيح أكبر من صفر', 'error');
      return;
    }

    this._isSaving = true;
    try {
      await addTreasuryTransaction({
        treasuryId,
        direction,
        type: direction === 'in' ? 'opening_in' : 'adjustment_out',
        amount,
        date,
        title: title || (direction === 'in' ? 'إيداع / رصيد افتتاحي' : 'سحب / تسوية نقدية'),
        notes,
      });
      UI.closeModal('treasuryAdjustmentModal');
      UI.showToast('تم تسجيل الحركة في الخزنة بنجاح', 'success');
      await this.render();
      await Dashboard.render();
      if (typeof Budget !== 'undefined') await Budget.render();
    } catch (err) {
      console.error('Error adding treasury adjustment:', err);
      UI.showToast((err && err.message) || 'تعذر تسجيل الحركة في الخزنة', 'error');
    } finally {
      this._isSaving = false;
    }
  },

  async deleteTransactionPrompt(id, isTransfer) {
    const confirmed = await UI.confirmAction({
      title: isTransfer ? 'حذف التحويل الداخلي' : 'حذف حركة الخزنة',
      message: isTransfer
        ? 'سيتم حذف طرفي التحويل الداخلي (الصادر والوارد) معاً لإعادة الأرصدة كما كانت. هل تريد المتابعة؟'
        : 'هل أنت متأكد من حذف هذه الحركة من الخزنة؟',
      confirmText: 'حذف الحركة',
      isDanger: true,
    });
    if (!confirmed) return;

    try {
      await deleteTreasuryTransaction(id);
      UI.showToast('تم حذف الحركة وتحديث أرصدة الخزائن', 'success');
      await this.render();
      await Dashboard.render();
      if (typeof Budget !== 'undefined') await Budget.render();
    } catch (err) {
      console.error('Error deleting treasury transaction:', err);
      UI.showToast((err && err.message) || 'تعذر حذف حركة الخزنة', 'error');
    }
  },

  async downloadTreasuryStatementHtml() {
    const summary = await getTreasuryBalancesSummary({
      treasuryId: this.selectedAccount,
      type: this.selectedType,
      dateFrom: this.dateFrom,
      dateTo: this.dateTo,
      search: this.searchQuery,
    });

    const accLabel =
      this.selectedAccount === 'all'
        ? 'جميع الخزائن والمحافظ'
        : getTreasuryAccountMeta(this.selectedAccount).name;
    const periodLabel =
      this.dateFrom || this.dateTo
        ? `من ${this.dateFrom || 'البداية'} إلى ${this.dateTo || UI.getTodayDate()}`
        : 'كامل السجل';

    const rows = (summary.transactions || [])
      .map((tx, i) => {
        const tMeta = getTreasuryAccountMeta(tx.treasuryId);
        const badge = this.getMovementBadge(tx);
        const isIn = tx.direction !== 'out';
        return `
          <tr>
            <td style="text-align: center;">${i + 1}</td>
            <td>${UI.formatDate(tx.date)}</td>
            <td>${UI.escapeHtml(tMeta.shortName)}</td>
            <td>${UI.escapeHtml(badge.label)}</td>
            <td>${UI.escapeHtml(tx.title || '-')}${tx.partyName ? ` (${UI.escapeHtml(tx.partyName)})` : ''}</td>
            <td style="color: #059669; font-weight: 700;">${isIn ? UI.formatCurrency(tx.amount) : '-'}</td>
            <td style="color: #b91c1c; font-weight: 700;">${!isIn ? UI.formatCurrency(tx.amount) : '-'}</td>
            <td style="font-weight: 800;">${UI.formatCurrency(tx.runningAccountBalance)}</td>
          </tr>
        `;
      })
      .join('');

    const html = `
      <div class="printable-sheet">
        <div class="statement-header">
          <div class="statement-title-group">
            <h2>${UI.escapeHtml((Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts')}</h2>
            <p>كشف حساب وجرد الخزائن والمحافظ الإلكترونية</p>
          </div>
          <div class="statement-badge">
            <div><strong>الحساب:</strong> ${UI.escapeHtml(accLabel)}</div>
            <div><strong>الفترة:</strong> ${UI.escapeHtml(periodLabel)}</div>
            <div><strong>تاريخ التقرير:</strong> ${UI.formatDate(UI.getTodayDate())}</div>
          </div>
        </div>

        <div class="statement-client-info">
          <div class="statement-info-item"><label>💵 الخزنة الرئيسية (كاش)</label><span>${UI.formatCurrency(summary.balances.cash)}</span></div>
          <div class="statement-info-item"><label>📱 محفظة فودافون كاش</label><span>${UI.formatCurrency(summary.balances.vodafone_cash)}</span></div>
          <div class="statement-info-item"><label>⚡ حساب إنستا باي</label><span>${UI.formatCurrency(summary.balances.instapay)}</span></div>
          <div class="statement-info-item"><label>🏦 إجمالي السيولة</label><span>${UI.formatCurrency(summary.totalLiquidity)}</span></div>
        </div>

        <table class="statement-table">
          <thead>
            <tr>
              <th style="width: 40px; text-align: center;">#</th>
              <th>التاريخ</th>
              <th>الخزنة</th>
              <th>النوع</th>
              <th>البيان والطرف</th>
              <th>الوارد</th>
              <th>المنصرف</th>
              <th>الرصيد بعد الحركة</th>
            </tr>
          </thead>
          <tbody>${rows || '<tr><td colspan="8" style="text-align:center;">لا توجد حركات مسجلة</td></tr>'}</tbody>
        </table>

        <div class="statement-total-bar">
          <div class="total-title">الوارد: ${UI.formatCurrency(summary.filteredSummary.totalIn)} | المنصرف: ${UI.formatCurrency(summary.filteredSummary.totalOut)}</div>
          <div class="total-num">${UI.formatCurrency(this.selectedAccount === 'all' ? summary.totalLiquidity : summary.balances[this.selectedAccount])}</div>
        </div>
      </div>
    `;

    UI.printHtmlDocument(`كشف الخزائن - ${accLabel}`, html, `كشف_الخزائن_${UI.getTodayDate()}`);
  },

  async downloadTreasuryStatementExcel() {
    const summary = await getTreasuryBalancesSummary({
      treasuryId: this.selectedAccount,
      type: this.selectedType,
      dateFrom: this.dateFrom,
      dateTo: this.dateTo,
      search: this.searchQuery,
    });

    const rows = (summary.transactions || [])
      .map((tx, i) => {
        const tMeta = getTreasuryAccountMeta(tx.treasuryId);
        const badge = this.getMovementBadge(tx);
        const isIn = tx.direction !== 'out';
        return `
          <tr>
            <td>${i + 1}</td>
            <td>${UI.formatDate(tx.date)}</td>
            <td>${UI.escapeHtml(tMeta.name)}</td>
            <td>${UI.escapeHtml(badge.label)}</td>
            <td>${UI.escapeHtml(tx.title || '')}</td>
            <td>${UI.escapeHtml(tx.partyName || '')}</td>
            <td>${isIn ? tx.amount : 0}</td>
            <td>${!isIn ? tx.amount : 0}</td>
            <td>${tx.runningAccountBalance}</td>
          </tr>
        `;
      })
      .join('');

    const tableHtml = `
      <html dir="rtl">
      <head><meta charset="utf-8"></head>
      <body>
        <table border="1">
          <thead>
            <tr>
              <th colspan="9">كشف حركات الخزائن والمحافظ - ${UI.escapeHtml((Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts')}</th>
            </tr>
            <tr>
              <th colspan="3">الخزنة الرئيسية: ${summary.balances.cash}</th>
              <th colspan="3">فودافون كاش: ${summary.balances.vodafone_cash}</th>
              <th colspan="3">إنستا باي: ${summary.balances.instapay}</th>
            </tr>
            <tr>
              <th>#</th>
              <th>التاريخ</th>
              <th>الحساب</th>
              <th>نوع الحركة</th>
              <th>البيان</th>
              <th>الطرف</th>
              <th>الوارد</th>
              <th>المنصرف</th>
              <th>الرصيد الجاري</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </body>
      </html>
    `;

    UI.downloadBlobFile(`كشف_الخزائن_${UI.getTodayDate()}.xls`, tableHtml, 'application/vnd.ms-excel;charset=utf-8;');
    UI.showToast('تم تحميل ملف Excel لحركات الخزائن', 'success');
  },

  async shareTreasuryWhatsApp() {
    const summary = await getTreasuryBalancesSummary({
      treasuryId: this.selectedAccount,
      dateFrom: this.dateFrom,
      dateTo: this.dateTo,
    });

    const fs = summary.filteredSummary;
    const lines = [
      `*🏦 ملخص الخزائن والمحافظ - ${(Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts'}*`,
      `📅 *التاريخ:* ${UI.formatDate(UI.getTodayDate())}`,
      `────────────────────`,
      `💵 *الخزنة الرئيسية (كاش):* ${UI.formatCurrency(summary.balances.cash)}`,
      `📱 *محفظة فودافون كاش:* ${UI.formatCurrency(summary.balances.vodafone_cash)}`,
      `⚡ *حساب إنستا باي:* ${UI.formatCurrency(summary.balances.instapay)}`,
      `────────────────────`,
      `🏦 *إجمالي السيولة الفعلية:* *${UI.formatCurrency(summary.totalLiquidity)}*`,
      `📥 الوارد بالفترة: ${UI.formatCurrency(fs.totalIn)} | 📤 المنصرف: ${UI.formatCurrency(fs.totalOut)}`,
    ];

    await UI.copyAndShareWhatsApp(lines.join('\n'));
  },

  async archiveVisibleTransactions() {
    const summary = await getTreasuryBalancesSummary({ treasuryId: this.selectedAccount });
    const activeTarget = (summary.allTransactions || []).filter(
      (tx) => !tx.isArchived && (this.selectedAccount === 'all' || tx.treasuryId === this.selectedAccount)
    );
    if (activeTarget.length === 0) {
      UI.showToast('لا توجد حركات خزائن حالية لترحيلها إلى الأرشيف', 'warning');
      return;
    }

    const scopeName =
      this.selectedAccount === 'all'
        ? 'جميع الخزائن والمحافظ'
        : getTreasuryAccountMeta(this.selectedAccount).shortName;

    const confirmed = await UI.confirmAction({
      title: 'ترحيل حركات الخزائن للأرشيف',
      message: `هل أنت متأكد من ترحيل حركات (${scopeName}) الحالية (${UI.formatNumber(activeTarget.length)} حركة) إلى الأرشيف؟ (لن تتأثر أرصدة الخزائن أو المحافظ نهائياً)`,
      confirmText: 'نعم، ترحيل إلى الأرشيف',
      cancelText: 'إلغاء',
      isDanger: false,
    });
    if (!confirmed) return;

    const btn = document.getElementById('archiveTreasuriesBtn');
    try {
      UI.setButtonLoading(btn, true);
      const batch = await archiveTreasuriesBatch(this.selectedAccount);
      UI.showToast(`تم ترحيل ${UI.formatNumber(batch.recordsCount)} حركة إلى دفعة الأرشيف #${batch.batchNumber} دون المساس بأي رصيد`, 'success');
      await this.render();
      if (typeof Archive !== 'undefined') await Archive.render();
      if (typeof Budget !== 'undefined' && Auth.isManager()) await Budget.render();
    } catch (err) {
      UI.showToast(err.message || 'تعذر ترحيل حركات الخزائن للأرشيف', 'error');
    } finally {
      UI.setButtonLoading(btn, false);
    }
  },
};
