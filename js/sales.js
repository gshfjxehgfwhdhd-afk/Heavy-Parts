/**
 * ==========================================================================
 * Quick Sales & Shekek POS Controller (شاشة البيع والشكك السريعة - بدون باركود)
 * متاحة للكاشير والمدير (مع إخفاء أسعار التكلفة عن الكاشير)
 * ==========================================================================
 */

const Sales = {
  saleMode: 'cash', // 'cash' | 'vodafone_cash' | 'instapay' | 'shekek' | 'partial'
  historyTypeFilter: 'all', // 'all' | 'cash' | 'shekek'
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

    // التحقق من كفاية الكميات المتاحة في المخزن المحدد قبل الخصم
    if (warehouseId) {
      const requestedByInv = new Map();
      for (const it of validItems) {
        if (it.inventoryId) {
          const invId = Number(it.inventoryId);
          const prev = requestedByInv.get(invId) || { name: it.name, qty: 0 };
          prev.qty += Number(it.qty) || 1;
          requestedByInv.set(invId, prev);
        }
      }
      const shortages = [];
      for (const [invId, req] of requestedByInv.entries()) {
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
          message: `الكمية المطلوبة أكبر من الرصيد المتاح في (${wh ? wh.name : 'المخزن'}):\n${shortages.join('\n')}\nهل تريد إتمام الفاتورة وتصفير رصيد الصنف على أي حال؟`,
          confirmText: 'نعم، إتمام الفاتورة',
          cancelText: 'تعديل الكمية',
          isDanger: true,
        });
        if (!proceed) return;
      }
    }

    let saleSucceeded = false;

    if (this.saleMode === 'shekek') {
      const customerId = document.getElementById('saleCustomerId').value;
      if (!customerId) {
        UI.showToast('يرجى اختيار العميل لتسجيل الشكك على حسابه', 'error');
        return;
      }

      const cust = this.customersCache.find((c) => String(c.id) === String(customerId));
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
          customerName: cust ? cust.name : '',
          invoiceNumber: `SHK-${Date.now().toString().slice(-6)}`,
          name: combinedName,
          price: invoiceTotal,
          qty: 1,
          unitPrice: invoiceTotal,
          costPrice: totalShekekCost,
          costTotal: totalShekekCost,
          items: validItems.map((it) => ({
            inventoryId: it.inventoryId || null,
            name: it.name.trim(),
            qty: Number(it.qty) || 1,
            unitPrice: Number(it.unitPrice) || 0,
            costPrice: Number(it.costPrice) || 0,
            costTotal: Math.round((Number(it.qty) || 1) * (Number(it.costPrice) || 0) * 100) / 100,
          })),
          inventoryId: null,
          warehouseId: warehouseId || null,
          warehouseName: wh ? wh.name : '',
          notes: (notes || '').trim(),
          posInvoice: true,
          isArchived: false,
          archiveBatchId: null,
          date,
        });

        await deductWarehouseStockItems(warehouseId, validItems);

        saleSucceeded = true;
        UI.showToast('تمت إضافة الفاتورة لحساب الشكك للعميل دون إضافتها للخزنة', 'success');
      } catch (err) {
        console.error('Error saving shekek sale:', err);
        UI.showToast((err && err.message) || 'حدث خطأ أثناء حفظ فاتورة الشكك', 'error');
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

        saleSucceeded = true;
        UI.showToast(
          `تم توريد ${UI.formatCurrency(paidAmount)} إلى ${tMeta.shortName} وترحيل ${UI.formatCurrency(invoiceTotal - paidAmount)} لحساب الشكك`,
          'success'
        );
      } catch (err) {
        console.error('Error saving partial sale:', err);
        UI.showToast((err && err.message) || 'حدث خطأ أثناء حفظ الفاتورة الجزئية', 'error');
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

        saleSucceeded = true;
        UI.showToast(`تم تسجيل الفاتورة وإضافة ${UI.formatCurrency(invoiceTotal)} إلى ${tMeta.name}`, 'success');
      } catch (err) {
        console.error('Error saving cash sale:', err);
        UI.showToast((err && err.message) || 'حدث خطأ أثناء حفظ فاتورة البيع', 'error');
      } finally {
        UI.setButtonLoading(submitBtn, false);
        this._isSaving = false;
      }
    }

    if (!saleSucceeded) return;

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
    if (typeof Customers !== 'undefined') {
      await Customers.render();
    }
    if (typeof Warehouses !== 'undefined' && Auth.isManager()) {
      await Warehouses.render();
    }
    if (typeof Treasuries !== 'undefined' && Auth.isManager()) {
      await Treasuries.render();
    }
    if (typeof Budget !== 'undefined' && Auth.isManager()) {
      await Budget.render();
    }
  },

  async archiveAllCurrentInvoices() {
    const activeInvoices = await getActivePosInvoices();
    if (activeInvoices.length === 0) {
      UI.showToast('لا توجد فواتير حالية في الشاشة لترحيلها إلى الأرشيف', 'warning');
      return;
    }

    const confirmed = await UI.confirmAction({
      title: 'ترحيل الفواتير إلى الأرشيف',
      message: 'هل أنت متأكد من ترحيل جميع الفواتير الحالية إلى الأرشيف؟ (لن تتأثر الحسابات المالية أو الخزينة)',
      confirmText: 'نعم، ترحيل إلى الأرشيف',
      cancelText: 'إلغاء',
      isDanger: false,
    });

    if (!confirmed) return;

    const btn = document.getElementById('archiveCurrentInvoicesBtn');
    try {
      UI.setButtonLoading(btn, true);
      const batch = await archiveCurrentInvoicesBatch();
      UI.showToast(
        `تم ترحيل ${UI.formatNumber(batch.invoicesCount)} فاتورة إلى ${batch.label} بنجاح دون المساس بأي حسابات مالية`,
        'success'
      );

      await this.renderCashSalesHistory();
      if (typeof Archive !== 'undefined') await Archive.render();
      if (typeof Budget !== 'undefined' && Auth.isManager()) await Budget.render();
    } catch (err) {
      console.error('Error archiving invoices batch:', err);
      UI.showToast(err.message || 'حدث خطأ أثناء ترحيل الفواتير إلى الأرشيف', 'error');
    } finally {
      UI.setButtonLoading(btn, false);
    }
  },

  getSalePaymentDisplay(s) {
    const method = s.paymentMethod || 'cash';
    if (method === 'shekek') {
      return {
        badgeHtml: `<span class="treasury-pill treasury-pill-shekek">📒 آجل / شكك</span>`,
        labelText: 'آجل / شكك (حساب عميل)',
        fullTotal: Number(s.invoiceTotal) || Number(s.shekekAmount) || 0,
      };
    }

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

  setHistoryTypeFilter(type) {
    this.historyTypeFilter = ['all', 'cash', 'shekek'].includes(type) ? type : 'all';
    document.querySelectorAll('#salesHistoryTypeTabs .filter-chip').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.type === this.historyTypeFilter);
    });
    this.renderCashSalesHistory();
  },

  async renderCashSalesHistory() {
    const tbody = document.getElementById('cashSalesHistoryBody');
    const summaryEl = document.getElementById('salesActiveInvoicesSummary');
    const groupTotalsEl = document.getElementById('salesHistoryGroupTotals');
    const archiveBtn = document.getElementById('archiveCurrentInvoicesBtn');
    if (!tbody) return;

    const activeInvoices = await getActivePosInvoices();

    let totalSum = 0;
    let cashTotalCollected = 0;
    let shekekTotalAmount = 0;
    let cashInvoicesCount = 0;
    let shekekInvoicesCount = 0;

    for (const inv of activeInvoices) {
      const full = Number(inv.invoiceTotal) || 0;
      const paid = Number(inv.paidAmount) || 0;
      const shek = Number(inv.shekekAmount) || 0;
      totalSum += full;
      if (inv.paymentMethod !== 'shekek') {
        cashInvoicesCount += 1;
        cashTotalCollected += paid;
      }
      if (inv.paymentMethod === 'shekek' || inv.paymentMethod === 'partial') {
        shekekInvoicesCount += 1;
        shekekTotalAmount += inv.paymentMethod === 'shekek' ? full : shek;
      }
    }

    // تحديث أزرار الفلتر بالأعداد المباشرة
    document.querySelectorAll('#salesHistoryTypeTabs .filter-chip').forEach((btn) => {
      const t = btn.dataset.type;
      btn.classList.toggle('active', t === this.historyTypeFilter);
      if (t === 'all') btn.textContent = `الكل (${UI.formatNumber(activeInvoices.length)})`;
      else if (t === 'cash') btn.textContent = `💵 كاش ومحافظ (${UI.formatNumber(cashInvoicesCount)})`;
      else if (t === 'shekek') btn.textContent = `📒 شكك / آجل (${UI.formatNumber(shekekInvoicesCount)})`;
    });

    if (groupTotalsEl) {
      groupTotalsEl.innerHTML = activeInvoices.length > 0
        ? `
          <span style="color: var(--success);">💵 كاش ومحافظ: <strong>${UI.formatCurrency(cashTotalCollected)}</strong></span>
          <span class="strip-sep">|</span>
          <span style="color: var(--danger);">📒 شكك / آجل: <strong>${UI.formatCurrency(shekekTotalAmount)}</strong></span>
        `
        : '<span style="color: var(--text-muted);">لا توجد فواتير نشطة</span>';
    }

    const filteredInvoices = activeInvoices.filter((inv) => {
      if (this.historyTypeFilter === 'cash') return inv.paymentMethod !== 'shekek';
      if (this.historyTypeFilter === 'shekek') return inv.paymentMethod === 'shekek' || inv.paymentMethod === 'partial';
      return true;
    });

    if (summaryEl) {
      summaryEl.textContent =
        activeInvoices.length > 0
          ? `${UI.formatNumber(activeInvoices.length)} فاتورة حالية · الإجمالي: ${UI.formatCurrency(totalSum)}`
          : 'لا توجد فواتير حالية · الشاشة فارغة وجاهزة لاستقبال فواتير جديدة';
    }

    if (archiveBtn) {
      archiveBtn.disabled = activeInvoices.length === 0;
    }

    if (filteredInvoices.length === 0) {
      const isFilteredEmpty = activeInvoices.length > 0;
      tbody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align: center; padding: 34px 16px; color: var(--text-muted);">
            <div style="font-size: 1.5rem; margin-bottom: 6px;">🧾</div>
            <div style="font-weight: 800; color: var(--text-primary); margin-bottom: 4px;">
              ${isFilteredEmpty ? 'لا توجد فواتير ضمن هذا التصنيف حالياً' : 'الشاشة فارغة وجاهزة لاستقبال فواتير جديدة'}
            </div>
            <div style="font-size: 0.84rem; margin-bottom: 12px;">
              ${isFilteredEmpty ? 'اضغط على تبويب "الكل" لعرض جميع الفواتير النشطة.' : 'الفواتير السابقة تم حفظها بأمان داخل صفحة الأرشيف دون المساس بالخزينة أو الديون أو الأرباح.'}
            </div>
            ${
              isFilteredEmpty
                ? `<button type="button" class="btn btn-secondary btn-sm" onclick="Sales.setHistoryTypeFilter('all')">عرض كل الفواتير</button>`
                : `<button type="button" class="btn btn-secondary btn-sm" onclick="App.navigateTo('archive')">🗂️ استعراض الأرشيف</button>`
            }
          </td>
        </tr>
      `;
      return;
    }

    const isMgr = Auth.isManager();
    tbody.innerHTML = filteredInvoices
      .map((s, idx) => {
        const payInfo = this.getSalePaymentDisplay(s);
        const storeArg = `'${s.store}'`;
        const amountColor = s.paymentMethod === 'shekek' ? 'var(--danger)' : 'var(--success)';
        const groupLabel =
          s.paymentMethod === 'shekek'
            ? '<span style="font-size:0.74rem;font-weight:800;color:var(--danger);display:block;margin-bottom:2px;">آجل / شكك</span>'
            : s.paymentMethod === 'partial'
              ? '<span style="font-size:0.74rem;font-weight:800;color:#b45309;display:block;margin-bottom:2px;">كاش + شكك</span>'
              : '<span style="font-size:0.74rem;font-weight:800;color:var(--success);display:block;margin-bottom:2px;">فوري (كاش/تحويل)</span>';

        return `
        <tr>
          <td class="tabular-num">${idx + 1}</td>
          <td class="tabular-num" style="font-weight: 700;">
            ${UI.escapeHtml(s.invoiceNumber)}
          </td>
          <td style="font-weight: 700;">${UI.escapeHtml(s.customerName)}</td>
          <td>${UI.escapeHtml(s.warehouseName || '-')} (${(s.items || []).length} صنف)</td>
          <td>${groupLabel}${payInfo.badgeHtml}</td>
          <td class="tabular-num">${UI.formatDate(s.date)}</td>
          <td class="table-amount" style="color: ${amountColor};">${UI.formatCurrency(payInfo.fullTotal)}</td>
          <td>
            <div class="table-actions">
              <button type="button" class="btn btn-secondary btn-sm" onclick="Archive.openInvoiceDetails(${storeArg}, ${s.id})" title="عرض التفاصيل">👁️</button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="Sales.printPosInvoice(${storeArg}, ${s.id})" title="طباعة / PDF">🖨️ PDF</button>
              <button type="button" class="btn btn-secondary btn-sm" onclick="Sales.sharePosInvoiceWhatsApp(${storeArg}, ${s.id})" title="واتساب">💬</button>
              ${
                isMgr
                  ? `<button type="button" class="btn btn-danger btn-sm" onclick="Sales.deletePosInvoicePrompt(${storeArg}, ${s.id})" title="حذف الفاتورة">🗑️</button>`
                  : ''
              }
            </div>
          </td>
        </tr>
      `;
      })
      .join('');
  },

  async printPosInvoice(storeName, id) {
    if (typeof Archive !== 'undefined' && Archive.printInvoice) {
      await Archive.printInvoice(storeName, id);
      return;
    }
    await this.printCashSale(id);
  },

  async sharePosInvoiceWhatsApp(storeName, id) {
    if (typeof Archive !== 'undefined' && Archive.shareInvoiceWhatsApp) {
      await Archive.shareInvoiceWhatsApp(storeName, id);
      return;
    }
    await this.shareCashSaleWhatsApp(id);
  },

  async deletePosInvoicePrompt(storeName, id) {
    if (storeName === 'products') {
      const confirmed = await UI.confirmAction({
        title: 'حذف فاتورة الشكك',
        message: 'هل أنت متأكد من حذف فاتورة الشكك هذه؟ سيتم استرجاع كميات الأصناف للمخزن وحذف قيمتها من حساب مديونية العميل.',
        confirmText: 'حذف الفاتورة',
        isDanger: true,
      });
      if (!confirmed) return;

      try {
        await deleteProduct(id);
        UI.showToast('تم حذف فاتورة الشكك واسترجاع الكميات وتحديث حساب العميل', 'success');
        await this.render();
        await Dashboard.render();
        if (typeof Customers !== 'undefined') await Customers.render();
        if (typeof Warehouses !== 'undefined' && Auth.isManager()) await Warehouses.render();
        if (typeof Budget !== 'undefined' && Auth.isManager()) await Budget.render();
      } catch (err) {
        console.error('Error deleting shekek invoice:', err);
        UI.showToast((err && err.message) || 'حدث خطأ أثناء حذف فاتورة الشكك', 'error');
      }
      return;
    }

    await this.deleteCashSalePrompt(id);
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
      message: 'هل أنت متأكد من حذف فاتورة البيع هذه؟ سيتم استرجاع كميات الأصناف للمخزن وعكس أثرها من الخزنة وحساب الشكك تلقائياً.',
      confirmText: 'حذف الفاتورة',
      isDanger: true,
    });
    if (!confirmed) return;

    try {
      await deleteCashSale(id);
      UI.showToast('تم حذف فاتورة البيع واسترجاع الكميات وتحديث أرصدة الخزائن', 'success');
      await this.render();
      await Dashboard.render();
      if (typeof Customers !== 'undefined') await Customers.render();
      if (typeof Warehouses !== 'undefined' && Auth.isManager()) await Warehouses.render();
      if (typeof Treasuries !== 'undefined' && Auth.isManager()) {
        await Treasuries.render();
      }
      if (typeof Budget !== 'undefined' && Auth.isManager()) {
        await Budget.render();
      }
    } catch (err) {
      console.error('Error deleting cash sale:', err);
      UI.showToast((err && err.message) || 'حدث خطأ أثناء حذف فاتورة البيع', 'error');
    }
  },
};
