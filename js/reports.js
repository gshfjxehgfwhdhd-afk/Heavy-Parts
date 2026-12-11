/**
 * ==========================================================================
 * Financial Reports & Profit Calculator (حاسبة الأرباح الشاملة والتقارير)
 * المعادلة: (المبيعات + الإيرادات الأخرى) - (تكلفة البضاعة + المصروفات اليومية) = صافي الربح
 * متاحة للمدير فقط
 * ==========================================================================
 */

const Reports = {
  selectedMonth: '', // '' => current month default

  async init() {
    const keys = UI.getMonthKeys();
    this.selectedMonth = keys.currentKey;
    this.bindEvents();
  },

  bindEvents() {
    const finForm = document.getElementById('financialEntryForm');
    if (finForm) {
      finForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSaveFinancialEntry();
      });
    }

    const monthInput = document.getElementById('reportMonthInput');
    if (monthInput) {
      monthInput.addEventListener('change', (e) => {
        this.selectedMonth = e.target.value || 'all';
        this.render();
      });
    }
  },

  setPeriodPreset(preset) {
    const keys = UI.getMonthKeys();
    if (preset === 'current') {
      this.selectedMonth = keys.currentKey;
    } else if (preset === 'previous') {
      this.selectedMonth = keys.previousKey;
    } else {
      this.selectedMonth = 'all';
    }

    const monthInput = document.getElementById('reportMonthInput');
    if (monthInput) {
      monthInput.value = this.selectedMonth === 'all' ? '' : this.selectedMonth;
    }

    document.querySelectorAll('.report-period-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.period === preset);
    });

    this.render();
  },

  async render() {
    if (!Auth.isManager()) return;

    const keys = UI.getMonthKeys();
    if (!this.selectedMonth) this.selectedMonth = keys.currentKey;

    const monthInput = document.getElementById('reportMonthInput');
    if (monthInput && this.selectedMonth !== 'all') {
      monthInput.value = this.selectedMonth;
    }

    const [activeMetrics, curMonthMetrics, prevMonthMetrics, allEntries] = await Promise.all([
      calculateProfitMetrics(this.selectedMonth),
      calculateProfitMetrics(keys.currentKey),
      calculateProfitMetrics(keys.previousKey),
      getAllFinancialEntries(),
    ]);

    this.renderProfitBreakdown(activeMetrics);
    this.renderMonthComparison(curMonthMetrics, prevMonthMetrics, keys);
    this.renderFinancialEntriesTable(allEntries);
  },

  renderProfitBreakdown(m) {
    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = val;
    };

    setVal('repTotalSales', UI.formatCurrency(m.totalSales));
    setVal('repSalesBreakdown', `كاش: ${UI.formatCurrency(m.cashSalesTotal)} · شكك: ${UI.formatCurrency(m.shekekSalesTotal)}`);
    setVal('repOtherRevenues', UI.formatCurrency(m.otherRevenues));
    setVal('repTotalCogs', UI.formatCurrency(m.totalCostOfGoods));
    setVal('repDailyExpenses', UI.formatCurrency(m.dailyExpenses));

    const netEl = document.getElementById('repNetProfit');
    if (netEl) {
      netEl.textContent = UI.formatCurrency(m.netProfit);
      netEl.style.color = m.netProfit >= 0 ? 'var(--success)' : 'var(--danger)';
    }

    setVal('repGrossProfitHint', `مجمل ربح المبيعات: ${UI.formatCurrency(m.grossProfit)} · تحصيل الشكك: ${UI.formatCurrency(m.shekekPaymentsCollected)}`);

    // عرض المعادلة الرقمية المباشرة
    const eqEl = document.getElementById('repFormulaDisplay');
    if (eqEl) {
      eqEl.innerHTML = `
        <span class="eq-part eq-plus">(${UI.formatCurrency(m.totalSales)} مبيعات</span>
        <span class="eq-op">+</span>
        <span class="eq-part eq-plus">${UI.formatCurrency(m.otherRevenues)} إيرادات أخرى)</span>
        <span class="eq-op">−</span>
        <span class="eq-part eq-minus">(${UI.formatCurrency(m.totalCostOfGoods)} تكلفة بضاعة</span>
        <span class="eq-op">+</span>
        <span class="eq-part eq-minus">${UI.formatCurrency(m.dailyExpenses)} مصروفات)</span>
        <span class="eq-op">=</span>
        <span class="eq-result" style="color: ${m.netProfit >= 0 ? '#10b981' : '#f87171'};">${UI.formatCurrency(m.netProfit)} صافي الربح</span>
      `;
    }
  },

  renderMonthComparison(cur, prev, keys) {
    const tbody = document.getElementById('monthComparisonBody');
    const barsEl = document.getElementById('monthComparisonChart');
    if (!tbody) return;

    const rows = [
      { label: 'إجمالي المبيعات (كاش + شكك)', cur: cur.totalSales, prev: prev.totalSales, goodUp: true },
      { label: 'الإيرادات الأخرى', cur: cur.otherRevenues, prev: prev.otherRevenues, goodUp: true },
      { label: 'تكلفة البضاعة المباعة', cur: cur.totalCostOfGoods, prev: prev.totalCostOfGoods, goodUp: false },
      { label: 'المصروفات اليومية', cur: cur.dailyExpenses, prev: prev.dailyExpenses, goodUp: false },
      { label: 'صافي الربح النهائي', cur: cur.netProfit, prev: prev.netProfit, goodUp: true, highlight: true },
    ];

    const curHeader = document.getElementById('compCurMonthHeader');
    const prevHeader = document.getElementById('compPrevMonthHeader');
    if (curHeader) curHeader.textContent = `الشهر الحالي (${keys.currentLabel})`;
    if (prevHeader) prevHeader.textContent = `الشهر السابق (${keys.previousLabel})`;

    tbody.innerHTML = rows
      .map((r) => {
        const diff = r.cur - r.prev;
        let pctStr = '0%';
        if (r.prev !== 0) {
          const pct = ((diff / Math.abs(r.prev)) * 100).toFixed(1);
          pctStr = `${diff >= 0 ? '+' : ''}${pct}%`;
        } else if (r.cur !== 0) {
          pctStr = r.cur > 0 ? '+100%' : '-100%';
        }

        const isPositiveTrend = r.goodUp ? diff >= 0 : diff <= 0;
        const trendColor = diff === 0 ? 'var(--text-muted)' : isPositiveTrend ? 'var(--success)' : 'var(--danger)';
        const arrow = diff > 0 ? '▲ ارتفاع' : diff < 0 ? '▼ انخفاض' : '— ثابت';

        return `
          <tr style="${r.highlight ? 'background: #f8fafc; font-weight: 800;' : ''}">
            <td style="font-weight: 700;">${r.label}</td>
            <td class="table-amount" style="color: var(--primary);">${UI.formatCurrency(r.cur)}</td>
            <td class="table-amount" style="color: var(--text-secondary);">${UI.formatCurrency(r.prev)}</td>
            <td class="table-amount" style="color: ${trendColor};">
              ${diff >= 0 ? '+' : ''}${UI.formatCurrency(diff)}
              <span style="font-size: 0.78rem; margin-right: 6px;">(${arrow} ${pctStr})</span>
            </td>
          </tr>
        `;
      })
      .join('');

    if (barsEl) {
      const maxVal = Math.max(
        1,
        cur.totalSales,
        prev.totalSales,
        Math.abs(cur.netProfit),
        Math.abs(prev.netProfit),
        cur.dailyExpenses,
        prev.dailyExpenses
      );

      const barItems = [
        { title: 'المبيعات', c: cur.totalSales, p: prev.totalSales, color: '#2563eb' },
        { title: 'المصروفات', c: cur.dailyExpenses, p: prev.dailyExpenses, color: '#d97706' },
        { title: 'صافي الربح', c: cur.netProfit, p: prev.netProfit, color: '#059669' },
      ];

      barsEl.innerHTML = barItems
        .map((b) => {
          const curW = Math.min(100, Math.max(4, Math.round((Math.max(0, b.c) / maxVal) * 100)));
          const prevW = Math.min(100, Math.max(4, Math.round((Math.max(0, b.p) / maxVal) * 100)));
          return `
            <div class="comp-bar-group">
              <div class="comp-bar-title">${b.title}</div>
              <div class="comp-bar-row">
                <span class="comp-bar-label">الحالي</span>
                <div class="comp-bar-track"><div class="comp-bar-fill" style="width: ${curW}%; background: ${b.color};"></div></div>
                <span class="comp-bar-val tabular-num">${UI.formatCurrency(b.c)}</span>
              </div>
              <div class="comp-bar-row">
                <span class="comp-bar-label">السابق</span>
                <div class="comp-bar-track"><div class="comp-bar-fill" style="width: ${prevW}%; background: #94a3b8;"></div></div>
                <span class="comp-bar-val tabular-num">${UI.formatCurrency(b.p)}</span>
              </div>
            </div>
          `;
        })
        .join('');
    }
  },

  renderFinancialEntriesTable(entries) {
    const tbody = document.getElementById('financialEntriesBody');
    const hintEl = document.getElementById('reportEntriesActiveHint');
    const archBtn = document.getElementById('archiveReportEntriesBtn');
    if (!tbody) return;

    const allInPeriod =
      this.selectedMonth && this.selectedMonth !== 'all'
        ? entries.filter((e) => (e.date || '').startsWith(this.selectedMonth))
        : entries;

    const filtered = allInPeriod.filter((e) => !e.isArchived);
    const archivedInPeriod = allInPeriod.length - filtered.length;
    const hasAnyActive = entries.some((e) => !e.isArchived);

    if (hintEl) {
      hintEl.textContent = archivedInPeriod > 0
        ? `${UI.formatNumber(filtered.length)} قيد نشط · (${UI.formatNumber(archivedInPeriod)} قيد مؤرشف محسوب في الأرباح)`
        : `${UI.formatNumber(filtered.length)} قيد نشط في الفترة`;
    }
    if (archBtn) archBtn.disabled = !hasAnyActive;

    if (filtered.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; padding: 24px; color: var(--text-muted);">
            ${archivedInPeriod > 0
              ? 'تم ترحيل قيود هذه الفترة إلى الأرشيف (محسوبة بالكامل ضمن حساب الأرباح أعلاه).'
              : 'لا توجد مصروفات يومية أو إيرادات أخرى مسجلة في هذه الفترة.'}
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = filtered
      .map((item, idx) => {
        const isRev = item.entryType === 'revenue';
        return `
          <tr class="${isRev ? 'row-tint-payment' : ''}">
            <td class="tabular-num">${idx + 1}</td>
            <td style="font-weight: 800; color: ${isRev ? 'var(--success)' : 'var(--danger)'};">
              ${isRev ? '➕ إيراد إضافي' : '➖ مصروف'}
            </td>
            <td style="font-weight: 700;">${UI.escapeHtml(item.title)}</td>
            <td>${UI.escapeHtml(item.category || '-')}</td>
            <td class="tabular-num">${UI.formatDate(item.date)}</td>
            <td class="table-amount" style="color: ${isRev ? 'var(--success)' : 'var(--danger)'};">
              ${isRev ? '+' : '-'} ${UI.formatCurrency(item.amount)}
            </td>
            <td>
              <button class="btn btn-danger btn-sm" onclick="Reports.deleteEntryPrompt(${item.id})">🗑️</button>
            </td>
          </tr>
        `;
      })
      .join('');
  },

  openFinancialModal(defaultType = 'expense') {
    const form = document.getElementById('financialEntryForm');
    if (form) form.reset();
    document.getElementById('finEntryType').value = defaultType;
    document.getElementById('finDate').value = UI.getTodayDate();
    const trEl = document.getElementById('finTreasuryId');
    if (trEl) trEl.value = 'cash';
    UI.openModal('financialEntryModal');
  },

  async handleSaveFinancialEntry() {
    if (this._isSaving) return;
    const entryType = document.getElementById('finEntryType').value;
    const title = (document.getElementById('finTitle').value || '').trim();
    const amount = UI.parseNumber(document.getElementById('finAmount').value);
    const category = (document.getElementById('finCategory').value || '').trim();
    const treasuryEl = document.getElementById('finTreasuryId');
    const treasuryId = normalizeTreasuryId(treasuryEl ? treasuryEl.value : 'cash');
    const date = document.getElementById('finDate').value || UI.getTodayDate();
    const notes = document.getElementById('finNotes').value;

    if (!title || amount <= 0) {
      UI.showToast('يرجى إدخال البيان والمبلغ بشكل صحيح', 'error');
      return;
    }

    this._isSaving = true;
    try {
      await addFinancialEntry({ entryType, title, amount, category, date, notes, treasuryId });
      UI.closeModal('financialEntryModal');
      UI.showToast(
        entryType === 'revenue' ? 'تم تسجيل الإيراد الإضافي بنجاح' : 'تم تسجيل المصروف بنجاح',
        'success'
      );
      await this.render();
      if (typeof Dashboard !== 'undefined') await Dashboard.render();
      if (typeof Treasuries !== 'undefined') await Treasuries.render();
      if (typeof Budget !== 'undefined') await Budget.render();
    } catch (err) {
      console.error('Error saving financial entry:', err);
      UI.showToast((err && err.message) || 'تعذر حفظ القيد المالي', 'error');
    } finally {
      this._isSaving = false;
    }
  },

  async deleteEntryPrompt(id) {
    const confirmed = await UI.confirmAction({
      title: 'حذف القيد المالي',
      message: 'هل تريد حذف هذا المصروف / الإيراد؟',
      confirmText: 'حذف',
      isDanger: true,
    });
    if (!confirmed) return;

    try {
      await deleteFinancialEntry(id);
      UI.showToast('تم حذف القيد المالي', 'success');
      await this.render();
      if (typeof Dashboard !== 'undefined') await Dashboard.render();
      if (typeof Treasuries !== 'undefined') await Treasuries.render();
      if (typeof Budget !== 'undefined') await Budget.render();
    } catch (err) {
      console.error('Error deleting financial entry:', err);
      UI.showToast((err && err.message) || 'تعذر حذف القيد المالي', 'error');
    }
  },

  async archiveFinancialEntriesRegister() {
    const allEntries = await getAllFinancialEntries();
    const activeEntries = allEntries.filter((e) => !e.isArchived);
    if (activeEntries.length === 0) {
      UI.showToast('لا توجد مصروفات أو إيرادات حالية لترحيلها إلى الأرشيف', 'warning');
      return;
    }

    const confirmed = await UI.confirmAction({
      title: 'ترحيل سجل المصروفات والإيرادات للأرشيف',
      message: `هل أنت متأكد من ترحيل جميع المصروفات والإيرادات الحالية (${UI.formatNumber(activeEntries.length)} قيد) إلى الأرشيف؟ (لن تتأثر الأرباح أو أرصدة الخزائن نهائياً)`,
      confirmText: 'نعم، ترحيل إلى الأرشيف',
      cancelText: 'إلغاء',
      isDanger: false,
    });
    if (!confirmed) return;

    const btn = document.getElementById('archiveReportEntriesBtn');
    try {
      UI.setButtonLoading(btn, true);
      const batch = await archiveFinancialEntriesBatch('all');
      UI.showToast(`تم ترحيل ${UI.formatNumber(batch.recordsCount)} قيد إلى دفعة الأرشيف #${batch.batchNumber} دون التأثير على الأرباح`, 'success');
      await this.render();
      if (typeof Budget !== 'undefined') await Budget.render();
      if (typeof Archive !== 'undefined') await Archive.render();
    } catch (err) {
      UI.showToast(err.message || 'تعذر ترحيل السجل للأرشيف', 'error');
    } finally {
      UI.setButtonLoading(btn, false);
    }
  },

  async exportReportPDF() {
    const keys = UI.getMonthKeys();
    const period = this.selectedMonth || keys.currentKey;
    const [m, cur, prev] = await Promise.all([
      calculateProfitMetrics(period),
      calculateProfitMetrics(keys.currentKey),
      calculateProfitMetrics(keys.previousKey),
    ]);

    const periodLabel = period === 'all' ? 'كافة الفترات' : period;
    const html = `
      <div class="printable-sheet">
        <div class="statement-header">
          <div class="statement-title-group">
            <h2>${UI.escapeHtml(Auth.settings.storeName || 'T-Heavy-Parts')}</h2>
            <p>تقرير الأرباح الشاملة والأداء المالي</p>
          </div>
          <div class="statement-badge">
            <div><strong>الفترة:</strong> ${periodLabel}</div>
            <div><strong>تاريخ الطباعة:</strong> ${UI.formatDate(UI.getTodayDate())}</div>
          </div>
        </div>

        <table class="statement-table">
          <thead>
            <tr>
              <th>البند المالي</th>
              <th>القيمة</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>مبيعات نقدية (كاش)</td><td>${UI.formatCurrency(m.cashSalesTotal)}</td></tr>
            <tr><td>مبيعات آجلة (شكك)</td><td>${UI.formatCurrency(m.shekekSalesTotal)}</td></tr>
            <tr style="font-weight: 800;"><td>إجمالي المبيعات</td><td>${UI.formatCurrency(m.totalSales)}</td></tr>
            <tr><td>(+) الإيرادات الأخرى</td><td style="color: #059669;">${UI.formatCurrency(m.otherRevenues)}</td></tr>
            <tr><td>(-) تكلفة البضاعة المباعة</td><td style="color: #b91c1c;">${UI.formatCurrency(m.totalCostOfGoods)}</td></tr>
            <tr><td>(-) المصروفات اليومية</td><td style="color: #b91c1c;">${UI.formatCurrency(m.dailyExpenses)}</td></tr>
          </tbody>
        </table>

        <div class="statement-total-bar">
          <div class="total-title">صافي الربح النهائي للفترة</div>
          <div class="total-num">${UI.formatCurrency(m.netProfit)}</div>
        </div>

        <h3 style="margin-bottom: 10px; font-size: 15px;">مقارنة الشهر الحالي (${keys.currentLabel}) بالشهر السابق (${keys.previousLabel})</h3>
        <table class="statement-table">
          <thead>
            <tr>
              <th>المؤشر</th>
              <th>الشهر الحالي</th>
              <th>الشهر السابق</th>
              <th>الفرق</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>إجمالي المبيعات</td>
              <td>${UI.formatCurrency(cur.totalSales)}</td>
              <td>${UI.formatCurrency(prev.totalSales)}</td>
              <td>${UI.formatCurrency(cur.totalSales - prev.totalSales)}</td>
            </tr>
            <tr>
              <td>المصروفات اليومية</td>
              <td>${UI.formatCurrency(cur.dailyExpenses)}</td>
              <td>${UI.formatCurrency(prev.dailyExpenses)}</td>
              <td>${UI.formatCurrency(cur.dailyExpenses - prev.dailyExpenses)}</td>
            </tr>
            <tr style="font-weight: 800;">
              <td>صافي الربح</td>
              <td>${UI.formatCurrency(cur.netProfit)}</td>
              <td>${UI.formatCurrency(prev.netProfit)}</td>
              <td>${UI.formatCurrency(cur.netProfit - prev.netProfit)}</td>
            </tr>
          </tbody>
        </table>
      </div>
    `;

    UI.printHtmlDocument(`تقرير الأرباح - ${periodLabel}`, html, `تقرير_الأرباح_${periodLabel}`);
  },

  async shareReportWhatsApp() {
    const keys = UI.getMonthKeys();
    const period = this.selectedMonth || keys.currentKey;
    const [m, cur, prev] = await Promise.all([
      calculateProfitMetrics(period),
      calculateProfitMetrics(keys.currentKey),
      calculateProfitMetrics(keys.previousKey),
    ]);

    const periodLabel = period === 'all' ? 'كافة الفترات' : period;
    const lines = [
      `*📊 تقرير الأرباح - ${Auth.settings.storeName || 'T-Heavy-Parts'}*`,
      `📅 *الفترة:* ${periodLabel}`,
      `────────────────────`,
      `🛒 *إجمالي المبيعات:* ${UI.formatCurrency(m.totalSales)} (كاش: ${UI.formatCurrency(m.cashSalesTotal)} | شكك: ${UI.formatCurrency(m.shekekSalesTotal)})`,
      `➕ *الإيرادات الأخرى:* ${UI.formatCurrency(m.otherRevenues)}`,
      `📦 *تكلفة البضاعة:* ${UI.formatCurrency(m.totalCostOfGoods)}`,
      `💸 *المصروفات اليومية:* ${UI.formatCurrency(m.dailyExpenses)}`,
      `────────────────────`,
      `💰 *صافي الربح:* *${UI.formatCurrency(m.netProfit)}*`,
      `────────────────────`,
      `📈 *مقارنة الشهر الحالي بالشهر السابق:*`,
      `• مبيعات الشهر الحالي: ${UI.formatCurrency(cur.totalSales)} (السابق: ${UI.formatCurrency(prev.totalSales)})`,
      `• صافي ربح الحالي: ${UI.formatCurrency(cur.netProfit)} (السابق: ${UI.formatCurrency(prev.netProfit)})`,
    ];

    await UI.copyAndShareWhatsApp(lines.join('\n'));
  },
};
