/**
 * ==========================================================================
 * Dashboard Controller - لوحة التحكم والإحصائيات الرئيسية والبحث الفوري
 * ==========================================================================
 */

const Dashboard = {
  selectedAlertCategory: 'all',

  async init() {
    this.bindEvents();
    await this.render();
  },

  bindEvents() {
    const searchInput = document.getElementById('dashboardSearchInput');
    if (searchInput) {
      let debounceTimer = null;
      searchInput.addEventListener('input', (e) => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          this.handleLiveSearch(e.target.value);
        }, 120);
      });
    }
  },

  async render() {
    try {
      const stats = await getDashboardStats();

      const grandTotalDebtEl = document.getElementById('statGrandTotalDebt');
      if (grandTotalDebtEl) {
        grandTotalDebtEl.textContent = UI.formatCurrency(stats.grandTotalDebt);
      }

      const totalCustomersEl = document.getElementById('statTotalCustomers');
      if (totalCustomersEl) {
        totalCustomersEl.textContent = UI.formatNumber(stats.totalCustomersCount) + ' عميل';
      }

      const activeDebtorsEl = document.getElementById('statActiveDebtorsCount');
      if (activeDebtorsEl) {
        activeDebtorsEl.textContent = `منهم ${UI.formatNumber(stats.activeDebtorsCount || 0)} عميل عليهم مديونية نشطة`;
      }

      const todaySalesEl = document.getElementById('statTodaySales');
      const todaySalesBreakEl = document.getElementById('statTodaySalesBreakdown');
      if (todaySalesEl) {
        todaySalesEl.textContent = UI.formatCurrency((stats.todayCashSales || 0) + (stats.todayShekekSales || 0));
      }
      if (todaySalesBreakEl) {
        todaySalesBreakEl.textContent = `كاش: ${UI.formatCurrency(stats.todayCashSales || 0)} · شكك: ${UI.formatCurrency(stats.todayShekekSales || 0)}`;
      }

      // إحصائيات المدير فقط (المخازن والموردين)
      const invStatEl = document.getElementById('statInventoryOverview');
      const invSubEl = document.getElementById('statInventorySub');
      if (invStatEl) {
        invStatEl.textContent = `${UI.formatNumber(stats.inventoryCount)} صنف`;
      }
      if (invSubEl) {
        invSubEl.textContent = `${stats.warehousesCount} مخازن · ${stats.lowStockCount > 0 ? `تنبيه: ${stats.lowStockCount} نواقص` : 'المخزون مستقر'}`;
      }

      const supDebtEl = document.getElementById('statSupplierDebt');
      if (supDebtEl) {
        supDebtEl.textContent = UI.formatCurrency(stats.totalSupplierDebt || 0);
      }

      const tb = stats.treasuryBalances || {};
      const dashCashEl = document.getElementById('dashTreasuryCash');
      const dashVfEl = document.getElementById('dashTreasuryVodafone');
      const dashIpEl = document.getElementById('dashTreasuryInstapay');
      const dashTotEl = document.getElementById('dashTreasuryTotal');
      if (dashCashEl) dashCashEl.textContent = UI.formatCurrency(tb.cash || 0);
      if (dashVfEl) dashVfEl.textContent = UI.formatCurrency(tb.vodafone_cash || 0);
      if (dashIpEl) dashIpEl.textContent = UI.formatCurrency(tb.instapay || 0);
      if (dashTotEl) dashTotEl.textContent = UI.formatCurrency(stats.totalLiquidity || 0);

      await this.renderProductAlerts();
      await this.renderTopDebtors();
    } catch (err) {
      console.error('Error rendering dashboard:', err);
      UI.showToast('حدث خطأ أثناء تحميل إحصائيات لوحة التحكم', 'error');
    }
  },

  async handleLiveSearch(query) {
    const resultsContainer = document.getElementById('dashboardSearchResults');
    if (!resultsContainer) return;

    const trimmed = (query || '').trim();
    if (!trimmed) {
      resultsContainer.style.display = 'none';
      resultsContainer.innerHTML = '';
      return;
    }

    try {
      const matchedCustomers = await searchCustomers(trimmed);

      if (matchedCustomers.length === 0) {
        resultsContainer.style.display = 'block';
        resultsContainer.innerHTML = `
          <div class="empty-state" style="padding: 20px;">
            <div style="font-size: 1.8rem; margin-bottom: 6px;">🔍</div>
            <div style="font-weight: 700; color: var(--text-muted);">لا توجد نتائج مطابقة لـ "${UI.escapeHtml(trimmed)}"</div>
            <div style="font-size: 0.85rem; color: var(--text-muted); margin-top: 4px;">يمكنك إضافة العميل بالضغط على "+ إضافة عميل"</div>
          </div>
        `;
        return;
      }

      const resultsHTML = await Promise.all(
        matchedCustomers.map(async (cust) => {
          const debt = await getCustomerTotalDebt(cust.id);

          return `
            <div class="search-result-item" id="searchResult_${cust.id}">
              <div class="search-result-info">
                <div>
                  <div class="search-result-name">${UI.escapeHtml(cust.name)}</div>
                  <div class="search-result-vehicle">
                    <span>🚛 ${UI.escapeHtml(cust.vehicle || 'شاحنة نقل')}</span>
                    ${cust.phone ? `<span>· 📞 ${UI.escapeHtml(cust.phone)}</span>` : ''}
                  </div>
                </div>
              </div>
              <div style="display: flex; align-items: center; gap: 14px;">
                <div class="search-result-debt">
                  ${UI.formatCurrency(debt)}
                </div>
                <button class="btn btn-primary btn-sm" onclick="App.navigateToCustomer(${cust.id})">
                  فتح الحساب 🡸
                </button>
              </div>
            </div>
          `;
        })
      );

      resultsContainer.style.display = 'block';
      resultsContainer.innerHTML = `
        <div style="font-size: 0.82rem; font-weight: 700; color: var(--text-muted); margin-bottom: 8px; padding: 0 6px;">
          النتائج المطابقة (${matchedCustomers.length} عميل):
        </div>
        <div class="search-results-list">
          ${resultsHTML.join('')}
        </div>
      `;
    } catch (err) {
      console.error('Error during live search:', err);
    }
  },

  async renderTopDebtors() {
    const listEl = document.getElementById('dashboardTopDebtors');
    if (!listEl) return;

    try {
      const customersWithDebt = await getCustomersWithDebtSummary();
      customersWithDebt.sort((a, b) => b.totalDebt - a.totalDebt);
      const topFive = customersWithDebt.slice(0, 5);

      if (topFive.length === 0) {
        listEl.innerHTML = `
          <div class="empty-state">
            <div class="empty-state-icon">📋</div>
            <div class="empty-state-title">لا توجد حسابات مسجلة بعد</div>
            <div class="empty-state-text">ابدأ بإضافة أول عميل لنظام شكك قطع الغيار لتظهر تفاصيله هنا.</div>
            <button class="btn btn-primary" onclick="Customers.openAddCustomerModal()">+ إضافة عميل جديد</button>
          </div>
        `;
        return;
      }

      listEl.innerHTML = `
        <div class="table-responsive">
          <table class="data-table">
            <thead>
              <tr>
                <th>اسم العميل</th>
                <th>الشاحنة / السيارة</th>
                <th>رقم الهاتف</th>
                <th>إجمالي قيمة الشكك</th>
                <th>الإجراء</th>
              </tr>
            </thead>
            <tbody>
              ${topFive
                .map(
                  (c) => `
                <tr id="topDebtorRow_${c.id}">
                  <td style="font-weight: 800; color: var(--text-primary);">${UI.escapeHtml(c.name)}</td>
                  <td><span style="color: var(--text-secondary);">🚛 ${UI.escapeHtml(c.vehicle || '-')}</span></td>
                  <td style="direction: ltr; text-align: right;" class="tabular-num">${UI.escapeHtml(c.phone || '-')}</td>
                  <td class="table-amount" style="color: var(--danger); font-size: 1.15rem; font-weight: 900;">${UI.formatCurrency(c.totalDebt)}</td>
                  <td>
                    <button class="btn btn-primary btn-sm" onclick="App.navigateToCustomer(${c.id})">
                      فتح الحساب
                    </button>
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;
    } catch (err) {
      console.error('Error rendering top debtors:', err);
    }
  },

  setAlertCategory(cat) {
    this.selectedAlertCategory = cat || 'all';
    this.renderProductAlerts();
  },

  async renderProductAlerts() {
    const container = document.getElementById('dashboardProductAlertsSection');
    if (!container) return;

    try {
      const [inventory, warehouses, alertLimit, configuredCategories] = await Promise.all([
        getAllInventory(),
        getAllWarehouses(),
        getProductAlertLimit(),
        getProductCategories(),
      ]);

      const isMgr = typeof Auth !== 'undefined' && Auth.isManager();

      const lowItems = inventory
        .map((item) => {
          const stockMap = item.stockByWarehouse || {};
          const totalQty = Object.values(stockMap).reduce((s, q) => s + (Number(q) || 0), 0);
          const breakdown = warehouses
            .map((w) => `${UI.escapeHtml(w.name)}: ${UI.formatNumber(Number(stockMap[w.id]) || 0)}`)
            .join(' · ');
          return {
            ...item,
            category: String(item.category || '').trim() || 'غير مصنف',
            totalQty,
            breakdown,
          };
        })
        .filter((it) => it.totalQty <= alertLimit)
        .sort((a, b) => a.totalQty - b.totalQty);

      if (lowItems.length === 0) {
        container.innerHTML = `
          <div class="card" style="margin-bottom: 0; border: 1px solid #bbf7d0; background: #f0fdf4;">
            <div class="card-body" style="padding: 12px 18px; display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap;">
              <div style="font-size: 0.92rem; font-weight: 700; color: #166534;">
                ✓ جميع المنتجات في المخازن أعلى من حد التنبيه المحدد (<span class="tabular-num">${UI.formatNumber(alertLimit)}</span> قطعة)
              </div>
              ${isMgr ? `<button type="button" class="btn btn-secondary btn-sm" onclick="App.navigateTo('backup')">⚙️ تعديل حد التنبيه</button>` : ''}
            </div>
          </div>
        `;
        return;
      }

      // تجميع النواقص حسب الأصناف / المجموعات
      const lowByCategory = new Map();
      for (const cat of configuredCategories) {
        lowByCategory.set(cat, []);
      }
      for (const it of lowItems) {
        if (!lowByCategory.has(it.category)) {
          lowByCategory.set(it.category, []);
        }
        lowByCategory.get(it.category).push(it);
      }

      const categoriesWithShortages = [];
      for (const [catName, list] of lowByCategory.entries()) {
        if (list.length > 0) categoriesWithShortages.push({ name: catName, items: list });
      }

      if (
        this.selectedAlertCategory !== 'all' &&
        !categoriesWithShortages.some((c) => c.name === this.selectedAlertCategory)
      ) {
        this.selectedAlertCategory = 'all';
      }

      const visibleGroups =
        this.selectedAlertCategory === 'all'
          ? categoriesWithShortages
          : categoriesWithShortages.filter((c) => c.name === this.selectedAlertCategory);

      const colSpan = isMgr ? 5 : 4;
      let rowsHtml = '';

      for (const group of visibleGroups) {
        rowsHtml += `
          <tr style="background: rgba(254, 226, 226, 0.45); border-top: 2px solid #fecaca;">
            <td colspan="${colSpan}" style="padding: 9px 16px;">
              <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
                <span style="font-weight: 900; color: #991b1b; font-size: 0.95rem;">
                  🏷️ صنف: ${UI.escapeHtml(group.name)} (${UI.formatNumber(group.items.length)} منتج ناقص)
                </span>
                <div style="display: flex; gap: 6px; flex-wrap: wrap; align-items: center;">
                  <button type="button" class="btn btn-primary btn-sm" data-category="${UI.escapeHtml(group.name)}" onclick="Warehouses.downloadCategoryLowStockHtml(this.dataset.category)">
                    📥 تنزيل نواقص ${UI.escapeHtml(group.name)}
                  </button>
                  <button type="button" class="btn btn-secondary btn-sm" data-category="${UI.escapeHtml(group.name)}" onclick="Warehouses.downloadCategoryLowStockExcel(this.dataset.category)" title="تنزيل Excel">
                    📊 Excel
                  </button>
                </div>
              </div>
            </td>
          </tr>
        `;

        rowsHtml += group.items
          .map((it, idx) => {
            const isZero = it.totalQty <= 0;
            const shortage = Math.max(0, alertLimit - it.totalQty);
            return `
              <tr>
                <td class="tabular-num" style="font-weight: 900; color: #b91c1c;">#${idx + 1}</td>
                <td>
                  <div style="font-weight: 800; color: var(--text-primary);">${UI.escapeHtml(it.name)}</div>
                  <div style="font-size: 0.78rem; color: var(--text-muted);">
                    ${UI.escapeHtml(it.category)} · الوحدة: ${UI.escapeHtml(it.unit || 'قطعة')}
                  </div>
                </td>
                <td style="font-size: 0.84rem; color: var(--text-secondary);">${it.breakdown || '-'}</td>
                <td class="table-amount tabular-num" style="color: var(--danger); font-size: 1.05rem;">
                  ${UI.formatNumber(it.totalQty)} ${UI.escapeHtml(it.unit || 'قطعة')}
                  <div style="font-size: 0.76rem; color: #b91c1c; font-weight: 700;">
                    ${isZero ? 'نفد المخزون بالكامل!' : shortage > 0 ? `أقل من الحد بـ ${UI.formatNumber(shortage)}` : 'وصل لحد التنبيه'}
                  </div>
                </td>
                ${isMgr ? `
                  <td>
                    <div class="table-actions">
                      <button class="btn btn-primary btn-sm" onclick="Suppliers.openPurchaseInvoiceModal()">🧾 طلب شراء</button>
                      <button class="btn btn-secondary btn-sm" onclick="App.navigateTo('warehouses')">🏭 المخازن</button>
                    </div>
                  </td>
                ` : ''}
              </tr>
            `;
          })
          .join('');
      }

      const categoryFilterChipsHtml = `
        <div style="display: flex; flex-wrap: wrap; gap: 6px; padding: 10px 18px; border-bottom: 1px solid #fecaca; background: var(--bg-subtle, #fff5f5); align-items: center; justify-content: space-between;">
          <div style="display: flex; flex-wrap: wrap; gap: 6px; align-items: center;">
            <span style="font-size: 0.8rem; font-weight: 800; color: #991b1b;">تصفية حسب الصنف:</span>
            <button type="button" class="filter-chip ${this.selectedAlertCategory === 'all' ? 'active' : ''}" onclick="Dashboard.setAlertCategory('all')" style="border: 1px solid var(--border-medium);">
              الكل (${UI.formatNumber(lowItems.length)})
            </button>
            ${categoriesWithShortages
              .map(
                (g) => `
              <button type="button" class="filter-chip ${this.selectedAlertCategory === g.name ? 'active' : ''}" data-category="${UI.escapeHtml(g.name)}" onclick="Dashboard.setAlertCategory(this.dataset.category)" style="border: 1px solid var(--border-medium);">
                🏷️ ${UI.escapeHtml(g.name)} (${UI.formatNumber(g.items.length)})
              </button>
            `
              )
              .join('')}
          </div>
          <div style="display: flex; gap: 6px; flex-wrap: wrap; align-items: center;">
            ${
              this.selectedAlertCategory !== 'all'
                ? `
                  <button type="button" class="btn btn-primary btn-sm" data-category="${UI.escapeHtml(this.selectedAlertCategory)}" onclick="Warehouses.downloadCategoryLowStockHtml(this.dataset.category)">📥 تنزيل نواقص ${UI.escapeHtml(this.selectedAlertCategory)}</button>
                  <button type="button" class="btn btn-secondary btn-sm" data-category="${UI.escapeHtml(this.selectedAlertCategory)}" onclick="Warehouses.downloadCategoryLowStockExcel(this.dataset.category)">📊 Excel</button>
                `
                : `<button type="button" class="btn btn-primary btn-sm" onclick="Warehouses.openLowStockPdfPickerModal()">📥 تنزيل نواقص حسب الصنف</button>`
            }
          </div>
        </div>
      `;

      container.innerHTML = `
        <div class="card" style="margin-bottom: 0; border: 1px solid #fecaca;">
          <div class="card-header" style="background: #fef2f2; border-bottom: 1px solid #fecaca; padding: 14px 20px;">
            <div>
              <div class="card-title" style="color: #991b1b;">
                <span>🔔</span>
                <span>تنبيهات نواقص المنتجات حسب الصنف (${lowItems.length} منتج ≤ ${UI.formatNumber(alertLimit)} قطعة)</span>
              </div>
              <div style="font-size: 0.82rem; color: #7f1d1d; margin-top: 2px;">
                مقسمة حسب مجموعات الأصناف مع إمكانية تنزيل كشف النواقص لكل صنف على حدة على جهازك
              </div>
            </div>
            ${isMgr ? `<button type="button" class="btn btn-secondary btn-sm" onclick="App.navigateTo('backup')">⚙️ الإعدادات والأصناف</button>` : ''}
          </div>
          ${categoryFilterChipsHtml}
          <div class="card-body" style="padding: 0;">
            <div class="table-responsive">
              <table class="data-table">
                <thead>
                  <tr>
                    <th style="width: 65px;">الأولوية</th>
                    <th>المنتج / الصنف</th>
                    <th>التوزيع بالمخازن</th>
                    <th>الرصيد المتاح</th>
                    ${isMgr ? '<th style="width: 195px;">الإجراء السريع</th>' : ''}
                  </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
              </table>
            </div>
          </div>
        </div>
      `;
    } catch (err) {
      console.error('Error rendering dashboard product alerts:', err);
    }
  },
};
