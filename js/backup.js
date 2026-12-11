/**
 * ==========================================================================
 * Backup & Restore Controller - النسخ الاحتياطي الكامل في ملف واحد
 * ==========================================================================
 */

const Backup = {
  editingCategoryName: null,

  async init() {
    this.bindEvents();
    await this.renderStatus();
  },

  bindEvents() {
    const exportBtn = document.getElementById('exportBackupBtn');
    if (exportBtn) {
      exportBtn.addEventListener('click', () => this.handleExport());
    }

    const importBtn = document.getElementById('importBackupBtn');
    const fileInput = document.getElementById('importBackupFileInput');
    if (importBtn && fileInput) {
      importBtn.addEventListener('click', () => fileInput.click());
      fileInput.addEventListener('change', (e) => this.handleFileSelect(e));
    }

    const seedDemoBtn = document.getElementById('seedDemoDataBtn');
    if (seedDemoBtn) {
      seedDemoBtn.addEventListener('click', () => this.handleSeedDemoData());
    }

    const clearDbBtn = document.getElementById('clearDatabaseBtn');
    if (clearDbBtn) {
      clearDbBtn.addEventListener('click', () => this.handleClearDatabase());
    }

    const alertSettingsForm = document.getElementById('supplierAlertSettingsForm');
    if (alertSettingsForm) {
      alertSettingsForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSaveSupplierAlertSettings();
      });
    }

    const prodAlertSettingsForm = document.getElementById('productAlertSettingsForm');
    if (prodAlertSettingsForm) {
      prodAlertSettingsForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSaveProductAlertSettings();
      });
    }

    const addCatForm = document.getElementById('addProductCategoryForm');
    if (addCatForm) {
      addCatForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleAddProductCategory();
      });
    }
  },

  async renderStatus() {
    try {
      const data = await exportDatabase();

      const setTxt = (id, txt) => {
        const el = document.getElementById(id);
        if (el) el.textContent = txt;
      };

      setTxt('backupCustCount', `${(data.customers || []).length} عميل`);
      setTxt('backupProdCount', `${(data.products || []).length} معاملة شكك`);
      setTxt('backupInvCount', `${(data.inventory || []).length} صنف (${(data.warehouses || []).length} مخازن)`);
      setTxt(
        'backupPurCount',
        `${(data.purchases || []).length} فاتورة/سداد · ${(data.cashSales || []).length} بيع · ${(data.archiveBatches || []).length} دفعة أرشيف`
      );
      setTxt('backupCurrentDate', UI.formatDate(UI.getTodayDate()));

      const alertLimitInput = document.getElementById('settingSupplierAlertLimit');
      if (alertLimitInput) {
        const limit = await getSupplierAlertLimit();
        alertLimitInput.value = limit;
      }

      const prodAlertLimitInput = document.getElementById('settingProductAlertLimit');
      if (prodAlertLimitInput) {
        const prodLimit = await getProductAlertLimit();
        prodAlertLimitInput.value = prodLimit;
      }

      await this.renderCategoriesManager();
    } catch (err) {
      console.error('Error rendering backup status:', err);
    }
  },

  async renderCategoriesManager() {
    const listEl = document.getElementById('productCategoriesList');
    const badgeEl = document.getElementById('productCategoriesCountBadge');
    if (!listEl) return;

    const [categories, inventory] = await Promise.all([
      getProductCategories(),
      getAllInventory(),
    ]);

    const countByCat = {};
    for (const item of inventory) {
      const cat = String(item.category || '').trim();
      if (cat) countByCat[cat] = (countByCat[cat] || 0) + 1;
    }

    if (badgeEl) {
      badgeEl.textContent = `${UI.formatNumber(categories.length)} صنف معتمد`;
    }

    listEl.innerHTML = categories
      .map((cat) => {
        const count = countByCat[cat] || 0;
        const isEditing = this.editingCategoryName === cat;

        if (isEditing) {
          return `
            <div style="display: flex; flex-direction: column; gap: 8px; padding: 10px 12px; border: 1px solid var(--primary); border-radius: var(--radius-md); background: var(--bg-subtle, #f8fafc);">
              <input type="text" id="inlineEditCatInput" class="form-control" value="${UI.escapeHtml(cat)}" style="padding: 6px 10px; font-size: 0.9rem;">
              <div style="display: flex; gap: 6px; justify-content: flex-end;">
                <button type="button" class="btn btn-primary btn-sm" data-old-cat="${UI.escapeHtml(cat)}" onclick="Backup.confirmRenameCategory(this.dataset.oldCat)">✓ حفظ</button>
                <button type="button" class="btn btn-secondary btn-sm" onclick="Backup.cancelRenameCategory()">إلغاء</button>
              </div>
            </div>
          `;
        }

        return `
          <div style="display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 10px 12px; border: 1px solid var(--border-light); border-radius: var(--radius-md); background: var(--bg-subtle, #f8fafc);">
            <div style="min-width: 0;">
              <div style="font-weight: 800; color: var(--text-primary); word-break: break-word;">🏷️ ${UI.escapeHtml(cat)}</div>
              <div style="font-size: 0.78rem; color: var(--text-muted); font-weight: 700;">${UI.formatNumber(count)} منتج بالمخزون</div>
            </div>
            <div style="display: flex; gap: 4px; flex-shrink: 0;">
              <button type="button" class="btn btn-secondary btn-sm" data-cat="${UI.escapeHtml(cat)}" onclick="Backup.startRenameCategory(this.dataset.cat)" title="تعديل اسم الصنف">✏️</button>
              <button type="button" class="btn btn-danger btn-sm" data-cat="${UI.escapeHtml(cat)}" onclick="Backup.handleDeleteCategory(this.dataset.cat)" title="حذف الصنف" ${categories.length <= 1 ? 'disabled' : ''}>🗑️</button>
            </div>
          </div>
        `;
      })
      .join('');
  },

  async handleAddProductCategory() {
    if (!Auth.isManager()) {
      UI.showToast('هذه الصلاحية للمدير فقط', 'error');
      return;
    }

    const input = document.getElementById('newProductCategoryInput');
    const name = (input ? input.value : '').trim();
    if (!name) {
      UI.showToast('يرجى إدخال اسم الصنف الجديد', 'error');
      return;
    }

    try {
      await addProductCategory(name);
      if (input) input.value = '';
      UI.showToast(`تمت إضافة صنف "${name}" بنجاح`, 'success');
      await this.renderCategoriesManager();
      await Warehouses.render();
      await Dashboard.renderProductAlerts();
    } catch (err) {
      UI.showToast(err.message || 'تعذر إضافة الصنف', 'error');
    }
  },

  startRenameCategory(catName) {
    this.editingCategoryName = catName;
    this.renderCategoriesManager().then(() => {
      const inp = document.getElementById('inlineEditCatInput');
      if (inp) {
        inp.focus();
        inp.select();
      }
    });
  },

  cancelRenameCategory() {
    this.editingCategoryName = null;
    this.renderCategoriesManager();
  },

  async confirmRenameCategory(oldName) {
    if (!Auth.isManager()) return;
    const inp = document.getElementById('inlineEditCatInput');
    const newName = (inp ? inp.value : '').trim();
    if (!newName) {
      UI.showToast('يرجى كتابة الاسم الجديد للصنف', 'error');
      return;
    }

    try {
      await renameProductCategory(oldName, newName);
      this.editingCategoryName = null;
      UI.showToast(`تم تعديل اسم الصنف إلى "${newName}"`, 'success');
      await this.renderCategoriesManager();
      await Warehouses.render();
      await Dashboard.renderProductAlerts();
    } catch (err) {
      UI.showToast(err.message || 'تعذر تعديل اسم الصنف', 'error');
    }
  },

  async handleDeleteCategory(catName) {
    if (!Auth.isManager()) return;
    const confirmed = await UI.confirmAction({
      title: `حذف الصنف: ${catName}`,
      message: `هل تريد حذف صنف "${catName}"؟ سيتم نقل أي منتجات تابعة له إلى الصنف الأول تلقائياً.`,
      confirmText: 'نعم، حذف الصنف',
      isDanger: true,
    });
    if (!confirmed) return;

    try {
      await deleteProductCategory(catName);
      if (this.editingCategoryName === catName) this.editingCategoryName = null;
      UI.showToast(`تم حذف الصنف "${catName}"`, 'success');
      await this.renderCategoriesManager();
      await Warehouses.render();
      await Dashboard.renderProductAlerts();
    } catch (err) {
      UI.showToast(err.message || 'تعذر حذف الصنف', 'error');
    }
  },

  setQuickSupplierAlertLimit(val) {
    const input = document.getElementById('settingSupplierAlertLimit');
    if (input) {
      input.value = val;
      input.focus();
    }
  },

  async handleSaveSupplierAlertSettings() {
    if (!Auth.isManager()) {
      UI.showToast('هذه الصلاحية للمدير فقط', 'error');
      return;
    }

    const input = document.getElementById('settingSupplierAlertLimit');
    const limit = UI.parseNumber(input ? input.value : 0);
    if (limit < 0) {
      UI.showToast('يرجى إدخال حد تنبيه صحيح (صفر فأكثر)', 'error');
      return;
    }

    await setSupplierAlertLimit(limit);
    UI.showToast(`تم حفظ حد تنبيه مديونية الموردين (${UI.formatCurrency(limit)}) بنجاح`, 'success');
    await Suppliers.render();
  },

  setQuickProductAlertLimit(val) {
    const input = document.getElementById('settingProductAlertLimit');
    if (input) {
      input.value = val;
      input.focus();
    }
  },

  async handleSaveProductAlertSettings() {
    if (!Auth.isManager()) {
      UI.showToast('هذه الصلاحية للمدير فقط', 'error');
      return;
    }

    const input = document.getElementById('settingProductAlertLimit');
    const limit = UI.parseNumber(input ? input.value : 0);
    if (limit < 0) {
      UI.showToast('يرجى إدخال حد تنبيه صحيح (صفر فأكثر)', 'error');
      return;
    }

    await setProductAlertLimit(limit);
    UI.showToast(`تم حفظ حد تنبيه نواقص المنتجات (${UI.formatNumber(limit)} قطعة) بنجاح`, 'success');
    await Dashboard.render();
    await Warehouses.render();
  },

  async handleExport() {
    const exportBtn = document.getElementById('exportBackupBtn');
    try {
      UI.setButtonLoading(exportBtn, true);

      const dbData = await exportDatabase();
      const jsonString = JSON.stringify(dbData, null, 2);
      const dateStr = UI.getTodayDate();
      const fileName = `نسخة_احتياطية_كاملة_شكك_ومبيعات_${dateStr}.json`;

      UI.downloadBlobFile(fileName, jsonString, 'application/json;charset=utf-8;');

      UI.setButtonLoading(exportBtn, false);
      UI.showToast('تم تصدير النسخة الاحتياطية الكاملة في ملف واحد بنجاح', 'success');
    } catch (err) {
      UI.setButtonLoading(exportBtn, false);
      console.error('Error exporting backup:', err);
      UI.showToast('حدث خطأ أثناء تصدير النسخة الاحتياطية', 'error');
    }
  },

  async handleFileSelect(e) {
    const file = e.target.files[0];
    if (!file) return;
    e.target.value = '';

    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const parsed = JSON.parse(event.target.result);

        if (!parsed || !Array.isArray(parsed.customers)) {
          UI.showToast('الملف المختار لا يحتوي على بنية بيانات صحيحة', 'error');
          return;
        }

        const countCustomers = (parsed.customers || []).length;
        const countProducts = (parsed.products || []).length;
        const countInv = (parsed.inventory || []).length;
        const countPur = (parsed.purchases || []).length;

        const confirmed = await UI.confirmAction({
          title: 'تأكيد استعادة النسخة الاحتياطية الكاملة',
          message: `تحتوي النسخة على (${countCustomers} عميل، ${countProducts} معاملة شكك، ${countInv} صنف مخزون، ${countPur} سجل مشتريات). سيتم استبدال البيانات الحالية بالكامل.`,
          confirmText: 'نعم، استبدال واستيراد البيانات',
          cancelText: 'إلغاء',
          isDanger: true,
        });

        if (!confirmed) return;

        await importDatabase(parsed);
        UI.showToast('تمت استعادة النسخة الاحتياطية الكاملة بنجاح في IndexedDB', 'success');

        App.currentCustomerId = null;
        App.currentSupplierId = null;
        CustomerProducts.currentCustomerId = null;
        Suppliers.currentSupplierId = null;

        await this.renderStatus();
        await Dashboard.render();
        await Sales.render();
        await Customers.render();
        await Warehouses.render();
        await Suppliers.render();
        await Reports.render();
        if (typeof Treasuries !== 'undefined') await Treasuries.render();
        if (typeof Budget !== 'undefined' && Auth.isManager()) await Budget.render();
        if (typeof Archive !== 'undefined') {
          Archive.selectedBatchId = null;
          await Archive.render();
        }
        Auth.settings = await getAuthSettings();
        Auth.applyRolePermissions();
      } catch (err) {
        console.error('Error parsing JSON backup file:', err);
        UI.showToast('تعذر قراءة ملف النسخة الاحتياطية', 'error');
      }
    };

    reader.readAsText(file, 'utf-8');
  },

  async handleSeedDemoData() {
    const confirmed = await UI.confirmAction({
      title: 'تعبئة بيانات تجريبية شاملة',
      message: 'هل ترغب في إضافة بيانات نموذجية (عملاء شكك، مخازن، أصناف، موردين، ومبيعات) لتجربة النسخة الاحترافية؟',
      confirmText: 'نعم، تعبئة البيانات',
      cancelText: 'إلغاء',
      isDanger: false,
    });

    if (!confirmed) return;

    try {
      await seedInitialDemoData();
      UI.showToast('تمت إضافة البيانات التجريبية بنجاح', 'success');

      await this.renderStatus();
      await Dashboard.render();
      await Sales.render();
      await Customers.render();
      await Warehouses.render();
      await Suppliers.render();
      await Reports.render();
      if (typeof Treasuries !== 'undefined') await Treasuries.render();
      if (typeof Budget !== 'undefined' && Auth.isManager()) await Budget.render();
      if (typeof Archive !== 'undefined') {
        Archive.selectedBatchId = null;
        await Archive.render();
      }
    } catch (err) {
      console.error('Error seeding demo data:', err);
      UI.showToast('حدث خطأ أثناء إضافة البيانات النموذجية', 'error');
    }
  },

  async handleClearDatabase() {
    const confirmed = await UI.confirmAction({
      title: 'تحذير: مسح كافة بيانات النظام',
      message: 'هل أنت متأكد تمامًا من مسح جميع البيانات (العملاء، المخازن، الموردين، المبيعات، والأرباح) نهائيًا؟',
      confirmText: 'مسح كل البيانات نهائيًا',
      cancelText: 'تراجع',
      isDanger: true,
    });

    if (!confirmed) return;

    try {
      await clearAllDatabase();
      UI.showToast('تم مسح جميع البيانات بنجاح', 'warning');

      App.currentCustomerId = null;
      App.currentSupplierId = null;
      CustomerProducts.currentCustomerId = null;
      Suppliers.currentSupplierId = null;

      Auth.settings = await getAuthSettings();
      Auth.applyRolePermissions();

      await this.renderStatus();
      await Dashboard.render();
      await Sales.render();
      await Customers.render();
      await Warehouses.render();
      await Suppliers.render();
      await Reports.render();
      if (typeof Treasuries !== 'undefined') await Treasuries.render();
      if (typeof Budget !== 'undefined' && Auth.isManager()) await Budget.render();
      if (typeof Archive !== 'undefined') {
        Archive.selectedBatchId = null;
        await Archive.render();
      }

      App.navigateTo('dashboard');
    } catch (err) {
      console.error('Error clearing database:', err);
      UI.showToast('حدث خطأ أثناء مسح البيانات', 'error');
    }
  },
};
