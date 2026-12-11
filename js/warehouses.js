/**
 * ==========================================================================
 * Warehouses & Inventory Controller (المخازن المتعددة وتحويلات البضاعة - بدون باركود)
 * ==========================================================================
 */

const Warehouses = {
  selectedWarehouseFilter: 'all',
  selectedCategoryFilter: 'all',
  searchQuery: '',
  lowStockOnly: false,

  async init() {
    this.bindEvents();
  },

  bindEvents() {
    const addWhForm = document.getElementById('addWarehouseForm');
    if (addWhForm) {
      addWhForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleAddWarehouse();
      });
    }

    const saveInvForm = document.getElementById('saveInventoryForm');
    if (saveInvForm) {
      saveInvForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSaveInventoryItem();
      });
    }

    const transferForm = document.getElementById('transferStockForm');
    if (transferForm) {
      transferForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleTransferSubmit();
      });
    }

    const searchInput = document.getElementById('inventorySearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.searchQuery = (e.target.value || '').trim();
        this.renderInventoryTable();
      });
    }
  },

  async render() {
    if (!Auth.isManager()) return;
    await this.renderWarehouseCards();
    await this.renderCategoryFilterOptions();
    await this.renderWarehouseFilterOptions();
    await this.renderInventoryTable();
    await this.renderTransferHistory();
  },

  async renderWarehouseCards() {
    const container = document.getElementById('warehousesCardsGrid');
    if (!container) return;

    const [warehouses, inventory] = await Promise.all([
      getAllWarehouses(),
      getAllInventory(),
    ]);

    container.innerHTML = warehouses
      .map((wh) => {
        let totalUnits = 0;
        let totalCostValue = 0;
        let itemsInWh = 0;

        for (const item of inventory) {
          const qty = Number((item.stockByWarehouse || {})[wh.id]) || 0;
          if (qty > 0) itemsInWh++;
          totalUnits += qty;
          totalCostValue += qty * (Number(item.costPrice) || 0);
        }

        return `
          <div class="stat-card stat-primary">
            <div class="stat-card-header">
              <div>
                <span class="stat-card-title">${UI.escapeHtml(wh.name)}</span>
                <div style="font-size: 0.78rem; color: var(--text-muted); margin-top: 2px;">
                  ${UI.escapeHtml(wh.location || 'موقع غير محدد')}
                </div>
              </div>
              <span class="stat-card-icon">🏭</span>
            </div>
            <div class="stat-card-value" style="font-size: 1.5rem;">
              ${UI.formatNumber(totalUnits)} <span style="font-size: 0.9rem; font-weight: 600; color: var(--text-muted);">قطعة</span>
            </div>
            <div class="stat-card-footer" style="justify-content: space-between; margin-top: 6px;">
              <span>${itemsInWh} صنف متوفر · قيمة التكلفة: <strong style="color: var(--primary);">${UI.formatCurrency(totalCostValue)}</strong></span>
              ${
                warehouses.length > 1
                  ? `<button type="button" class="btn btn-danger btn-sm" onclick="Warehouses.deleteWarehousePrompt(${wh.id})" title="حذف المخزن">🗑️</button>`
                  : ''
              }
            </div>
          </div>
        `;
      })
      .join('');
  },

  async renderCategoryFilterOptions() {
    const [categories, inventory] = await Promise.all([
      getProductCategories(),
      getAllInventory(),
    ]);
    const filterEl = document.getElementById('inventoryCategoryFilter');
    if (filterEl) {
      const merged = [...categories];
      for (const it of inventory) {
        const c = String(it.category || '').trim();
        if (c && !merged.includes(c)) merged.push(c);
      }
      const currentVal = this.selectedCategoryFilter;
      filterEl.innerHTML =
        `<option value="all">كل الأصناف / المجموعات (${merged.length})</option>` +
        merged.map((cat) => `<option value="${UI.escapeHtml(cat)}">${UI.escapeHtml(cat)}</option>`).join('');
      if (currentVal !== 'all' && !merged.includes(currentVal)) {
        this.selectedCategoryFilter = 'all';
      }
      filterEl.value = this.selectedCategoryFilter;
    }
  },

  async renderWarehouseFilterOptions() {
    const warehouses = await getAllWarehouses();
    const filterEl = document.getElementById('inventoryWarehouseFilter');
    if (filterEl) {
      const currentVal = this.selectedWarehouseFilter;
      filterEl.innerHTML =
        `<option value="all">كل المخازن (${warehouses.length})</option>` +
        warehouses
          .map((w) => `<option value="${UI.escapeHtml(w.id)}">${UI.escapeHtml(w.name)}</option>`)
          .join('');
      const hasMatch = warehouses.some((w) => String(w.id) === String(currentVal));
      if (currentVal !== 'all' && !hasMatch) {
        this.selectedWarehouseFilter = 'all';
      }
      filterEl.value = String(this.selectedWarehouseFilter);
    }
  },

  setCategoryFilter(val) {
    this.selectedCategoryFilter = val || 'all';
    this.renderInventoryTable();
  },

  setWarehouseFilter(val) {
    this.selectedWarehouseFilter = val || 'all';
    this.renderInventoryTable();
  },

  toggleLowStockFilter() {
    this.lowStockOnly = !this.lowStockOnly;
    const btn = document.getElementById('lowStockFilterBtn');
    if (btn) btn.classList.toggle('active', this.lowStockOnly);
    this.renderInventoryTable();
  },

  async renderInventoryTable() {
    const tbody = document.getElementById('inventoryTableBody');
    const thead = document.getElementById('inventoryTableHead');
    if (!tbody || !thead) return;

    const [warehouses, allInventory, alertLimit, configuredCategories] = await Promise.all([
      getAllWarehouses(),
      getAllInventory(),
      getProductAlertLimit(),
      getProductCategories(),
    ]);

    const visibleWarehouses =
      this.selectedWarehouseFilter === 'all'
        ? warehouses
        : warehouses.filter((w) => String(w.id) === String(this.selectedWarehouseFilter));

    thead.innerHTML = `
      <tr>
        <th style="width: 45px;">#</th>
        <th>اسم المنتج (بدون باركود)</th>
        <th>الصنف / المجموعة</th>
        <th>سعر التكلفة</th>
        <th>سعر البيع</th>
        ${visibleWarehouses.map((w) => `<th style="text-align: center;">${UI.escapeHtml(w.name)}</th>`).join('')}
        <th style="text-align: center;">الإجمالي</th>
        <th style="width: 140px;">الإجراء</th>
      </tr>
    `;

    let items = [...allInventory];
    if (this.selectedCategoryFilter && this.selectedCategoryFilter !== 'all') {
      items = items.filter((it) => String(it.category || 'غير مصنف').trim() === this.selectedCategoryFilter);
    }

    if (this.searchQuery) {
      const normQ = UI.normalizeText(this.searchQuery);
      items = items.filter(
        (it) => UI.normalizeText(it.name).includes(normQ) || UI.normalizeText(it.category).includes(normQ)
      );
    }

    if (this.lowStockOnly) {
      items = items.filter((it) => {
        const total = Object.values(it.stockByWarehouse || {}).reduce((s, q) => s + (Number(q) || 0), 0);
        return total <= alertLimit;
      });
    }

    const colCount = 7 + visibleWarehouses.length;

    if (items.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="${colCount}">
            <div class="empty-state" style="padding: 30px;">
              <div class="empty-state-icon">📦</div>
              <div class="empty-state-title">لا توجد منتجات مطابقة في المخزون</div>
              <div class="empty-state-text">أضف منتجات جديدة للمخازن أو غيّر فلتر الصنف، أو سجّل فاتورة شراء لزيادة الرصيد.</div>
              <button class="btn btn-primary" onclick="Warehouses.openInventoryModal()">➕ إضافة منتج للمخزن</button>
            </div>
          </td>
        </tr>
      `;
      return;
    }

    // تجميع المنتجات حسب الصنف / المجموعة بالترتيب المحدد في الإعدادات
    const groupedMap = new Map();
    for (const cat of configuredCategories) {
      groupedMap.set(cat, []);
    }
    for (const item of items) {
      const cat = String(item.category || '').trim() || 'غير مصنف';
      if (!groupedMap.has(cat)) {
        groupedMap.set(cat, []);
      }
      groupedMap.get(cat).push(item);
    }

    let html = '';
    for (const [catName, groupItems] of groupedMap.entries()) {
      if (groupItems.length === 0) continue;

      const lowInGroup = groupItems.filter((it) => {
        const total = Object.values(it.stockByWarehouse || {}).reduce((s, q) => s + (Number(q) || 0), 0);
        return total <= alertLimit;
      }).length;

      html += `
        <tr class="inventory-category-group-row" style="background: var(--bg-subtle, #f1f5f9); border-top: 2px solid var(--border-medium);">
          <td colspan="${colCount}" style="padding: 10px 16px;">
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
              <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                <span style="font-size: 1rem; font-weight: 900; color: var(--primary);">🏷️ صنف: ${UI.escapeHtml(catName)}</span>
                <span style="font-size: 0.8rem; font-weight: 700; color: var(--text-secondary);">(${UI.formatNumber(groupItems.length)} منتج)</span>
                ${
                  lowInGroup > 0
                    ? `<span style="font-size: 0.78rem; font-weight: 800; color: var(--danger); background: rgba(220,38,38,0.1); padding: 2px 8px; border-radius: 6px;">⚠️ ${UI.formatNumber(lowInGroup)} نواقص</span>`
                    : `<span style="font-size: 0.78rem; font-weight: 700; color: var(--success);">✓ الرصيد مكتمل</span>`
                }
              </div>
              ${
                lowInGroup > 0
                  ? `
                    <div style="display: flex; gap: 6px; flex-wrap: wrap; align-items: center;">
                      <button type="button" class="btn btn-primary btn-sm" data-category="${UI.escapeHtml(catName)}" onclick="Warehouses.downloadCategoryLowStockHtml(this.dataset.category)">📥 تنزيل نواقص (${UI.escapeHtml(catName)})</button>
                      <button type="button" class="btn btn-secondary btn-sm" data-category="${UI.escapeHtml(catName)}" onclick="Warehouses.downloadCategoryLowStockExcel(this.dataset.category)" title="تنزيل كملف Excel">📊 Excel</button>
                    </div>
                  `
                  : ''
              }
            </div>
          </td>
        </tr>
      `;

      html += groupItems
        .map((item, idx) => {
          const stockMap = item.stockByWarehouse || {};
          const totalQty = Object.values(stockMap).reduce((s, q) => s + (Number(q) || 0), 0);
          const isLow = totalQty <= alertLimit;

          return `
            <tr>
              <td class="tabular-num" style="color: var(--text-muted); font-weight: 700;">${idx + 1}</td>
              <td>
                <div style="font-weight: 800; color: var(--text-primary);">${UI.escapeHtml(item.name)}</div>
                <div style="font-size: 0.78rem; color: var(--text-muted);">الوحدة: ${UI.escapeHtml(item.unit || 'قطعة')} · حد التنبيه: ${UI.formatNumber(alertLimit)}</div>
              </td>
              <td style="color: var(--text-secondary); font-size: 0.88rem; font-weight: 700;">${UI.escapeHtml(item.category || 'غير مصنف')}</td>
              <td class="table-amount" style="color: var(--text-secondary);">${UI.formatCurrency(item.costPrice)}</td>
              <td class="table-amount" style="color: var(--primary);">${UI.formatCurrency(item.sellPrice)}</td>
              ${visibleWarehouses
                .map((w) => {
                  const q = Number(stockMap[w.id]) || 0;
                  return `<td style="text-align: center; font-weight: 800;" class="tabular-num">${UI.formatNumber(q)}</td>`;
                })
                .join('')}
              <td style="text-align: center; font-weight: 900; color: ${isLow ? 'var(--danger)' : 'var(--success)'};" class="tabular-num">
                ${UI.formatNumber(totalQty)} ${isLow ? '⚠️ نقص' : ''}
              </td>
              <td>
                <div class="table-actions">
                  <button class="btn btn-secondary btn-sm" onclick="Warehouses.openTransferModal(${item.id})" title="تحويل بين المخازن">🔄 تحويل</button>
                  <button class="btn btn-secondary btn-sm" onclick="Warehouses.openInventoryModal(${item.id})" title="تعديل الصنف">✏️</button>
                  <button class="btn btn-danger btn-sm" onclick="Warehouses.deleteInventoryPrompt(${item.id})" title="حذف">🗑️</button>
                </div>
              </td>
            </tr>
          `;
        })
        .join('');
    }

    tbody.innerHTML = html;
  },

  async handlePrintLowStockBtn() {
    if (this.selectedCategoryFilter && this.selectedCategoryFilter !== 'all') {
      await this.printCategoryLowStockPDF(this.selectedCategoryFilter);
      return;
    }
    await this.openLowStockPdfPickerModal();
  },

  async openLowStockPdfPickerModal() {
    const [categories, inventory, alertLimit] = await Promise.all([
      getProductCategories(),
      getAllInventory(),
      getProductAlertLimit(),
    ]);

    const allCats = [...categories];
    for (const it of inventory) {
      const c = String(it.category || '').trim() || 'غير مصنف';
      if (!allCats.includes(c)) allCats.push(c);
    }

    const container = document.getElementById('lowStockCategoryPdfButtons');
    if (container) {
      container.innerHTML = allCats
        .map((cat) => {
          const lowCount = inventory.filter((it) => {
            const itCat = String(it.category || '').trim() || 'غير مصنف';
            if (itCat !== cat) return false;
            const total = Object.values(it.stockByWarehouse || {}).reduce((s, q) => s + (Number(q) || 0), 0);
            return total <= alertLimit;
          }).length;

          return `
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 10px 14px; border: 1px solid var(--border-light); border-radius: var(--radius-md); background: var(--bg-subtle, #f8fafc);">
              <div>
                <div style="font-weight: 800; color: var(--text-primary);">🏷️ ${UI.escapeHtml(cat)}</div>
                <div style="font-size: 0.8rem; color: ${lowCount > 0 ? 'var(--danger)' : 'var(--success)'}; font-weight: 700;">
                  ${lowCount > 0 ? `⚠️ ${UI.formatNumber(lowCount)} منتج ناقص (≤ ${UI.formatNumber(alertLimit)})` : '✓ لا توجد نواقص حالياً'}
                </div>
              </div>
              <div style="display: flex; gap: 6px; flex-wrap: wrap;">
                <button type="button" class="btn ${lowCount > 0 ? 'btn-primary' : 'btn-secondary'} btn-sm" data-category="${UI.escapeHtml(cat)}" onclick="Warehouses.downloadCategoryLowStockHtml(this.dataset.category); UI.closeModal('lowStockCategoryPdfModal');" ${lowCount === 0 ? 'disabled' : ''}>
                  📥 تنزيل كشف (.html)
                </button>
                <button type="button" class="btn btn-secondary btn-sm" data-category="${UI.escapeHtml(cat)}" onclick="Warehouses.downloadCategoryLowStockExcel(this.dataset.category); UI.closeModal('lowStockCategoryPdfModal');" ${lowCount === 0 ? 'disabled' : ''}>
                  📊 Excel
                </button>
              </div>
            </div>
          `;
        })
        .join('');
    }

    UI.openModal('lowStockCategoryPdfModal');
  },

  async buildCategoryLowStockReportData(categoryName) {
    const targetCategory = String(categoryName || '').trim();
    if (!targetCategory) {
      UI.showToast('يرجى تحديد الصنف أولاً', 'error');
      return null;
    }

    const [inventory, warehouses, alertLimit, authSettings] = await Promise.all([
      getAllInventory(),
      getAllWarehouses(),
      getProductAlertLimit(),
      getAuthSettings(),
    ]);

    const lowItems = inventory
      .filter((item) => {
        const cat = String(item.category || '').trim() || 'غير مصنف';
        if (cat !== targetCategory) return false;
        const totalQty = Object.values(item.stockByWarehouse || {}).reduce((s, q) => s + (Number(q) || 0), 0);
        return totalQty <= alertLimit;
      })
      .map((item) => {
        const stockMap = item.stockByWarehouse || {};
        const totalQty = Object.values(stockMap).reduce((s, q) => s + (Number(q) || 0), 0);
        const whBreakdown = warehouses
          .map((w) => `${UI.escapeHtml(w.name)}: ${UI.formatNumber(Number(stockMap[w.id]) || 0)}`)
          .join(' · ');
        const whBreakdownPlain = warehouses
          .map((w) => `${w.name}: ${Number(stockMap[w.id]) || 0}`)
          .join(' | ');
        return {
          ...item,
          totalQty,
          whBreakdown,
          whBreakdownPlain,
        };
      })
      .sort((a, b) => a.totalQty - b.totalQty);

    if (lowItems.length === 0) {
      UI.showToast(`لا توجد منتجات ناقصة في صنف "${targetCategory}" حالياً`, 'info');
      return null;
    }

    const storeName = (authSettings && authSettings.storeName) || 'T-Heavy-Parts';
    const todayIso = UI.getTodayDate();
    const todayFormatted = UI.formatDate(todayIso);
    const safeCat = targetCategory.replace(/[\\/:*?"<>|\s]+/g, '_');

    return {
      targetCategory,
      lowItems,
      alertLimit,
      storeName,
      todayIso,
      todayFormatted,
      safeCat,
    };
  },

  async downloadCategoryLowStockHtml(categoryName) {
    try {
      const data = await this.buildCategoryLowStockReportData(categoryName);
      if (!data) return;

      const { targetCategory, lowItems, alertLimit, storeName, todayIso, todayFormatted, safeCat } = data;

      const rowsHtml = lowItems
        .map((it, idx) => {
          const shortage = Math.max(0, alertLimit - it.totalQty);
          const statusText = it.totalQty <= 0 ? 'نفد بالكامل' : shortage > 0 ? `ناقص بـ ${UI.formatNumber(shortage)}` : 'عند حد التنبيه';
          return `
            <tr>
              <td style="text-align: center; font-weight: bold;">${idx + 1}</td>
              <td style="font-weight: 800;">${UI.escapeHtml(it.name)}</td>
              <td style="text-align: center;">${UI.escapeHtml(it.unit || 'قطعة')}</td>
              <td style="font-size: 12px;">${it.whBreakdown || '-'}</td>
              <td style="text-align: center; font-weight: 800; color: #b91c1c;">${UI.formatNumber(it.totalQty)}</td>
              <td style="text-align: center; font-weight: 700; color: #991b1b;">${statusText}</td>
            </tr>
          `;
        })
        .join('');

      const fullHtml = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>نواقص صنف ${UI.escapeHtml(targetCategory)} - ${UI.escapeHtml(storeName)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background: #f8fafc; color: #0f172a; padding: 20px 12px; direction: rtl; line-height: 1.5; }
    .action-bar { max-width: 820px; margin: 0 auto 14px; text-align: center; }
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
    .statement-table td { padding: 8px 10px; border: 1px solid #cbd5e1; }
    .statement-table tr:nth-child(even) { background-color: #f8fafc; }
    .statement-total-bar { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; background: #0f172a; color: #fff; padding: 12px 18px; border-radius: 6px; margin-bottom: 20px; }
    .statement-total-bar .total-title { font-size: 16px; font-weight: bold; }
    .statement-total-bar .total-num { font-size: 20px; font-weight: 900; color: #38bdf8; }
    .statement-signatures { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 14px; margin-top: 28px; padding-top: 14px; border-top: 1px dashed #cbd5e1; }
    .statement-sig-box { text-align: center; min-width: 150px; flex: 1; }
    .statement-sig-box span { display: block; font-size: 13px; font-weight: bold; color: #475569; margin-bottom: 36px; }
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
    <button class="print-btn" onclick="window.print()">🖨️ طباعة / حفظ كـ PDF</button>
  </div>
  <div class="printable-sheet">
    <div class="statement-header">
      <div class="statement-title-group">
        <h2>${UI.escapeHtml(storeName)}</h2>
        <p>كشف نواقص المخزون المطلوب توريدها — مخصص لصنف: <strong>${UI.escapeHtml(targetCategory)}</strong></p>
      </div>
      <div class="statement-badge">
        <div><strong>الصنف:</strong> ${UI.escapeHtml(targetCategory)}</div>
        <div><strong>تاريخ التقرير:</strong> ${todayFormatted}</div>
      </div>
    </div>

    <div class="statement-client-info">
      <div class="statement-info-item">
        <label>الصنف / المجموعة:</label>
        <span>🏷️ ${UI.escapeHtml(targetCategory)}</span>
      </div>
      <div class="statement-info-item">
        <label>حد التنبيه المعتمد:</label>
        <span>${UI.formatNumber(alertLimit)} قطعة فأقل</span>
      </div>
      <div class="statement-info-item">
        <label>عدد المنتجات الناقصة:</label>
        <span style="color: #b91c1c;">${UI.formatNumber(lowItems.length)} منتج</span>
      </div>
    </div>

    <table class="statement-table">
      <thead>
        <tr>
          <th style="width: 45px; text-align: center;">#</th>
          <th>اسم المنتج / قطعة الغيار</th>
          <th style="width: 80px; text-align: center;">الوحدة</th>
          <th>الكميات بالمخازن</th>
          <th style="width: 95px; text-align: center;">الرصيد الحالي</th>
          <th style="width: 115px; text-align: center;">حالة النقص</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div class="statement-total-bar">
      <div class="total-title">إجمالي المنتجات الناقصة في صنف (${UI.escapeHtml(targetCategory)}):</div>
      <div class="total-num">${UI.formatNumber(lowItems.length)} منتج</div>
    </div>

    <div class="statement-signatures">
      <div class="statement-sig-box">
        <span>مسؤول المخزن والمراجعة</span>
        <div class="statement-sig-line"></div>
      </div>
      <div class="statement-sig-box">
        <span>اعتماد الإدارة للطلب والتوريد</span>
        <div class="statement-sig-line"></div>
      </div>
    </div>
  </div>
</body>
</html>`;

      UI.downloadBlobFile(`نواقص_صنف_${safeCat}_${todayIso}.html`, fullHtml, 'text/html;charset=utf-8');
      UI.showToast(`تم تنزيل ملف نواقص صنف "${targetCategory}" على جهازك بنجاح`, 'success');
    } catch (err) {
      console.error('Error downloading category low stock HTML:', err);
      UI.showToast('حدث خطأ أثناء تجهيز ملف النواقص للتنزيل', 'error');
    }
  },

  async downloadCategoryLowStockExcel(categoryName) {
    try {
      const data = await this.buildCategoryLowStockReportData(categoryName);
      if (!data) return;

      const { targetCategory, lowItems, alertLimit, storeName, todayIso, todayFormatted, safeCat } = data;

      const rowsHtml = lowItems
        .map((it, idx) => {
          const shortage = Math.max(0, alertLimit - it.totalQty);
          const statusText = it.totalQty <= 0 ? 'نفد بالكامل' : shortage > 0 ? `ناقص بـ ${shortage}` : 'عند حد التنبيه';
          return `
            <tr>
              <td style="text-align: center; border: 1px solid #cbd5e1; padding: 8px;">${idx + 1}</td>
              <td style="text-align: right; border: 1px solid #cbd5e1; padding: 8px; font-weight: bold;">${UI.escapeHtml(it.name)}</td>
              <td style="text-align: center; border: 1px solid #cbd5e1; padding: 8px;">${UI.escapeHtml(it.unit || 'قطعة')}</td>
              <td style="text-align: right; border: 1px solid #cbd5e1; padding: 8px;">${UI.escapeHtml(it.whBreakdownPlain || '-')}</td>
              <td style="text-align: center; border: 1px solid #cbd5e1; padding: 8px; font-weight: bold; color: #b91c1c;">${it.totalQty}</td>
              <td style="text-align: center; border: 1px solid #cbd5e1; padding: 8px; color: #991b1b;">${statusText}</td>
            </tr>
          `;
        })
        .join('');

      const excelHtml = `<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40" dir="rtl">
<head>
  <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
  <style>body { font-family: Tahoma, Arial, sans-serif; direction: rtl; } table { border-collapse: collapse; width: 100%; }</style>
</head>
<body>
  <table>
    <tr><td colspan="6" style="font-size: 16pt; font-weight: bold; text-align: center; padding: 10px;">${UI.escapeHtml(storeName)} - نواقص صنف: ${UI.escapeHtml(targetCategory)}</td></tr>
    <tr>
      <td colspan="2" style="padding: 6px; font-weight: bold;">الصنف: ${UI.escapeHtml(targetCategory)}</td>
      <td colspan="2" style="padding: 6px; font-weight: bold;">حد التنبيه: ${alertLimit} قطعة فأقل</td>
      <td colspan="2" style="padding: 6px; font-weight: bold;">التاريخ: ${todayFormatted}</td>
    </tr>
    <tr>
      <th style="background: #0f172a; color: #fff; padding: 8px; border: 1px solid #0f172a;">#</th>
      <th style="background: #0f172a; color: #fff; padding: 8px; border: 1px solid #0f172a;">اسم المنتج</th>
      <th style="background: #0f172a; color: #fff; padding: 8px; border: 1px solid #0f172a;">الوحدة</th>
      <th style="background: #0f172a; color: #fff; padding: 8px; border: 1px solid #0f172a;">الكميات بالمخازن</th>
      <th style="background: #0f172a; color: #fff; padding: 8px; border: 1px solid #0f172a;">الرصيد الحالي</th>
      <th style="background: #0f172a; color: #fff; padding: 8px; border: 1px solid #0f172a;">حالة النقص</th>
    </tr>
    ${rowsHtml}
  </table>
</body>
</html>`;

      UI.downloadBlobFile(`نواقص_صنف_${safeCat}_${todayIso}.xls`, '\ufeff' + excelHtml, 'application/vnd.ms-excel;charset=utf-8');
      UI.showToast(`تم تنزيل ملف Excel لنواقص صنف "${targetCategory}" بنجاح`, 'success');
    } catch (err) {
      console.error('Error downloading category low stock Excel:', err);
      UI.showToast('تعذر تنزيل ملف Excel للنواقص', 'error');
    }
  },

  async printCategoryLowStockPDF(categoryName) {
    return this.downloadCategoryLowStockHtml(categoryName);
  },

  async renderTransferHistory() {
    const tbody = document.getElementById('transfersHistoryBody');
    const countHint = document.getElementById('transfersActiveCountLabel');
    const archBtn = document.getElementById('archiveTransfersBtn');
    if (!tbody) return;

    const [transfers, warehouses] = await Promise.all([
      getAllTransfers(),
      getAllWarehouses(),
    ]);

    const activeTransfers = transfers.filter((tr) => !tr.isArchived);
    const archivedCount = transfers.length - activeTransfers.length;

    if (countHint) {
      countHint.textContent = archivedCount > 0
        ? `${UI.formatNumber(activeTransfers.length)} تحويل نشط · (${UI.formatNumber(archivedCount)} في الأرشيف)`
        : `${UI.formatNumber(activeTransfers.length)} تحويل نشط`;
    }
    if (archBtn) {
      archBtn.disabled = activeTransfers.length === 0;
    }

    const whMap = {};
    warehouses.forEach((w) => {
      whMap[w.id] = w.name;
    });

    if (activeTransfers.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" style="text-align: center; padding: 22px; color: var(--text-muted);">
            ${archivedCount > 0
              ? 'جميع تحويلات المخازن مرحّلة إلى الأرشيف حالياً (أرصدة المخازن ثابتة ولم تتأثر).'
              : 'لا توجد عمليات تحويل بضاعة مسجلة بين المخازن بعد.'}
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = activeTransfers
      .slice(0, 50)
      .map(
        (tr, idx) => `
        <tr>
          <td class="tabular-num">${idx + 1}</td>
          <td style="font-weight: 700;">${UI.escapeHtml(tr.itemName)}</td>
          <td>${UI.escapeHtml(whMap[tr.fromWarehouseId] || 'مخزن #' + tr.fromWarehouseId)}</td>
          <td>${UI.escapeHtml(whMap[tr.toWarehouseId] || 'مخزن #' + tr.toWarehouseId)}</td>
          <td style="font-weight: 800; color: var(--primary);" class="tabular-num">${UI.formatNumber(tr.qty)}</td>
          <td class="tabular-num">${UI.formatDate(tr.date)} ${tr.notes ? `· <span style="color: var(--text-muted);">${UI.escapeHtml(tr.notes)}</span>` : ''}</td>
        </tr>
      `
      )
      .join('');
  },

  async archiveTransfersHistory() {
    const transfers = await getAllTransfers();
    const active = transfers.filter((t) => !t.isArchived);
    if (active.length === 0) {
      UI.showToast('لا توجد تحويلات مخازن حالية لترحيلها إلى الأرشيف', 'warning');
      return;
    }

    const confirmed = await UI.confirmAction({
      title: 'ترحيل تحويلات المخازن للأرشيف',
      message: `هل أنت متأكد من ترحيل جميع تحويلات البضاعة الحالية (${UI.formatNumber(active.length)} تحويل) إلى الأرشيف؟ (لن تتأثر أرصدة أو كميات المخازن نهائياً)`,
      confirmText: 'نعم، ترحيل إلى الأرشيف',
      cancelText: 'إلغاء',
      isDanger: false,
    });
    if (!confirmed) return;

    const btn = document.getElementById('archiveTransfersBtn');
    try {
      UI.setButtonLoading(btn, true);
      const batch = await archiveTransfersBatch();
      UI.showToast(`تم ترحيل ${UI.formatNumber(batch.recordsCount)} تحويل إلى دفعة الأرشيف #${batch.batchNumber} بنجاح`, 'success');
      await this.renderTransferHistory();
      if (typeof Archive !== 'undefined') await Archive.render();
    } catch (err) {
      UI.showToast(err.message || 'تعذر ترحيل التحويلات للأرشيف', 'error');
    } finally {
      UI.setButtonLoading(btn, false);
    }
  },

  openAddWarehouseModal() {
    const form = document.getElementById('addWarehouseForm');
    if (form) form.reset();
    UI.openModal('addWarehouseModal');
  },

  async handleAddWarehouse() {
    if (this._isSaving) return;
    const name = (document.getElementById('newWarehouseName').value || '').trim();
    const location = (document.getElementById('newWarehouseLocation').value || '').trim();
    if (!name) {
      UI.showToast('يرجى إدخال اسم المخزن', 'error');
      return;
    }

    this._isSaving = true;
    try {
      await addWarehouse({ name, location });
      UI.closeModal('addWarehouseModal');
      UI.showToast(`تم إنشاء مخزن "${name}" بنجاح`, 'success');
      await this.render();
    } catch (err) {
      console.error('Error adding warehouse:', err);
      UI.showToast((err && err.message) || 'تعذر إنشاء المخزن', 'error');
    } finally {
      this._isSaving = false;
    }
  },

  async deleteWarehousePrompt(id, name = '') {
    let resolvedName = name;
    if (!resolvedName && id) {
      const wh = await getByIdFromStore('warehouses', id);
      if (wh) resolvedName = wh.name;
    }
    resolvedName = resolvedName || 'المخزن';

    const confirmed = await UI.confirmAction({
      title: `حذف المخزن: ${resolvedName}`,
      message: `هل تريد حذف "${resolvedName}"؟ تأكد من تحويل أو تصفية الكميات الموجودة فيه أولاً.`,
      confirmText: 'حذف المخزن',
      isDanger: true,
    });
    if (!confirmed) return;

    await deleteWarehouse(id);
    if (String(this.selectedWarehouseFilter) === String(id)) {
      this.selectedWarehouseFilter = 'all';
    }
    UI.showToast(`تم حذف المخزن "${resolvedName}"`, 'success');
    await this.render();
  },

  async openInventoryModal(itemId = null) {
    const form = document.getElementById('saveInventoryForm');
    if (form) form.reset();

    const [warehouses, categories] = await Promise.all([
      getAllWarehouses(),
      getProductCategories(),
    ]);
    const stockContainer = document.getElementById('invWarehouseStockInputs');
    const titleEl = document.getElementById('inventoryModalTitle');
    document.getElementById('editInvId').value = itemId || '';

    let existing = null;
    if (itemId) {
      existing = await getInventoryItem(itemId);
    }

    const catSelect = document.getElementById('invCategory');
    if (catSelect) {
      const mergedCats = [...categories];
      if (existing && existing.category && !mergedCats.includes(existing.category)) {
        mergedCats.push(existing.category);
      }
      catSelect.innerHTML = mergedCats
        .map((cat) => `<option value="${UI.escapeHtml(cat)}">${UI.escapeHtml(cat)}</option>`)
        .join('');
    }

    if (titleEl) {
      titleEl.textContent = existing ? 'تعديل منتج بالمخزن' : 'إضافة منتج جديد للمخازن';
    }

    if (existing) {
      document.getElementById('invName').value = existing.name || '';
      if (catSelect) catSelect.value = existing.category || (categories[0] || '');
      document.getElementById('invUnit').value = existing.unit || 'قطعة';
      document.getElementById('invCostPrice').value = existing.costPrice || 0;
      document.getElementById('invSellPrice').value = existing.sellPrice || 0;
      document.getElementById('invMinStock').value = existing.minStock || 2;
    } else {
      if (catSelect && categories[0]) catSelect.value = categories[0];
      document.getElementById('invUnit').value = 'قطعة';
      document.getElementById('invMinStock').value = 2;
    }

    if (stockContainer) {
      const stockMap = existing ? existing.stockByWarehouse || {} : {};
      stockContainer.innerHTML = warehouses
        .map(
          (w) => `
          <div class="form-group" style="margin-bottom: 10px;">
            <label class="form-label" for="invWhQty_${w.id}">الكمية في (${UI.escapeHtml(w.name)}):</label>
            <input type="number" min="0" step="any" class="form-control inv-wh-qty-input" data-wh-id="${w.id}" id="invWhQty_${w.id}" value="${Number(stockMap[w.id]) || 0}">
          </div>
        `
        )
        .join('');
    }

    UI.openModal('inventoryModal');
  },

  async handleSaveInventoryItem() {
    if (this._isSaving) return;
    const id = document.getElementById('editInvId').value;
    const name = (document.getElementById('invName').value || '').trim();
    const category = (document.getElementById('invCategory').value || '').trim() || 'الحدادة';
    const unit = (document.getElementById('invUnit').value || '').trim() || 'قطعة';
    const costPrice = UI.parseNumber(document.getElementById('invCostPrice').value);
    const sellPrice = UI.parseNumber(document.getElementById('invSellPrice').value);
    const minStock = UI.parseNumber(document.getElementById('invMinStock').value) || 2;

    if (!name) {
      UI.showToast('يرجى إدخال اسم الصنف', 'error');
      return;
    }

    const stockByWarehouse = {};
    document.querySelectorAll('.inv-wh-qty-input').forEach((inp) => {
      stockByWarehouse[inp.dataset.whId] = Math.max(0, UI.parseNumber(inp.value));
    });

    this._isSaving = true;
    try {
      if (id) {
        await updateInventoryItem({ id, name, category, unit, costPrice, sellPrice, minStock, stockByWarehouse });
        UI.showToast('تم تحديث بيانات الصنف بنجاح', 'success');
      } else {
        await addInventoryItem({ name, category, unit, costPrice, sellPrice, minStock, stockByWarehouse });
        UI.showToast(`تمت إضافة "${name}" إلى المخزون بنجاح`, 'success');
      }

      UI.closeModal('inventoryModal');
      await this.render();
      if (typeof Budget !== 'undefined' && Auth.isManager()) {
        await Budget.render();
      }
    } catch (err) {
      console.error('Error saving inventory item:', err);
      UI.showToast((err && err.message) || 'تعذر حفظ بيانات الصنف', 'error');
    } finally {
      this._isSaving = false;
    }
  },

  async deleteInventoryPrompt(id) {
    const item = await getInventoryItem(id);
    if (!item) return;
    const confirmed = await UI.confirmAction({
      title: `حذف الصنف: ${item.name}`,
      message: `هل أنت متأكد من حذف "${item.name}" من سجل المخزون؟`,
      confirmText: 'نعم، حذف',
      isDanger: true,
    });
    if (!confirmed) return;

    await deleteInventoryItem(id);
    UI.showToast('تم حذف الصنف من المخزون', 'success');
    await this.render();
    if (typeof Budget !== 'undefined' && Auth.isManager()) {
      await Budget.render();
    }
  },

  async openTransferModal(preselectedItemId = null) {
    const [warehouses, inventory] = await Promise.all([
      getAllWarehouses(),
      getAllInventory(),
    ]);

    if (warehouses.length < 2) {
      UI.showToast('يجب توفر مخزنين على الأقل لإجراء عملية تحويل', 'warning');
      return;
    }
    if (inventory.length === 0) {
      UI.showToast('لا توجد أصناف في المخزون للتحويل', 'warning');
      return;
    }

    const itemSelect = document.getElementById('transferItemId');
    const fromSelect = document.getElementById('transferFromWhId');
    const toSelect = document.getElementById('transferToWhId');
    const dateInput = document.getElementById('transferDate');

    itemSelect.innerHTML = inventory
      .map((it) => `<option value="${it.id}">${UI.escapeHtml(it.name)}</option>`)
      .join('');
    if (preselectedItemId) itemSelect.value = String(preselectedItemId);

    const whOpts = warehouses.map((w) => `<option value="${w.id}">${UI.escapeHtml(w.name)}</option>`).join('');
    fromSelect.innerHTML = whOpts;
    toSelect.innerHTML = whOpts;
    fromSelect.value = String(warehouses[0].id);
    toSelect.value = String(warehouses[1].id);

    if (dateInput) dateInput.value = UI.getTodayDate();
    document.getElementById('transferQty').value = 1;
    document.getElementById('transferNotes').value = '';

    await this.updateTransferAvailableHint();
    UI.openModal('transferStockModal');
  },

  async updateTransferAvailableHint() {
    const itemId = document.getElementById('transferItemId').value;
    const fromWhId = document.getElementById('transferFromWhId').value;
    const hintEl = document.getElementById('transferAvailableHint');
    if (!hintEl || !itemId || !fromWhId) return;

    const item = await getInventoryItem(itemId);
    const qty = item ? Number((item.stockByWarehouse || {})[fromWhId]) || 0 : 0;
    hintEl.textContent = `الرصيد المتاح في المخزن المصدر: ${UI.formatNumber(qty)} ${item ? item.unit || 'قطعة' : ''}`;
  },

  async handleTransferSubmit() {
    if (this._isSaving) return;
    const inventoryId = document.getElementById('transferItemId').value;
    const fromWarehouseId = document.getElementById('transferFromWhId').value;
    const toWarehouseId = document.getElementById('transferToWhId').value;
    const qty = UI.parseNumber(document.getElementById('transferQty').value);
    const date = document.getElementById('transferDate').value || UI.getTodayDate();
    const notes = document.getElementById('transferNotes').value;

    this._isSaving = true;
    try {
      await transferStock({ inventoryId, fromWarehouseId, toWarehouseId, qty, date, notes });
      UI.closeModal('transferStockModal');
      UI.showToast('تم تحويل الكمية بين المخزنين بنجاح', 'success');
      await this.render();
    } catch (err) {
      UI.showToast(err.message || 'تعذر تنفيذ عملية التحويل', 'error');
    } finally {
      this._isSaving = false;
    }
  },
};
