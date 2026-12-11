/**
 * ==========================================================================
 * Customers Controller - إدارة العملاء وحسابات الشكك
 * ==========================================================================
 */

const Customers = {
  searchQuery: '',
  sortOrder: 'debt-desc',
  debtFilter: 'all',

  /**
   * تهيئة صفحة العملاء
   */
  async init() {
    this.bindEvents();
    await this.render();
  },

  /**
   * تغيير فلتر حالة المديونية
   */
  setDebtFilter(filter) {
    this.debtFilter = filter;
    
    // تحديث شكل الأزرار
    document.querySelectorAll('#customersDebtFilterChips .filter-chip').forEach((btn) => {
      if (btn.getAttribute('data-filter') === filter) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    this.render();
  },

  /**
   * تغيير ترتيب القائمة
   */
  setSortOrder(order) {
    this.sortOrder = order;
    this.render();
  },

  /**
   * ربط الأحداث للفلاتر والنماذج
   */
  bindEvents() {
    // بحث صفحة العملاء
    const searchInput = document.getElementById('customersSearchInput');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        this.searchQuery = (e.target.value || '').trim();
        this.render();
      });
    }

    // نموذج إضافة عميل جديد
    const addCustomerForm = document.getElementById('addCustomerForm');
    if (addCustomerForm) {
      addCustomerForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleAddCustomerSubmit();
      });
    }

    // نموذج تعديل بيانات عميل
    const editCustomerForm = document.getElementById('editCustomerForm');
    if (editCustomerForm) {
      editCustomerForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleEditCustomerSubmit();
      });
    }
  },

  /**
   * رسم قائمة العملاء
   */
  async render() {
    const gridEl = document.getElementById('customersGrid');
    const counterEl = document.getElementById('customersCounterBar');
    if (!gridEl) return;

    try {
      const allCustomers = await getCustomersWithDebtSummary();
      let customers = [...allCustomers];

      // 1. تطبيق فلترة حالة المديونية
      if (this.debtFilter === 'debt') {
        customers = customers.filter((c) => (c.totalDebt || 0) > 0);
      } else if (this.debtFilter === 'cleared') {
        customers = customers.filter((c) => (c.totalDebt || 0) <= 0);
      }

      // 2. تطبيق فلترة البحث مع تطبيع النصوص العربية
      if (this.searchQuery) {
        const normQ = UI.normalizeText(this.searchQuery);
        customers = customers.filter((c) => {
          const normName = UI.normalizeText(c.name);
          const normVehicle = UI.normalizeText(c.vehicle);
          const normPhone = UI.normalizeText(c.phone);
          return normName.includes(normQ) || normVehicle.includes(normQ) || normPhone.includes(normQ);
        });
      }

      // 3. تطبيق الفرز والترتيب
      switch (this.sortOrder) {
        case 'debt-desc':
          customers.sort((a, b) => (b.totalDebt || 0) - (a.totalDebt || 0));
          break;
        case 'debt-asc':
          customers.sort((a, b) => (a.totalDebt || 0) - (b.totalDebt || 0));
          break;
        case 'name-asc':
          customers.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ar'));
          break;
        case 'newest':
          customers.sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
          break;
        default:
          customers.sort((a, b) => (b.totalDebt || 0) - (a.totalDebt || 0));
      }

      // تحديث شريط العداد
      if (counterEl) {
        let label = `عرض ${customers.length} من أصل ${allCustomers.length} عميل`;
        if (this.debtFilter === 'debt') label += ' (العملاء الذين عليهم مديونية فقط)';
        if (this.debtFilter === 'cleared') label += ' (الحسابات الخالصة)';
        if (this.searchQuery) label += ` • نتائج البحث عن "${this.searchQuery}"`;
        counterEl.textContent = label;
      }

      if (customers.length === 0) {
        gridEl.innerHTML = `
          <div class="empty-state" style="grid-column: 1 / -1;">
            <div class="empty-state-icon">👥</div>
            <div class="empty-state-title">لا يوجد عملاء مطابقين للفلترة المحددة</div>
            <div class="empty-state-text">
              ${this.searchQuery ? `لم نجد أي عميل يطابق بحثك "${UI.escapeHtml(this.searchQuery)}".` : 'لا توجد بيانات مطابقة للشروط المختارة.'}
            </div>
            <button class="btn btn-primary" onclick="Customers.openAddCustomerModal()">+ إضافة عميل جديد</button>
          </div>
        `;
        return;
      }

      gridEl.innerHTML = customers
        .map((c) => {
          const isDebtor = (c.totalDebt || 0) > 0;
          const debtColor = isDebtor ? 'var(--danger)' : 'var(--success)';
          const safePhone = UI.escapeHtml(c.phone || '');

          return `
            <div class="customer-card" id="customerCard_${c.id}">
              <div>
                <div class="customer-card-header">
                  <div>
                    <h3 class="customer-card-name">${UI.escapeHtml(c.name)}</h3>
                    <div class="customer-card-vehicle">
                      <span>🚛 ${UI.escapeHtml(c.vehicle || 'شاحنة نقل غير محددة')}</span>
                    </div>
                    ${
                      c.phone
                        ? `<div class="customer-card-phone">
                            <a href="tel:${safePhone}" style="color: inherit; text-decoration: none;"><span>📞</span> ${safePhone}</a>
                          </div>`
                        : ''
                    }
                  </div>
                </div>

                <div class="customer-card-debt-box" style="margin-top: 14px;">
                  <span class="customer-debt-label">إجمالي الشكك المستحقة:</span>
                  <span class="customer-debt-amount" style="color: ${debtColor};">
                    ${UI.formatCurrency(c.totalDebt || 0)}
                  </span>
                </div>
              </div>

              <div class="customer-card-actions">
                <button class="btn btn-primary" onclick="App.navigateToCustomer(${c.id})" title="عرض كشف الحساب">
                  <span>فتح الحساب</span> 🡸
                </button>
                <button class="btn btn-secondary btn-icon" onclick="Customers.openEditCustomerModal(${c.id})" title="تعديل بيانات العميل">
                  ✏️
                </button>
                <button class="btn btn-danger btn-delete-cust" onclick="Customers.deleteCustomerPrompt(${c.id})" title="حذف العميل">
                  🗑️ حذف
                </button>
              </div>
            </div>
          `;
        })
        .join('');
    } catch (err) {
      console.error('Error rendering customers list:', err);
      UI.showToast('حدث خطأ أثناء تحميل قائمة العملاء', 'error');
    }
  },

  /**
   * فتح نافذة إضافة عميل
   */
  openAddCustomerModal() {
    const form = document.getElementById('addCustomerForm');
    if (form) form.reset();
    UI.openModal('addCustomerModal');

    setTimeout(() => {
      const nameInput = document.getElementById('newCustomerName');
      if (nameInput) nameInput.focus();
    }, 150);
  },

  /**
   * معالجة حفظ العميل الجديد مع التحقق
   */
  async handleAddCustomerSubmit() {
    if (this._isSaving) return;
    const nameInput = document.getElementById('newCustomerName');
    const vehicleInput = document.getElementById('newCustomerVehicle');
    const phoneInput = document.getElementById('newCustomerPhone');
    const submitBtn = document.getElementById('saveCustomerBtn');

    const name = (nameInput.value || '').trim();
    const vehicle = (vehicleInput.value || '').trim();
    const phone = (phoneInput.value || '').trim();

    // التحقق من صحة المدخلات
    if (!name) {
      UI.showToast('يرجى إدخال اسم العميل بشكل صحيح', 'error');
      nameInput.focus();
      return;
    }

    this._isSaving = true;
    try {
      UI.setButtonLoading(submitBtn, true);

      await addCustomer({
        name,
        vehicle,
        phone,
      });

      UI.setButtonLoading(submitBtn, false);
      UI.closeModal('addCustomerModal');
      UI.showToast(`تمت إضافة العميل "${name}" بنجاح`, 'success');

      // تحديث العملاء والداشبورد
      await this.render();
      await Dashboard.render();
    } catch (err) {
      UI.setButtonLoading(submitBtn, false);
      console.error('Error saving customer:', err);
      UI.showToast('تعذر حفظ بيانات العميل في قاعدة البيانات', 'error');
    } finally {
      this._isSaving = false;
    }
  },

  /**
   * فتح نافذة تعديل بيانات العميل
   */
  async openEditCustomerModal(id) {
    try {
      const cust = await getCustomer(id);
      if (!cust) return;

      document.getElementById('editCustomerId').value = cust.id;
      document.getElementById('editCustomerName').value = cust.name;
      document.getElementById('editCustomerVehicle').value = cust.vehicle || '';
      document.getElementById('editCustomerPhone').value = cust.phone || '';

      UI.openModal('editCustomerModal');
    } catch (err) {
      console.error('Error fetching customer for edit:', err);
    }
  },

  /**
   * حفظ تعديل بيانات العميل
   */
  async handleEditCustomerSubmit() {
    if (this._isSaving) return;
    const id = document.getElementById('editCustomerId').value;
    const name = document.getElementById('editCustomerName').value.trim();
    const vehicle = document.getElementById('editCustomerVehicle').value.trim();
    const phone = document.getElementById('editCustomerPhone').value.trim();
    const submitBtn = document.getElementById('updateCustomerBtn');

    if (!name) {
      UI.showToast('يرجى إدخال اسم العميل', 'error');
      return;
    }

    this._isSaving = true;
    try {
      UI.setButtonLoading(submitBtn, true);

      await updateCustomer({
        id,
        name,
        vehicle,
        phone,
      });

      UI.setButtonLoading(submitBtn, false);
      UI.closeModal('editCustomerModal');
      UI.showToast(`تم تحديث بيانات العميل بنجاح`, 'success');

      // تحديث القوائم والداشبورد
      await this.render();
      await Dashboard.render();

      // إذا كنا داخل صفحة تفاصيل العميل، نقوم بتحديث الترويسة
      if (App.currentCustomerId === Number(id)) {
        await CustomerProducts.renderCustomerHeader(Number(id));
      }
    } catch (err) {
      UI.setButtonLoading(submitBtn, false);
      console.error('Error updating customer:', err);
      UI.showToast('تعذر تحديث بيانات العميل', 'error');
    } finally {
      this._isSaving = false;
    }
  },

  /**
   * حذف عميل مع كافة طلباته ومنتجاته بعد التأكيد
   */
  async deleteCustomerPrompt(customerId, customerName) {
    let name = customerName;
    if (!name) {
      try {
        const cust = await getCustomer(customerId);
        if (cust) name = cust.name;
      } catch (e) {
        console.error(e);
      }
    }
    name = name || 'العميل';

    const confirmed = await UI.confirmAction({
      title: `حذف العميل: ${name}`,
      message: `تحذير: هل أنت متأكد من حذف العميل "${name}" نهائيًا؟ سيتم حذف جميع قطع الغيار والديون المسجلة على هذا الحساب ولا يمكن التراجع عن هذه الخطوة.`,
      confirmText: 'نعم، حذف الحساب نهائيًا',
      cancelText: 'إلغاء',
      isDanger: true,
    });

    if (!confirmed) return;

    try {
      await deleteCustomerCascade(customerId);
      UI.showToast(`تم حذف العميل "${name}" وكافة حساباته بنجاح`, 'success');

      // إذا كان المستخدم في صفحة هذا العميل، نعيده إلى شاشة العملاء
      if (App.currentCustomerId === Number(customerId)) {
        App.navigateTo('customers');
      } else {
        await this.render();
        await Dashboard.render();
      }
    } catch (err) {
      console.error('Error deleting customer:', err);
      UI.showToast('حدث خطأ أثناء حذف العميل', 'error');
    }
  },
};
