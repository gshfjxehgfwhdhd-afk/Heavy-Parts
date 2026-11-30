/**
 * ==========================================================================
 * Quick Sales & Shekek POS Controller (شاشة البيع والشكك السريعة - بدون باركود)
 * متاحة للكاشير والمدير (مع إخفاء أسعار التكلفة عن الكاشير)
 * ==========================================================================
 */

const Sales = {
  saleMode: 'cash', // 'cash' | 'shekek'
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
    this.saleMode = mode;
    document.querySelectorAll('.sale-mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.mode === mode);
    });

    const cashBox = document.getElementById('saleCashCustomerGroup');
    const shekekBox = document.getElementById('saleShekekCustomerGroup');
    const submitBtn = document.getElementById('saleSubmitBtn');

    if (cashBox) cashBox.style.display = mode === 'cash' ? '' : 'none';
    if (shekekBox) shekekBox.style.display = mode === 'shekek' ? '' : 'none';
    if (submitBtn) {
      submitBtn.textContent =
        mode === 'cash' ? '✓ تسجيل فاتورة البيع النقدي' : '✓ إضافة الأصناف لحساب الشكك';
    }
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

    const selectedWhId = (document.getElementById('saleWarehouseId') || {}).value || (this.warehousesCache[0] && this.warehousesCache[0].id);

    const invOptions =
      `<option value="">-- كتابة صنف يدوي --</option>` +
      this.inventoryCache
        .map((it) => {
          const avail = selectedWhId ? Number((it.stockByWarehouse || {})[selectedWhId]) || 0 : 0;
          return `<option value="${it.id}">${UI.escapeHtml(it.name)} (متاح: ${avail})</option>`;
        })
        .join('');

    container.innerHTML = this.draftItems
      .map(
        (row, idx) => `
        <div class="product-row-item">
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
  },

  async handleSaveSale() {
    if (this._isSaving) return;
    const warehouseId = document.getElementById('saleWarehouseId').value;
    const date = document.getElementById('saleDate').value || UI.getTodayDate();
    const notes = document.getElementById('saleNotes').value;
    const submitBtn = document.getElementById('saleSubmitBtn');
    const wh = this.warehousesCache.find((w) => String(w.id) === String(warehouseId));

    const validItems = this.draftItems.filter(
      (it) => (it.name || '').trim() && (Number(it.qty) || 0) > 0 && (Number(it.unitPrice) || 0) > 0
    );

    if (validItems.length === 0) {
      UI.showToast('يرجى إدخال صنف واحد على الأقل بسعر وكمية صحيحة', 'error');
      return;
    }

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
        const totalShekekAmount = validItems.reduce(
          (sum, it) => sum + ((Number(it.qty) || 1) * (Number(it.unitPrice) || 0)),
          0
        );
        const totalShekekCost = validItems.reduce(
          (sum, it) => sum + ((Number(it.qty) || 1) * (Number(it.costPrice) || 0)),
          0
        );

        await addProduct({
          customerId,
          name: combinedName,
          price: totalShekekAmount,
          qty: 1,
          unitPrice: totalShekekAmount,
          costPrice: totalShekekCost,
          costTotal: totalShekekCost,
          inventoryId: null,
          warehouseId: warehouseId || null,
          date,
        });

        await deductWarehouseStockItems(warehouseId, validItems);

        UI.showToast('تمت إضافة الأصناف في خانة واحدة لحساب الشكك للعميل وخصمها من المخزن', 'success');
      } finally {
        UI.setButtonLoading(submitBtn, false);
        this._isSaving = false;
      }
    } else {
      const customerName = (document.getElementById('saleCashCustomerName').value || '').trim() || 'عميل نقدي';
      this._isSaving = true;
      UI.setButtonLoading(submitBtn, true);
      try {
        await addCashSale({
          customerName,
          warehouseId,
          warehouseName: wh ? wh.name : '',
          date,
          items: validItems,
          notes,
        });

        UI.showToast('تم تسجيل فاتورة البيع النقدي بنجاح', 'success');
      } finally {
        UI.setButtonLoading(submitBtn, false);
        this._isSaving = false;
      }
    }

    // إعادة تعيين النموذج
    this.draftItems = [{ inventoryId: '', name: '', qty: 1, unitPrice: 0, costPrice: 0 }];
    document.getElementById('saleCashCustomerName').value = '';
    document.getElementById('saleNotes').value = '';
    await this.render();
    await Dashboard.render();
  },

  async renderCashSalesHistory() {
    const tbody = document.getElementById('cashSalesHistoryBody');
    if (!tbody) return;

    const sales = await getAllCashSales();
    if (sales.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" style="text-align: center; padding: 26px; color: var(--text-muted);">
            لا توجد فواتير بيع نقدي مسجلة بعد.
          </td>
        </tr>
      `;
      return;
    }

    const isMgr = Auth.isManager();
    tbody.innerHTML = sales
      .slice(0, 40)
      .map(
        (s, idx) => `
        <tr>
          <td class="tabular-num">${idx + 1}</td>
          <td class="tabular-num" style="font-weight: 700;">${UI.escapeHtml(s.invoiceNumber)}</td>
          <td style="font-weight: 700;">${UI.escapeHtml(s.customerName)}</td>
          <td>${UI.escapeHtml(s.warehouseName || '-')} (${(s.items || []).length} صنف)</td>
          <td class="tabular-num">${UI.formatDate(s.date)}</td>
          <td class="table-amount" style="color: var(--success);">${UI.formatCurrency(s.totalAmount)}</td>
          <td>
            <div class="table-actions">
              <button class="btn btn-secondary btn-sm" onclick="Sales.printCashSale(${s.id})" title="طباعة / PDF">🖨️ PDF</button>
              <button class="btn btn-secondary btn-sm" onclick="Sales.shareCashSaleWhatsApp(${s.id})" title="واتساب">💬</button>
              ${isMgr ? `<button class="btn btn-danger btn-sm" onclick="Sales.deleteCashSalePrompt(${s.id})">🗑️</button>` : ''}
            </div>
          </td>
        </tr>
      `
      )
      .join('');
  },

  async printCashSale(id) {
    const s = await getByIdFromStore('cashSales', id);
    if (!s) return;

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
            <p>فاتورة مبيعات نقدية - قطع غيار النقل الثقيل</p>
          </div>
          <div class="statement-badge">
            <div><strong>رقم الفاتورة:</strong> ${UI.escapeHtml(s.invoiceNumber)}</div>
            <div><strong>التاريخ:</strong> ${UI.formatDate(s.date)}</div>
          </div>
        </div>
        <div class="statement-client-info">
          <div class="statement-info-item"><label>العميل:</label><span>${UI.escapeHtml(s.customerName)}</span></div>
          <div class="statement-info-item"><label>الفرع / المخزن:</label><span>${UI.escapeHtml(s.warehouseName || '-')}</span></div>
          <div class="statement-info-item"><label>طريقة الدفع:</label><span>نقدي (كاش)</span></div>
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
          <div class="total-title">إجمالي الفاتورة المسددة</div>
          <div class="total-num">${UI.formatCurrency(s.totalAmount)}</div>
        </div>
      </div>
    `;

    UI.printHtmlDocument(`فاتورة مبيعات - ${s.invoiceNumber}`, html, `فاتورة_مبيعات_${s.invoiceNumber || s.id}`);
  },

  async shareCashSaleWhatsApp(id) {
    const s = await getByIdFromStore('cashSales', id);
    if (!s) return;

    const lines = [
      `*${Auth.settings.storeName || 'T-Heavy-Parts'}*`,
      `🧾 *فاتورة مبيعات نقدية رقم:* ${s.invoiceNumber}`,
      `👤 *العميل:* ${s.customerName}`,
      `📅 *التاريخ:* ${UI.formatDate(s.date)}`,
      `────────────────────`,
    ];

    (s.items || []).forEach((it, idx) => {
      lines.push(`${idx + 1}. 🔧 ${it.name} (×${it.qty}) = ${UI.formatCurrency((Number(it.qty) || 1) * (Number(it.unitPrice) || 0))}`);
    });

    lines.push(`────────────────────`);
    lines.push(`💰 *الإجمالي المسدد:* *${UI.formatCurrency(s.totalAmount)}*`);
    lines.push(`شكراً لتعاملكم معنا 🙏`);

    await UI.copyAndShareWhatsApp(lines.join('\n'));
  },

  async deleteCashSalePrompt(id) {
    const confirmed = await UI.confirmAction({
      title: 'حذف فاتورة البيع',
      message: 'هل أنت متأكد من حذف فاتورة البيع النقدي هذه؟',
      confirmText: 'حذف الفاتورة',
      isDanger: true,
    });
    if (!confirmed) return;

    await deleteCashSale(id);
    UI.showToast('تم حذف فاتورة البيع', 'success');
    await this.renderCashSalesHistory();
    await Dashboard.render();
  },
};
