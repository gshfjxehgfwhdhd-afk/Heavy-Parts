/**
 * ==========================================================================
 * Quick Sales & Shekek POS Controller (شاشة البيع والشكك السريعة - بدون باركود)
 * متاحة للكاشير والمدير (مع إخفاء أسعار التكلفة عن الكاشير)
 * ==========================================================================
 */

const Sales = {
  saleMode: 'cash', // 'cash' | 'vodafone_cash' | 'instapay' | 'shekek' | 'partial'
  historyFilter: 'active', // 'active' | 'archived' | 'all'
  draftItems: [],
  inventoryCache: [],
  warehousesCache: [],
  customersCache: [],

  async init() {
    this.bindEvents();
  },

  bindEvents() {
    const saleForm = document.getElementById('quickSaleForm');
    if (saleForm) {
      saleForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSaveSale();
      });
    }
  },

  async render() {
    const [warehouses, inventory, customers] = await Promise.all([
      getAllWarehouses(),
      getAllInventory(),
      getAllCustomers(),
    ]);

    this.warehousesCache = warehouses;
    this.inventoryCache = inventory;
    this.customersCache = customers;

    const whSelect = document.getElementById('saleWarehouseId');
    if (whSelect) {
      whSelect.innerHTML = warehouses.map((w) => `<option value="${w.id}">${UI.escapeHtml(w.name)}</option>`).join('');
    }

    const custSelect = document.getElementById('saleCustomerId');
    if (custSelect) {
      custSelect.innerHTML =
        `<option value="">-- اختر العميل --</option>` +
        customers
          .map((c) => `<option value="${c.id}">${UI.escapeHtml(c.name)} ${c.vehicle ? `(${UI.escapeHtml(c.vehicle)})` : ''}</option>`)
          .join('');
    }

    const dateEl = document.getElementById('saleDate');
    if (dateEl && !dateEl.value) dateEl.value = UI.getTodayDate();

    if (this.draftItems.length === 0) {
      this.draftItems = [{ inventoryId: '', name: '', qty: 1, unitPrice: 0, costPrice: 0 }];
    }

    this.setSaleMode(this.saleMode);
    this.renderDraftRows();
    await this.renderCashSalesHistory();
  },

  setSaleMode(mode) {
    this.saleMode = mode || 'cash';
    document.querySelectorAll('.sale-mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === this.saleMode);
    });

    const isDirectCollection =
      this.saleMode === 'cash' || this.saleMode === 'vodafone_cash' || this.saleMode === 'instapay';
    const needsCustomer = this.saleMode === 'shekek' || this.saleMode === 'partial';

    const cashBox = document.getElementById('saleCashCustomerGroup');
    const shekekBox = document.getElementById('saleShekekCustomerGroup');
    const partialBox = document.getElementById('salePartialPaymentPanel');
    const shekekNotice = document.getElementById('saleShekekNotice');
    const submitBtn = document.getElementById('saleSubmitBtn');

    if (cashBox) cashBox.style.display = isDirectCollection ? '' : 'none';
    if (shekekBox) shekekBox.style.display = needsCustomer ? '' : 'none';
    if (partialBox) partialBox.style.display = this.saleMode === 'partial' ? '' : 'none';
    if (shekekNotice) shekekNotice.style.display = this.saleMode === 'shekek' ? '' : 'none';

    if (submitBtn) {
      const btnLabels = {
        cash: '✓ إتمام البيع وإضافة المبلغ للخزنة الرئيسية (كاش)',
        vodafone_cash: '✓ إتمام البيع وإضافة المبلغ لفودافون كاش',
        instapay: '✓ إتمام البيع وإضافة المبلغ لإنستا باي',
        shekek: '✓ تسجيل الفاتورة على حساب الشكك للعميل',
        partial: '✓ تسجيل المدفوع بالخزنة وترحيل الباقي شكك',
      };
      submitBtn.textContent = btnLabels[this.saleMode] || btnLabels.cash;
    }

    this.updateTotalsUI();
  },

  addItemRow() {
    this.draftItems.push({ inventoryId: '', name: '', qty: 1, unitPrice: 0, costPrice: 0 });
    this.renderDraftRows();
  },

  removeItemRow(index) {
    if (this.draftItems.length <= 1) return;
    this.draftItems.splice(index, 1);
    this.renderDraftRows();
  },

  onItemSelectChange(index, invId) {
    const row = this.draftItems[index];
    if (!row) return;
    row.inventoryId = invId;
    if (invId) {
      const inv = this.inventoryCache.find((x) => String(x.id) === String(invId));
      if (inv) {
        row.name = inv.name;
        row.unitPrice = Number(inv.sellPrice) || 0;
        row.costPrice = Number(inv.costPrice) || 0;
      }
    } else {
      row.costPrice = 0;
    }
    this.renderDraftRows();
  },

  updateRowField(index, field, val) {
    const row = this.draftItems[index];
    if (!row) return;
    if (field === 'name') {
      row.name = val;
    } else {
      row[field] = UI.parseNumber(val);
    }
    this.updateTotalsUI();
  },

  renderDraftRows() {
    const container = document.getElementById('saleDraftItemsContainer');
    if (!container) return;

    const selectedWhId =
      (document.getElementById('saleWarehouseId') || {}).value ||
      (this.warehousesCache[0] && this.warehousesCache[0].id);

    const invOptions =
      `<option value="">-- كتابة صنف يدوي --</option>` +
      this.inventoryCache
        .map((it) => {
          const avail = selectedWhId ? Number((it.stockByWarehouse || {})[selectedWhId]) || 0 : 0;
          return `<option value="${it.id}">${UI.escapeHtml(it.name)} (متاح: ${avail})</option>`;
        })
        .join('');

    const isMgr = typeof Auth !== 'undefined' && Auth.isManager();
    container.innerHTML = this.draftItems
      .map(
        (row, idx) => `
        <div class="product-row-item ${isMgr ? 'product-row-with-cost' : ''}">
          <div>
            <select class="form-control" style="margin-bottom: 6px; font-size: 0.85rem;" onchange="Sales.onItemSelectChange(${idx}, this.value)">
              ${invOptions}
            </select>
            <input type="text" class="form-control" placeholder="اسم قطعة الغيار..." value="${UI.escapeHtml(row.name)}" oninput="Sales.updateRowField(${idx}, 'name', this.value)" required>
          </div>
          <div>
            <label style="font-size: 0.75rem; color: var(--text-muted); font-weight: 700;">الكمية</label>
            <input type="number" min="1" step="any" class="form-control" value="${row.qty}" oninput="Sales.updateRowField(${idx}, 'qty', this.value)" required>
          </div>
          ${
            isMgr
              ? `<div>
                  <label style="font-size: 0.75rem; color: var(--text-muted); font-weight: 700;">سعر الشراء (التكلفة)</label>
                  <input type="number" min="0" step="any" class="form-control tabular-num" value="${row.costPrice || 0}" oninput="Sales.updateRowField(${idx}, 'costPrice', this.value)" title="يُحفظ وقت الفاتورة لضمان ثبات الأرباح مستقبلاً">
                </div>`
              : ''
          }
          <div>
            <label style="font-size: 0.75rem; color: var(--text-muted); font-weight: 700;">سعر البيع (ج.م)</label>
            <input type="number" min="0" step="any" class="form-control" value="${row.unitPrice}" oninput="Sales.updateRowField(${idx}, 'unitPrice', this.value)" required>
          </div>
          <button type="button" class="btn-remove-row" onclick="Sales.removeItemRow(${idx})" title="حذف السطر">✕</button>
        </div>
      `
      )
      .join('');

    const selects = container.querySelectorAll('select');
    this.draftItems.forEach((row, idx) => {
      if (selects[idx] && row.inventoryId) {
        selects[idx].value = String(row.inventoryId);
      }
    });

    this.updateTotalsUI();
  },

  updateTotalsUI() {
    const total = this.draftItems.reduce(
      (sum, it) => sum + ((Number(it.qty) || 1) * (Number(it.unitPrice) || 0)),
      0
    );
    const totalEl = document.getElementById('saleLiveTotal');
    if (totalEl) totalEl.textContent = UI.formatCurrency(total);

    if (this.saleMode === 'partial') {
      const paidInput = document.getElementById('salePartialPaidAmount');
      const paid = Math.max(0, UI.parseNumber(paidInput ? paidInput.value : 0));
      const remaining = Math.max(0, total - paid);
      const remEl = document.getElementById('salePartialRemainingShekek');
      if (remEl) {
        remEl.textContent = UI.formatCurrency(remaining);
      }
    }
  },

  async handleSaveSale() {
    if (this._isSaving) return;
    const warehouseId = document.getElementById('saleWarehouseId').value;
    const date = document.getElementById('saleDate').value || UI.getTodayDate();
    const notes = document.getElementById('saleNotes').value;
    const submitBtn = document.getElementById('saleSubmitBtn');
    const wh = this.warehousesCache.find((w) => String(w.id) === String(warehouseId));

    const validItems = this.draftItems
      .filter((it) => (it.name || '').trim() && (Number(it.qty) || 0) > 0 && (Number(it.unitPrice) || 0) > 0)
      .map((it) => {
        const inv = it.inventoryId ? this.inventoryCache.find((x) => String(x.id) === String(it.inventoryId)) : null;
        const explicitCost = Number(it.costPrice) || 0;
        const snapCost = explicitCost > 0 ? explicitCost : (inv ? Number(inv.costPrice) || 0 : 0);
        return { ...it, costPrice: snapCost };
      });

    if (validItems.length === 0) {
      UI.showToast('يرجى إدخال صنف واحد على الأقل بسعر وكمية صحيحة', 'error');
      return;
    }

    const invoiceTotal = validItems.reduce(
      (sum, it) => sum + ((Number(it.qty) || 1) * (Number(it.unitPrice) || 0)),
      0
    );

    if (this.saleMode === 'shekek') {
      const customerId = document.getElementById('saleCustomerId').value;
      if (!customerId) {
        UI.showToast('يرجى اختيار العميل لتسجيل الشكك على حسابه', 'error');
        return;
      }

      this._isSaving = true;
      UI.setButtonLoading(submitBtn, true);
      try {
        const combinedName = validItems
          .map((it) => (Number(it.qty) > 1 ? `${it.name.trim()} (×${it.qty})` : it.name.trim()))
          .join(' + ');
        const totalShekekCost = validItems.reduce(
          (sum, it) => sum + ((Number(it.qty) || 1) * (Number(it.costPrice) || 0)),
          0
        );

        await addProduct({
          customerId,
          name: combinedName,
          price: invoiceTotal,
          qty: 1,
          unitPrice: invoiceTotal,
          costPrice: totalShekekCost,
          costTotal: totalShekekCost,
          inventoryId: null,
          warehouseId: warehouseId || null,
          date,
        });

        await deductWarehouseStockItems(warehouseId, validItems);

        UI.showToast('تمت إضافة الفاتورة لحساب الشكك للعميل دون إضافتها للخزنة', 'success');
      } finally {
        UI.setButtonLoading(submitBtn, false);
        this._isSaving = false;
      }
    } else if (this.saleMode === 'partial') {
      const customerId = document.getElementById('saleCustomerId').value;
      const partialTreasuryId = (document.getElementById('salePartialTreasuryId') || {}).value || 'cash';
      const paidAmount = UI.parseNumber((document.getElementById('salePartialPaidAmount') || {}).value);

      if (!customerId) {
        UI.showToast('يرجى اختيار العميل لترحيل الجزء المتبقي لحسابه الشكك', 'error');
        return;
      }
      if (paidAmount <= 0 || paidAmount >= invoiceTotal) {
        UI.showToast(
          paidAmount <= 0
            ? 'يرجى إدخال المبلغ المدفوع الآن (أو اختر آجل/شكك إذا كان غير مدفوع)'
            : 'المبلغ المدفوع يساوي أو يتجاوز الإجمالي؛ اختر الدفع الكامل بدلاً من الدفع الجزئي',
          'error'
        );
        return;
      }

      const cust = this.customersCache.find((c) => String(c.id) === String(customerId));
      const tMeta = getTreasuryAccountMeta(partialTreasuryId);

      this._isSaving = true;
      UI.setButtonLoading(submitBtn, true);
      try {
        await addCashSale({
          customerId,
          customerName: cust ? cust.name : 'عميل',
          warehouseId,
          warehouseName: wh ? wh.name : '',
          date,
          items: validItems,
          paymentMethod: 'partial',
          treasuryId: partialTreasuryId,
          paidAmount,
          notes,
        });

        UI.showToast(
          `تم توريد ${UI.formatCurrency(paidAmount)} إلى ${tMeta.shortName} وترحيل ${UI.formatCurrency(invoiceTotal - paidAmount)} لحساب الشكك`,
          'success'
        );
      } finally {
        UI.setButtonLoading(submitBtn, false);
        this._isSaving = false;
      }
    } else {
      const customerName = (document.getElementById('saleCashCustomerName').value || '').trim() || 'عميل نقدي';
      const tMeta = getTreasuryAccountMeta(this.saleMode);

      this._isSaving = true;
      UI.setButtonLoading(submitBtn, true);
      try {
        await addCashSale({
          customerName,
          warehouseId,
          warehouseName: wh ? wh.name : '',
          date,
          items: validItems,
          paymentMethod: this.saleMode,
          treasuryId: this.saleMode,
          notes,
        });

        UI.showToast(`تم تسجيل الفاتورة وإضافة ${UI.formatCurrency(invoiceTotal)} إلى ${tMeta.name}`, 'success');
      } finally {
        UI.setButtonLoading(submitBtn, false);
        this._isSaving = false;
      }
    }

    // إعادة تعيين النموذج
    this.draftItems = [{ inventoryId: '', name: '', qty: 1, unitPrice: 0, costPrice: 0 }];
    const cashCustInput = document.getElementById('saleCashCustomerName');
    const partialPaidInput = document.getElementById('salePartialPaidAmount');
    const notesInput = document.getElementById('saleNotes');
    if (cashCustInput) cashCustInput.value = '';
    if (partialPaidInput) partialPaidInput.value = '';
    if (notesInput) notesInput.value = '';

    await this.render();
    await Dashboard.render();
    if (typeof Treasuries !== 'undefined' && Auth.isManager()) {
      await Treasuries.render();
    }
    if (typeof Budget !== 'undefined' && Auth.isManager()) {
      await Budget.render();
    }
  },

  setHistoryFilter(filter) {
    this.historyFilter = filter || 'active';
    this.renderCashSalesHistory();
  },

  async toggleArchiveSale(id, shouldArchive) {
    await setCashSaleArchived(id, shouldArchive);
    UI.showToast(
      shouldArchive
        ? 'تم نقل الفاتورة إلى الأرشيف (تظل محسوبة في الأرباح والميزانية)'
        : 'تمت استعادة الفاتورة للشاشة الرئيسية',
      'success'
    );
    await this.renderCashSalesHistory();
    if (typeof Budget !== 'undefined' && Auth.isManager()) {
      await Budget.render();
    }
  },

  getSalePaymentDisplay(s) {
    const method = s.paymentMethod || 'cash';
    const tMeta = getTreasuryAccountMeta(s.treasuryId || method);
    if (method === 'partial') {
      const paid = Number(s.paidAmount) || 0;
      const shekek = Number(s.shekekAmount) || 0;
      return {
        badgeHtml: `<span class="treasury-pill treasury-pill-partial">🔀 دفع جزئي (${tMeta.icon} ${UI.escapeHtml(tMeta.shortName)})</span>
          <div style="font-size: 0.74rem; color: var(--text-muted); margin-top: 3px;">مدفوع: ${UI.formatCurrency(paid)} · شكك: ${UI.formatCurrency(shekek)}</div>`,
        labelText: `دفع جزئي (${tMeta.shortName}: ${UI.formatCurrency(paid)} + شكك: ${UI.formatCurrency(shekek)})`,
        fullTotal: Number(s.invoiceTotal) || (paid + shekek),
      };
    }
    return {
      badgeHtml: `<span class="treasury-pill treasury-pill-${tMeta.id}">${tMeta.icon} ${UI.escapeHtml(tMeta.shortName)}</span>`,
      labelText: tMeta.name,
      fullTotal: Number(s.invoiceTotal) || Number(s.totalAmount) || 0,
    };
  },

  async renderCashSalesHistory() {
    const tbody = document.getElementById('cashSalesHistoryBody');
    if (!tbody) return;

    const allSales = await getAllCashSales();
    const activeList = allSales.filter((s) => !s.isArchived);
    const archivedList = allSales.filter((s) => Boolean(s.isArchived));

    document.querySelectorAll('#salesHistoryFilterTabs .filter-chip').forEach((btn) => {
      const f = btn.dataset.filter;
      btn.classList.toggle('active', f === this.historyFilter);
      if (f === 'active') btn.textContent = `الشاشة الرئيسية (${UI.formatNumber(activeList.length)})`;
      else if (f === 'archived') btn.textContent = `الأرشيف (${UI.formatNumber(archivedList.length)})`;
      else if (f === 'all') btn.textContent = `الكل (${UI.formatNumber(allSales.length)})`;
    });

    const sales =
      this.historyFilter === 'archived'
        ? archivedList
        : this.historyFilter === 'all'
          ? allSales
          : activeList;

    if (sales.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align: center; padding: 26px; color: var(--text-muted);">
            ${this.historyFilter === 'archived' ? 'لا توجد فواتير مؤرشفة حالياً.' : 'لا توجد فواتير مبيعات مباشرة مسجلة بعد.'}
          </td>
        </tr>
      `;
      return;
    }

    const isMgr = Auth.isManager();
    tbody.innerHTML = sales
      .slice(0, 60)
      .map((s, idx) => {
        const payInfo = this.getSalePaymentDisplay(s);
        return `
        <tr>
          <td class="tabular-num">${idx + 1}</td>
          <td class="tabular-num" style="font-weight: 700;">
            ${UI.escapeHtml(s.invoiceNumber)}
            ${s.isArchived ? '<div style="font-size: 0.72rem; color: var(--text-muted);">📦 مؤرشف</div>' : ''}
          </td>
          <td style="font-weight: 700;">${UI.escapeHtml(s.customerName)}</td>
          <td>${UI.escapeHtml(s.warehouseName || '-')} (${(s.items || []).length} صنف)</td>
          <td>${payInfo.badgeHtml}</td>
          <td class="tabular-num">${UI.formatDate(s.date)}</td>
          <td class="table-amount" style="color: var(--success);">${UI.formatCurrency(payInfo.fullTotal)}</td>
          <td>
            <div class="table-actions">
              <button class="btn btn-secondary btn-sm" onclick="Sales.printCashSale(${s.id})" title="طباعة / PDF">🖨️ PDF</button>
              <button class="btn btn-secondary btn-sm" onclick="Sales.shareCashSaleWhatsApp(${s.id})" title="واتساب">💬</button>
              ${
                isMgr
                  ? `<button class="btn btn-secondary btn-sm" onclick="Sales.toggleArchiveSale(${s.id}, ${!s.isArchived})" title="${s.isArchived ? 'استعادة للشاشة الرئيسية' : 'نقل للأرشيف'}">${s.isArchived ? '↩️' : '📦'}</button>
                     <button class="btn btn-danger btn-sm" onclick="Sales.deleteCashSalePrompt(${s.id})">🗑️</button>`
                  : ''
              }
            </div>
          </td>
        </tr>
      `;
      })
      .join('');
  },

  async printCashSale(id) {
    const s = await getByIdFromStore('cashSales', id);
    if (!s) return;
    const payInfo = this.getSalePaymentDisplay(s);

    const rows = (s.items || [])
      .map(
        (it, i) => `
        <tr>
          <td style="text-align: center;">${i + 1}</td>
          <td style="font-weight: 700;">${UI.escapeHtml(it.name)}</td>
          <td style="text-align: center;">${UI.formatNumber(it.qty)}</td>
          <td>${UI.formatCurrency(it.unitPrice)}</td>
          <td style="font-weight: 800;">${UI.formatCurrency((Number(it.qty) || 1) * (Number(it.unitPrice) || 0))}</td>
        </tr>
      `
      )
      .join('');

    const html = `
      <div class="printable-sheet">
        <div class="statement-header">
          <div class="statement-title-group">
            <h2>${UI.escapeHtml(Auth.settings.storeName || 'T-Heavy-Parts')}</h2>
            <p>فاتورة مبيعات - قطع غيار النقل الثقيل</p>
          </div>
          <div class="statement-badge">
            <div><strong>رقم الفاتورة:</strong> ${UI.escapeHtml(s.invoiceNumber)}</div>
            <div><strong>التاريخ:</strong> ${UI.formatDate(s.date)}</div>
          </div>
        </div>
        <div class="statement-client-info">
          <div class="statement-info-item"><label>العميل:</label><span>${UI.escapeHtml(s.customerName)}</span></div>
          <div class="statement-info-item"><label>الفرع / المخزن:</label><span>${UI.escapeHtml(s.warehouseName || '-')}</span></div>
          <div class="statement-info-item"><label>طريقة الدفع:</label><span>${UI.escapeHtml(payInfo.labelText)}</span></div>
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
          <div class="total-title">${s.paymentMethod === 'partial' ? 'إجمالي الفاتورة (المدفوع + المتبقي شكك)' : 'إجمالي الفاتورة المسددة'}</div>
          <div class="total-num">${UI.formatCurrency(payInfo.fullTotal)}</div>
        </div>
      </div>
    `;

    UI.printHtmlDocument(`فاتورة مبيعات - ${s.invoiceNumber}`, html, `فاتورة_مبيعات_${s.invoiceNumber || s.id}`);
  },

  async shareCashSaleWhatsApp(id) {
    const s = await getByIdFromStore('cashSales', id);
    if (!s) return;
    const payInfo = this.getSalePaymentDisplay(s);

    const lines = [
      `*${Auth.settings.storeName || 'T-Heavy-Parts'}*`,
      `🧾 *فاتورة مبيعات رقم:* ${s.invoiceNumber}`,
      `👤 *العميل:* ${s.customerName}`,
      `💳 *طريقة الدفع:* ${payInfo.labelText}`,
      `📅 *التاريخ:* ${UI.formatDate(s.date)}`,
      `────────────────────`,
    ];

    (s.items || []).forEach((it, idx) => {
      lines.push(`${idx + 1}. 🔧 ${it.name} (×${it.qty}) = ${UI.formatCurrency((Number(it.qty) || 1) * (Number(it.unitPrice) || 0))}`);
    });

    lines.push(`────────────────────`);
    lines.push(`💰 *إجمالي الفاتورة:* *${UI.formatCurrency(payInfo.fullTotal)}*`);
    lines.push(`شكراً لتعاملكم معنا 🙏`);

    await UI.copyAndShareWhatsApp(lines.join('\n'));
  },

  async deleteCashSalePrompt(id) {
    const confirmed = await UI.confirmAction({
      title: 'حذف فاتورة البيع',
      message: 'هل أنت متأكد من حذف فاتورة البيع هذه؟ سيتم عكس أثرها من سجل الخزنة تلقائياً.',
      confirmText: 'حذف الفاتورة',
      isDanger: true,
    });
    if (!confirmed) return;

    await deleteCashSale(id);
    UI.showToast('تم حذف فاتورة البيع وتحديث أرصدة الخزائن', 'success');
    await this.renderCashSalesHistory();
    await Dashboard.render();
    if (typeof Treasuries !== 'undefined' && Auth.isManager()) {
      await Treasuries.render();
    }
    if (typeof Budget !== 'undefined' && Auth.isManager()) {
      await Budget.render();
    }
  },
};
