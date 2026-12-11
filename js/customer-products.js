/**
 * ==========================================================================
 * Customer Products Controller - إدارة قطع غيار ومنتجات حساب العميل
 * عرض المنتجات والمسحوبات والدفعات المسددة مباشرة بالاسم والتاريخ والسعر
 * ==========================================================================
 */

const CustomerProducts = {
  currentCustomerId: null,
  currentCustomerName: '',
  tableSearchQuery: '',

  /**
   * تهيئة قسم تفاصيل العميل والمنتجات
   */
  async init() {
    this.bindEvents();
  },

  /**
   * ربط أحداث النماذج والإجراءات
   */
  bindEvents() {
    // نموذج إضافة صنف / قطعة غيار للحساب
    const addProductForm = document.getElementById('addProductForm');
    if (addProductForm) {
      addProductForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSaveProductSubmit();
      });
    }

    // نموذج تعديل صنف مسجل
    const editProductForm = document.getElementById('editProductForm');
    if (editProductForm) {
      editProductForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleUpdateProductSubmit();
      });
    }

    // نموذج تسجيل دفعة مسددة / سداد نقدي
    const addPaymentForm = document.getElementById('addPaymentForm');
    if (addPaymentForm) {
      addPaymentForm.addEventListener('submit', (e) => {
        e.preventDefault();
        this.handleSavePaymentSubmit();
      });
    }

    // زر طباعة كشف الحساب
    const printStatementBtn = document.getElementById('printStatementBtn');
    if (printStatementBtn) {
      printStatementBtn.addEventListener('click', () => {
        this.openPrintStatementModal();
      });
    }
  },

  /**
   * تصفية جدول مسحوبات العميل فورياً
   */
  handleTableSearch(query) {
    this.tableSearchQuery = (query || '').trim();
    if (this.currentCustomerId) {
      this.renderCustomerProducts(this.currentCustomerId);
    }
  },

  /**
   * توليد صفحة كشف الحساب الرسمية المعتمدة
   */
  generateStatementHtmlString(customer, products, totalDebt) {
    const formattedToday = UI.formatDate(UI.getTodayDate());
    const storeName = (typeof Auth !== 'undefined' && Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts';
    
    let totalPurchases = 0;
    let totalPayments = 0;

    const rows = products.map((p, idx) => {
      const price = Number(p.price) || 0;
      if (price >= 0) totalPurchases += price;
      else totalPayments += Math.abs(price);

      const isPayment = price < 0 || p.type === 'payment';
      const dateStr = UI.formatDate(p.date || p.createdAt);
      const rowStyle = isPayment ? 'background-color: #f0fdf4;' : '';
      const priceColor = isPayment ? '#059669' : '#b91c1c';
      const pricePrefix = isPayment ? '- ' : '';
      const icon = isPayment ? '💵 ' : '';

      return `
        <tr style="${rowStyle}">
          <td style="text-align: center; font-weight: bold; width: 45px;">${idx + 1}</td>
          <td style="font-weight: 700; color: #0f172a; white-space: pre-wrap; word-break: break-word;">${icon}${UI.escapeHtml(p.name)}</td>
          <td style="text-align: center; font-family: monospace; font-size: 0.95rem; white-space: nowrap;">${dateStr}</td>
          <td style="text-align: left; font-weight: 800; color: ${priceColor}; font-family: monospace; font-size: 1.05rem; white-space: nowrap;">
            ${pricePrefix}${UI.formatCurrency(Math.abs(price))}
          </td>
        </tr>
      `;
    }).join('');

    return `
      <div class="printable-sheet" id="invoicePrintSheet">
        <!-- الترويسة الرئيسية -->
        <div class="statement-header">
          <div class="statement-title-group">
            <h2>${UI.escapeHtml(storeName)}</h2>
            <p>لتجارة وتوزيع قطع غيار سيارات النقل الثقيل • كشف حساب شكك</p>
          </div>
          <div class="statement-badge">
            <div><strong>تاريخ الطباعة:</strong> ${formattedToday}</div>
            <div><strong>رقم الحساب:</strong> #${customer.id}</div>
          </div>
        </div>

        <!-- بيانات العميل والشاحنة -->
        <div class="statement-client-info">
          <div class="statement-info-item">
            <label>اسم العميل / الورشة:</label>
            <span>${UI.escapeHtml(customer.name)}</span>
          </div>
          <div class="statement-info-item">
            <label>نوع الشاحنة / السيارة:</label>
            <span>🚛 ${UI.escapeHtml(customer.vehicle || 'شاحنة نقل ثقيل')}</span>
          </div>
          <div class="statement-info-item">
            <label>رقم الهاتف للتواصل:</label>
            <span>📞 ${UI.escapeHtml(customer.phone || 'غير مسجل')}</span>
          </div>
        </div>

        <!-- جدول المسحوبات والأصناف -->
        <table class="statement-table">
          <thead>
            <tr>
              <th style="width: 45px; text-align: center;">#</th>
              <th>اسم قطعة الغيار / المعاملة</th>
              <th style="text-align: center; width: 140px;">تاريخ المعاملة</th>
              <th style="text-align: left; width: 140px;">القيمة</th>
            </tr>
          </thead>
          <tbody>
            ${rows || `<tr><td colspan="4" style="text-align: center; padding: 20px; color: #64748b;">لا توجد أصناف أو مسحوبات مسجلة</td></tr>`}
          </tbody>
        </table>

        <!-- ملخص الحساب -->
        ${totalPayments > 0 ? `
          <div style="display: flex; justify-content: space-between; background: #f8fafc; border: 1px solid #cbd5e1; padding: 8px 16px; border-radius: 6px; margin-bottom: 12px; font-size: 0.9rem; font-weight: bold;">
            <div>إجمالي المسحوبات: <span style="color: #b91c1c;">${UI.formatCurrency(totalPurchases)}</span></div>
            <div>إجمالي المسدد: <span style="color: #059669;">- ${UI.formatCurrency(totalPayments)}</span></div>
          </div>
        ` : ''}

        <!-- إجمالي المديونية المستحقة الصافية -->
        <div class="statement-total-bar">
          <div class="total-title">
            <span>صافي الشكك المستحقة:</span>
            <span style="font-size: 0.85rem; font-weight: normal; margin-right: 8px;">(${products.length} معاملة مسجلة)</span>
          </div>
          <div class="total-num">${UI.formatCurrency(totalDebt)}</div>
        </div>

        <!-- التوقيعات والاعتماد -->
        <div class="statement-signatures">
          <div class="statement-sig-box">
            <span>توقيع العميل / المستلم</span>
            <div class="statement-sig-line"></div>
          </div>
          <div class="statement-sig-box">
            <span>ختم وتوقيع الإدارة (${UI.escapeHtml(storeName)})</span>
            <div class="statement-sig-line"></div>
          </div>
        </div>
      </div>
    `;
  },

  /**
   * فتح نافذة معاينة كشف الحساب
   */
  async openPrintStatementModal() {
    if (!this.currentCustomerId) {
      UI.showToast('يرجى اختيار عميل أولاً', 'error');
      return;
    }

    try {
      const customer = await getCustomer(this.currentCustomerId);
      const products = await getProductsByCustomer(this.currentCustomerId);
      const totalDebt = await getCustomerTotalDebt(this.currentCustomerId);

      if (!customer) {
        UI.showToast('لم يتم العثور على بيانات العميل', 'error');
        return;
      }

      const area = document.getElementById('printableStatementArea');
      if (area) {
        area.innerHTML = this.generateStatementHtmlString(customer, products, totalDebt);
      }

      UI.openModal('printStatementModal');
    } catch (err) {
      console.error('Error preparing statement for print:', err);
      UI.showToast('حدث خطأ أثناء إعداد كشف الحساب', 'error');
    }
  },

  /**
   * تنفيذ الطباعة المباشرة عبر iframe المعزول لتجاوز قيود البيئات المختلفة
   */
  async executeDirectPrint() {
    if (!this.currentCustomerId) return;

    try {
      const customer = await getCustomer(this.currentCustomerId);
      const products = await getProductsByCustomer(this.currentCustomerId);
      const totalDebt = await getCustomerTotalDebt(this.currentCustomerId);
      if (!customer) return;

      const bodyHtml = this.generateStatementHtmlString(customer, products, totalDebt);
      UI.executeIframePrint(`كشف حساب - ${customer.name}`, bodyHtml);
    } catch (err) {
      console.error('Error executing print:', err);
      window.print();
    }
  },

  /**
   * نسخ كشف الحساب بصيغة نصية منسقة للواتساب
   */
  async copyStatementToWhatsApp() {
    if (!this.currentCustomerId) return;

    try {
      const customer = await getCustomer(this.currentCustomerId);
      const products = await getProductsByCustomer(this.currentCustomerId);
      const totalDebt = await getCustomerTotalDebt(this.currentCustomerId);

      const today = new Date();
      const formattedToday = `${today.getFullYear()}/${String(today.getMonth() + 1).padStart(2, '0')}/${String(today.getDate()).padStart(2, '0')}`;

      const storeName = (typeof Auth !== 'undefined' && Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts';
      let msg = `*${storeName}*\n`;
      msg += `📄 *كشف حساب شكك ومسحوبات*\n`;
      msg += `---------------------------------\n`;
      msg += `👤 *العميل:* ${customer.name}\n`;
      if (customer.vehicle) msg += `🚛 *الشاحنة:* ${customer.vehicle}\n`;
      msg += `📅 *التاريخ:* ${formattedToday}\n`;
      msg += `---------------------------------\n`;
      msg += `*بيان قطع الغيار والمسحوبات:*\n`;

      if (products.length === 0) {
        msg += `(لا توجد مسحوبات أو معاملات مسجلة)\n`;
      } else {
        products.forEach((p, idx) => {
          const dateStr = UI.formatDate(p.date || p.createdAt);
          const price = Number(p.price) || 0;
          if (price < 0 || p.type === 'payment') {
            msg += `${idx + 1}. 💵 [دفعة نقدية مسددة]: ${p.name} | 📅 ${dateStr} | 💰 -${UI.formatCurrency(Math.abs(price))}\n`;
          } else {
            msg += `${idx + 1}. 🔧 ${p.name} | 📅 ${dateStr} | 💰 ${UI.formatCurrency(price)}\n`;
          }
        });
      }

      msg += `---------------------------------\n`;
      msg += `🔴 *صافي المبلغ المستحق:* ${UI.formatCurrency(totalDebt)}\n`;
      msg += `---------------------------------\n`;
      msg += `شكراً لتعاملكم معنا ✨`;

      // نسخ للحافظة
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(msg);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = msg;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }

      UI.showToast('تم نسخ كشف الحساب بنجاح! يمكنك لصقه وإرساله عبر الواتساب', 'success');
    } catch (err) {
      console.error('Error copying statement to WhatsApp:', err);
      UI.showToast('تعذر نسخ كشف الحساب', 'error');
    }
  },

  /**
   * تنزيل كشف الحساب كملف HTML مستقل قابل للفتح والحفظ والطباعة في أي جهاز
   */
  async downloadStatementHtml() {
    if (!this.currentCustomerId) return;

    try {
      const customer = await getCustomer(this.currentCustomerId);
      const products = await getProductsByCustomer(this.currentCustomerId);
      const totalDebt = await getCustomerTotalDebt(this.currentCustomerId);
      if (!customer) return;

      const storeName = (typeof Auth !== 'undefined' && Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts';
      const bodyHtml = this.generateStatementHtmlString(customer, products, totalDebt);
      const htmlContent = UI.buildStandaloneHtmlDoc(`كشف حساب - ${customer.name} - ${storeName}`, bodyHtml);
      const sanitized = (customer.name || 'عميل').replace(/[\\/:*?"<>|\s]+/g, '_').trim();
      const todayIso = UI.getTodayDate();

      UI.downloadBlobFile(`كشف_حساب_${sanitized}_${todayIso}.html`, htmlContent, 'text/html;charset=utf-8');
      UI.showToast('تم تنزيل كشف الحساب على جهازك بنجاح', 'success');
    } catch (err) {
      console.error('Error downloading statement HTML:', err);
      UI.showToast('تعذر تنزيل ملف كشف الحساب', 'error');
    }
  },

  /**
   * تصدير كشف حساب العميل إلى ملف Excel (.xls) منسق ومجهز
   */
  async exportStatementToExcel() {
    if (!this.currentCustomerId) {
      UI.showToast('يرجى اختيار عميل أولاً', 'error');
      return;
    }

    try {
      const customer = await getCustomer(this.currentCustomerId);
      const products = await getProductsByCustomer(this.currentCustomerId);
      const totalDebt = await getCustomerTotalDebt(this.currentCustomerId);

      if (!customer) {
        UI.showToast('لم يتم العثور على بيانات العميل', 'error');
        return;
      }

      const todayIso = UI.getTodayDate();
      const formattedToday = UI.formatDate(todayIso);

      let rowsHtml = '';
      products.forEach((p, idx) => {
        const price = Number(p.price) || 0;
        const dateStr = UI.formatDate(p.date || p.createdAt);
        const isPayment = price < 0 || p.type === 'payment';
        const color = isPayment ? '#059669' : '#b91c1c';
        const label = isPayment ? `[دفعة مسددة] ${UI.escapeHtml(p.name)}` : UI.escapeHtml(p.name);
        const sign = isPayment ? '-' : '';

        rowsHtml += `
          <tr>
            <td style="text-align: center; border: 1px solid #cbd5e1; padding: 8px;">${idx + 1}</td>
            <td style="text-align: right; border: 1px solid #cbd5e1; padding: 8px; font-weight: bold;">${label}</td>
            <td style="text-align: center; border: 1px solid #cbd5e1; padding: 8px;">${dateStr}</td>
            <td style="text-align: left; border: 1px solid #cbd5e1; padding: 8px; font-weight: bold; color: ${color};">${sign}${Math.abs(price).toFixed(2)}</td>
          </tr>
        `;
      });

      const storeName = (typeof Auth !== 'undefined' && Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts';
      const excelTemplate = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40" dir="rtl">
        <head>
          <meta http-equiv="Content-Type" content="text/html; charset=utf-8" />
          <!--[if gte mso 9]>
          <xml>
            <x:ExcelWorkbook>
              <x:ExcelWorksheets>
                <x:ExcelWorksheet>
                  <x:Name>كشف الحساب</x:Name>
                  <x:WorksheetOptions>
                    <x:DisplayRightToLeft/>
                  </x:WorksheetOptions>
                </x:ExcelWorksheet>
              </x:ExcelWorksheets>
            </x:ExcelWorkbook>
          </xml>
          <![endif]-->
          <style>
            body { font-family: 'Segoe UI', Tahoma, Arial, sans-serif; direction: rtl; }
            table { border-collapse: collapse; width: 100%; }
            .header-title { font-size: 18pt; font-weight: bold; text-align: center; color: #0f172a; }
            .header-subtitle { font-size: 12pt; text-align: center; color: #475569; }
            .info-label { font-weight: bold; background-color: #f1f5f9; border: 1px solid #cbd5e1; padding: 6px 10px; }
            .info-value { border: 1px solid #cbd5e1; padding: 6px 10px; }
            .th-head { background-color: #0f172a; color: #ffffff; font-weight: bold; border: 1px solid #0f172a; padding: 10px; }
            .total-row { background-color: #0f172a; color: #ffffff; font-weight: bold; font-size: 13pt; }
          </style>
        </head>
        <body>
          <table>
            <tr>
              <td colspan="4" class="header-title">${UI.escapeHtml(storeName)}</td>
            </tr>
            <tr>
              <td colspan="4" class="header-subtitle">كشف حساب شكك ومسحوبات</td>
            </tr>
            <tr><td colspan="4"></td></tr>
            <tr>
              <td class="info-label">اسم العميل:</td>
              <td class="info-value" colspan="3"><strong>${UI.escapeHtml(customer.name)}</strong></td>
            </tr>
            <tr>
              <td class="info-label">نوع الشاحنة / السيارة:</td>
              <td class="info-value">🚛 ${UI.escapeHtml(customer.vehicle || 'شاحنة نقل')}</td>
              <td class="info-label">رقم الهاتف:</td>
              <td class="info-value">📞 ${UI.escapeHtml(customer.phone || 'غير مسجل')}</td>
            </tr>
            <tr>
              <td class="info-label">تاريخ استخراج الكشف:</td>
              <td class="info-value">${formattedToday}</td>
              <td class="info-label">عدد المعاملات:</td>
              <td class="info-value">${products.length} معاملة</td>
            </tr>
            <tr><td colspan="4"></td></tr>
            <thead>
              <tr>
                <th class="th-head" style="width: 50px; text-align: center;">#</th>
                <th class="th-head" style="text-align: right;">اسم قطعة الغيار / المعاملة</th>
                <th class="th-head" style="width: 140px; text-align: center;">تاريخ المعاملة</th>
                <th class="th-head" style="width: 140px; text-align: left;">القيمة (ج.م)</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml || `<tr><td colspan="4" style="text-align: center; padding: 15px;">لا توجد معاملات مسجلة</td></tr>`}
            </tbody>
            <tfoot>
              <tr>
                <td colspan="3" class="total-row" style="text-align: right; padding: 10px; border: 1px solid #0f172a;">صافي الشكك المستحقة:</td>
                <td class="total-row" style="text-align: left; padding: 10px; color: #38bdf8; border: 1px solid #0f172a;">${totalDebt.toFixed(2)} ج.م</td>
              </tr>
            </tfoot>
          </table>
        </body>
        </html>
      `;

      const sanitizedName = (customer.name || 'عميل').replace(/[\\/:*?"<>|\s]+/g, '_').trim();
      UI.downloadBlobFile(`كشف_حساب_${sanitizedName}_${todayIso}.xls`, '\uFEFF' + excelTemplate, 'application/vnd.ms-excel;charset=utf-8');

      UI.showToast('تم تصدير كشف الحساب إلى Excel بنجاح 📊', 'success');
    } catch (err) {
      console.error('Error exporting statement to Excel:', err);
      UI.showToast('حدث خطأ أثناء تصدير ملف Excel', 'error');
    }
  },

  /**
   * تصدير كشف حساب العميل إلى ملف CSV مع ترميز UTF-8 لدعم اللغة العربية
   */
  async exportStatementToCSV() {
    if (!this.currentCustomerId) {
      UI.showToast('يرجى اختيار عميل أولاً', 'error');
      return;
    }

    try {
      const customer = await getCustomer(this.currentCustomerId);
      const products = await getProductsByCustomer(this.currentCustomerId);
      const totalDebt = await getCustomerTotalDebt(this.currentCustomerId);

      if (!customer) {
        UI.showToast('لم يتم العثور على بيانات العميل', 'error');
        return;
      }

      const todayIso = UI.getTodayDate();
      const formattedToday = UI.formatDate(todayIso);

      // دالة لتغليف النصوص بفاصلات في صيغة CSV
      const escapeCsv = (str) => {
        if (str === null || str === undefined) return '""';
        const s = String(str).replace(/"/g, '""');
        return `"${s}"`;
      };

      const storeName = (typeof Auth !== 'undefined' && Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts';
      let csvContent = '\uFEFF'; // BOM لدعم العربية في Excel
      csvContent += `${escapeCsv(storeName)}\n`;
      csvContent += `${escapeCsv('كشف حساب شكك ومسحوبات')}\n`;
      csvContent += `${escapeCsv('العميل')},${escapeCsv(customer.name)},${escapeCsv('الشاحنة')},${escapeCsv(customer.vehicle || '-')}\n`;
      csvContent += `${escapeCsv('الهاتف')},${escapeCsv(customer.phone || '-')},${escapeCsv('تاريخ التصدير')},${escapeCsv(formattedToday)}\n\n`;

      csvContent += `${escapeCsv('م')},${escapeCsv('اسم قطعة الغيار / المعاملة')},${escapeCsv('تاريخ المعاملة')},${escapeCsv('القيمة (ج.م)')}\n`;

      products.forEach((p, idx) => {
        const price = Number(p.price) || 0;
        const dateStr = UI.formatDate(p.date || p.createdAt);
        const label = (price < 0 || p.type === 'payment') ? `[دفعة مسددة] ${p.name}` : p.name;
        csvContent += `${idx + 1},${escapeCsv(label)},${escapeCsv(dateStr)},${price.toFixed(2)}\n`;
      });

      csvContent += `\n${escapeCsv('')},${escapeCsv('صافي الشكك المستحقة')},${escapeCsv('')},${totalDebt.toFixed(2)}\n`;

      const sanitizedName = (customer.name || 'عميل').replace(/[\\/:*?"<>|\s]+/g, '_').trim();
      UI.downloadBlobFile(`كشف_حساب_${sanitizedName}_${todayIso}.csv`, csvContent, 'text/csv;charset=utf-8;');

      UI.showToast('تم تصدير كشف الحساب إلى CSV بنجاح 📄', 'success');
    } catch (err) {
      console.error('Error exporting statement to CSV:', err);
      UI.showToast('حدث خطأ أثناء تصدير ملف CSV', 'error');
    }
  },

  /**
   * نسخ كشف حساب العميل بتنسيق أنيق مجهز للمشاركة عبر تطبيق WhatsApp
   */
  async copyStatementForWhatsApp() {
    if (!this.currentCustomerId) {
      UI.showToast('يرجى اختيار عميل أولاً', 'error');
      return;
    }

    try {
      const customer = await getCustomer(this.currentCustomerId);
      const products = await getProductsByCustomer(this.currentCustomerId);

      if (!customer) {
        UI.showToast('لم يتم العثور على بيانات العميل', 'error');
        return;
      }

      let totalPurchases = 0;
      let totalPaid = 0;

      const storeName = (typeof Auth !== 'undefined' && Auth.settings && Auth.settings.storeName) || 'T-Heavy-Parts';
      const lines = [];
      lines.push(`*📋 كشف حساب شكك ومسحوبات*`);
      lines.push(`*${storeName}*`);
      lines.push(`────────────────────`);
      lines.push(`👤 *العميل:* ${customer.name}`);
      if (customer.vehicle) lines.push(`🚛 *الشاحنة / السيارة:* ${customer.vehicle}`);
      if (customer.phone) lines.push(`📞 *الهاتف:* ${customer.phone}`);
      lines.push(`📅 *تاريخ الاستخراج:* ${new Date().toLocaleDateString('ar-EG')}`);
      lines.push(`────────────────────`);
      lines.push(`*بيان المعاملات والمسحوبات:*`);

      if (products.length === 0) {
        lines.push(`(لا توجد مسحوبات أو معاملات مسجلة)`);
      } else {
        products.forEach((p, idx) => {
          const price = Number(p.price) || 0;
          const isPayment = price < 0 || p.type === 'payment';
          const dateStr = UI.formatDate(p.date || p.createdAt);

          if (isPayment) {
            totalPaid += Math.abs(price);
            lines.push(`${idx + 1}. 💵 *[دفعة مسددة]* ${p.name} (-${UI.formatCurrency(Math.abs(price))}) | 📅 ${dateStr}`);
          } else {
            totalPurchases += price;
            lines.push(`${idx + 1}. 🔧 ${p.name} (${UI.formatCurrency(price)}) | 📅 ${dateStr}`);
          }
        });
      }

      const netDebt = totalPurchases - totalPaid;

      lines.push(`────────────────────`);
      lines.push(`⚙️ *إجمالي المسحوبات:* ${UI.formatCurrency(totalPurchases)}`);
      if (totalPaid > 0) {
        lines.push(`💵 *إجمالي المسدد نقداً:* - ${UI.formatCurrency(totalPaid)}`);
      }
      lines.push(`💰 *صافي الشكك المتبقية المستحقة:* *${UI.formatCurrency(netDebt)}*`);
      lines.push(`────────────────────`);
      lines.push(`شكراً لتعاملكم معنا 🙏`);

      const fullText = lines.join('\n');

      await UI.copyAndShareWhatsApp(fullText, customer.phone || '');
    } catch (err) {
      console.error('Error copying statement for WhatsApp:', err);
      UI.showToast('تعذر نسخ كشف الحساب', 'error');
    }
  },

  /**
   * فتح وتحميل صفحة حساب العميل مع المنتجات
   */
  async openCustomerDetails(customerId) {
    this.currentCustomerId = Number(customerId);
    this.tableSearchQuery = '';
    const searchInput = document.getElementById('customerProductsSearchInput') || document.getElementById('productTableSearchInput');
    if (searchInput) searchInput.value = '';
    const directAmountEl = document.getElementById('directPayAmount');
    if (directAmountEl) directAmountEl.value = '';
    const directDateEl = document.getElementById('directPayDate');
    if (directDateEl) directDateEl.value = UI.getTodayDate();

    App.currentCustomerId = this.currentCustomerId;

    await this.renderCustomerHeader(this.currentCustomerId);
    await this.renderCustomerProducts(this.currentCustomerId);

    App.switchView('customer-details');
  },

  /**
   * رسم ترويسة العميل والملخص المالي وإجمالي مديونيته
   */
  async renderCustomerHeader(customerId) {
    try {
      const customer = await getCustomer(customerId);
      if (!customer) {
        UI.showToast('لم يتم العثور على بيانات العميل', 'error');
        App.navigateTo('customers');
        return;
      }

      this.currentCustomerName = customer.name || '';

      // جلب جميع الأصناف والمعاملات لحساب الملخص المالي
      const allProducts = await getProductsByCustomer(customerId);
      let totalPurchases = 0;
      let totalPaid = 0;
      let purchasesCount = 0;
      let paymentsCount = 0;

      allProducts.forEach((p) => {
        const price = Number(p.price) || 0;
        if (price >= 0) {
          totalPurchases += price;
          purchasesCount += 1;
        } else {
          totalPaid += Math.abs(price);
          paymentsCount += 1;
        }
      });

      const netDebt = totalPurchases - totalPaid;

      // تحديث عناصر الترويسة
      const nameEl = document.getElementById('customerDetailName');
      const vehicleEl = document.getElementById('customerDetailVehicle');
      const phoneEl = document.getElementById('customerDetailPhone');
      const debtValEl = document.getElementById('customerDetailTotalDebt');

      if (nameEl) nameEl.textContent = customer.name;
      if (vehicleEl) vehicleEl.textContent = customer.vehicle || 'شاحنة نقل ثقيل';
      if (phoneEl) {
        const safePhone = UI.escapeHtml(customer.phone || '');
        phoneEl.innerHTML = customer.phone
          ? `<a href="tel:${safePhone}" style="color: inherit; text-decoration: none;">📞 ${safePhone}</a>`
          : '📞 لا يوجد هاتف';
      }

      if (debtValEl) {
        debtValEl.textContent = UI.formatCurrency(netDebt);
        debtValEl.style.color = netDebt > 0 ? 'var(--danger)' : 'var(--success)';
      }

      // تحديث بطاقات الملخص المالي الثلاثي
      const totalPurchasesEl = document.getElementById('customerDetailTotalPurchases');
      const purchasesCountEl = document.getElementById('customerDetailPurchasesCount');
      const totalPaidEl = document.getElementById('customerDetailTotalPaid');
      const paymentsCountEl = document.getElementById('customerDetailPaymentsCount');
      const netDebtEl = document.getElementById('customerDetailNetDebt');

      if (totalPurchasesEl) totalPurchasesEl.textContent = UI.formatCurrency(totalPurchases);
      if (purchasesCountEl) purchasesCountEl.textContent = `${purchasesCount} صنف ومسحوبات مسجلة`;
      if (totalPaidEl) totalPaidEl.textContent = `- ${UI.formatCurrency(totalPaid)}`;
      if (paymentsCountEl) paymentsCountEl.textContent = `${paymentsCount} دفعة مسددة نقدًا`;
      if (netDebtEl) {
        netDebtEl.textContent = UI.formatCurrency(netDebt);
        netDebtEl.style.color = netDebt > 0 ? 'var(--danger)' : 'var(--success)';
      }

      // ضبط تاريخ اليوم لحقل السداد المباشر
      const directPayDateEl = document.getElementById('directPayDate');
      if (directPayDateEl && !directPayDateEl.value) {
        directPayDateEl.value = UI.getTodayDate();
      }

      // تحديث شريط المسار Breadcrumb
      UI.setBreadcrumbs([
        { label: 'الرئيسية', onclick: "App.navigateTo('dashboard')" },
        { label: 'سجل العملاء', onclick: "App.navigateTo('customers')" },
        { label: customer.name },
      ]);
    } catch (err) {
      console.error('Error rendering customer header:', err);
    }
  },

  /**
   * رسم جدول المنتجات وقطع الغيار والدفعات المسجلة على حساب العميل مباشرة
   * (اسم القطعة/الدفعة، التاريخ، السعر، الإجراءات)
   */
  async renderCustomerProducts(customerId) {
    const tableBody = document.getElementById('customerProductsTableBody');
    const tableFoot = document.getElementById('customerProductsTableFoot');
    if (!tableBody) return;

    try {
      const allProducts = await getProductsByCustomer(customerId);
      const activeProducts = allProducts.filter((p) => !p.isArchived);
      const archivedCount = allProducts.length - activeProducts.length;

      const archNoteEl = document.getElementById('custArchivedNoteStrip');
      if (archNoteEl) {
        if (archivedCount > 0) {
          archNoteEl.style.display = 'block';
          archNoteEl.textContent = `ℹ️ توجد ${UI.formatNumber(archivedCount)} حركة مرحلة إلى الأرشيف (محسوبة بالكامل ضمن صافي الشكك أعلاه)`;
        } else {
          archNoteEl.style.display = 'none';
        }
      }

      const archBtn = document.getElementById('archiveCustLedgerBtn');
      if (archBtn) archBtn.disabled = activeProducts.length === 0;

      // حساب المجاميع دائماً من كافة معاملات العميل (النشطة + المؤرشفة)
      let totalDebt = 0;
      let totalPurchases = 0;
      let totalPayments = 0;
      let purchasesCount = 0;
      let paymentsCount = 0;

      allProducts.forEach((p) => {
        const price = Number(p.price) || 0;
        totalDebt += price;
        if (price >= 0) {
          totalPurchases += price;
          purchasesCount += 1;
        } else {
          totalPayments += Math.abs(price);
          paymentsCount += 1;
        }
      });

      const totalPurchasesEl = document.getElementById('customerDetailTotalPurchases');
      const purchasesCountEl = document.getElementById('customerDetailPurchasesCount');
      const totalPaidEl = document.getElementById('customerDetailTotalPaid');
      const paymentsCountEl = document.getElementById('customerDetailPaymentsCount');
      const netDebtEl = document.getElementById('customerDetailNetDebt');
      const debtValEl = document.getElementById('customerDetailTotalDebt');

      if (totalPurchasesEl) totalPurchasesEl.textContent = UI.formatCurrency(totalPurchases);
      if (purchasesCountEl) purchasesCountEl.textContent = `${purchasesCount} صنف ومسحوبات مسجلة`;
      if (totalPaidEl) totalPaidEl.textContent = `- ${UI.formatCurrency(totalPayments)}`;
      if (paymentsCountEl) paymentsCountEl.textContent = `${paymentsCount} دفعة مسددة نقدًا`;
      if (netDebtEl) {
        netDebtEl.textContent = UI.formatCurrency(totalDebt);
        netDebtEl.style.color = totalDebt > 0 ? 'var(--danger)' : 'var(--success)';
      }
      if (debtValEl) {
        debtValEl.textContent = UI.formatCurrency(totalDebt);
        debtValEl.style.color = totalDebt > 0 ? 'var(--danger)' : 'var(--success)';
      }

      let products = [...activeProducts];

      // تطبيق فلترة البحث في جدول المنتجات النشطة إن وجدت
      if (this.tableSearchQuery) {
        const normQ = UI.normalizeText(this.tableSearchQuery);
        products = products.filter((p) => {
          const normName = UI.normalizeText(p.name);
          const normDate = UI.normalizeText(p.date || p.createdAt || '');
          const normPrice = String(p.price || '');
          return normName.includes(normQ) || normDate.includes(normQ) || normPrice.includes(normQ);
        });
      }

      if (products.length === 0) {
        const allArchivedEmpty = activeProducts.length === 0 && archivedCount > 0 && !this.tableSearchQuery;
        tableBody.innerHTML = `
          <tr>
            <td colspan="5">
              <div class="empty-state" style="padding: 36px 16px;">
                <div class="empty-state-icon">${allArchivedEmpty ? '🗂️' : '🔧'}</div>
                <div class="empty-state-title">
                  ${this.tableSearchQuery
                    ? 'لا توجد نتائج مطابقة للبحث في هذا الجدول'
                    : allArchivedEmpty
                      ? 'تم ترحيل معاملات هذا العميل إلى الأرشيف'
                      : 'لا توجد قطع غيار أو معاملات مسجلة على حساب هذا العميل'}
                </div>
                <div class="empty-state-text">
                  ${this.tableSearchQuery
                    ? `لا يوجد صنف يطابق "${UI.escapeHtml(this.tableSearchQuery)}".`
                    : allArchivedEmpty
                      ? 'الرصيد وصافي الشكك أعلاه لا يزال محسوباً بدقة، والجدول جاهز لاستقبال معاملات جديدة.'
                      : 'اضغط على زر "+ إضافة صنف / منتج" لتسجيل قطعة الغيار والسعر والتاريخ، أو "💵 تسجيل دفعة" لإضافة سداد نقدي.'}
                </div>
                <div style="display: flex; gap: 8px; justify-content: center; margin-top: 12px; flex-wrap: wrap;">
                  <button class="btn btn-primary" onclick="CustomerProducts.openAddProductModal()">+ إضافة صنف جديد</button>
                  <button class="btn btn-success" onclick="CustomerProducts.openAddPaymentModal()">💵 تسجيل سداد دفعة</button>
                  ${allArchivedEmpty ? '<button class="btn btn-secondary" onclick="App.navigateTo(\'archive\')">🗂️ عرض الأرشيف</button>' : ''}
                </div>
              </div>
            </td>
          </tr>
        `;
        if (tableFoot) tableFoot.innerHTML = '';
        return;
      }

      const rowsHTML = products.map((prod, index) => {
        const price = Number(prod.price) || 0;
        const isPayment = price < 0 || prod.type === 'payment';
        const formattedDate = UI.formatDate(prod.date || prod.createdAt);

        if (isPayment) {
          const tMeta = getTreasuryAccountMeta(prod.treasuryId || 'cash');
          return `
            <tr id="productRow_${prod.id}" style="background-color: #f0fdf4;">
              <td style="font-weight: 700; font-family: var(--font-numeric); color: var(--text-muted);">${index + 1}</td>
              <td>
                <div style="display: flex; align-items: center; gap: 8px; flex-wrap: wrap;">
                  <span class="badge" style="background: #dcfce7; color: #166534; font-size: 0.8rem; padding: 2px 8px; border-radius: 4px; font-weight: 700;">
                    💵 سداد دفعة
                  </span>
                  <span class="treasury-pill treasury-pill-${tMeta.id}">${tMeta.icon} ${UI.escapeHtml(tMeta.shortName)}</span>
                  <span style="font-weight: 700; font-size: 0.95rem; color: #166534;">
                    ${UI.escapeHtml(prod.name)}
                  </span>
                </div>
              </td>
              <td style="font-weight: 600; color: var(--text-secondary); font-family: var(--font-numeric); white-space: nowrap;">
                📅 ${formattedDate}
              </td>
              <td class="table-amount" style="color: var(--success); font-size: 1.1rem; white-space: nowrap; font-weight: 800;">
                - ${UI.formatCurrency(Math.abs(price))}
              </td>
              <td>
                <div class="table-actions">
                  <button class="btn btn-secondary btn-sm" onclick="CustomerProducts.openEditProductModal(${prod.id})" title="تعديل هذه الدفعة">
                    ✏️ تعديل
                  </button>
                  <button class="btn btn-danger btn-sm" onclick="CustomerProducts.deleteProductPrompt(${prod.id})" title="حذف هذه الدفعة">
                    🗑️ حذف
                  </button>
                </div>
              </td>
            </tr>
          `;
        }

        return `
          <tr id="productRow_${prod.id}">
            <td style="font-weight: 700; font-family: var(--font-numeric); color: var(--text-muted);">${index + 1}</td>
            <td>
              <div style="font-weight: 800; font-size: 1rem; color: var(--text-primary); white-space: pre-wrap; word-break: break-word;">
                🔧 ${UI.escapeHtml(prod.name)}
              </div>
            </td>
            <td style="font-weight: 600; color: var(--text-secondary); font-family: var(--font-numeric); white-space: nowrap;">
              📅 ${formattedDate}
            </td>
            <td class="table-amount" style="color: var(--danger); font-size: 1.1rem; white-space: nowrap; font-weight: 800;">
              ${UI.formatCurrency(price)}
            </td>
            <td>
              <div class="table-actions">
                <button class="btn btn-secondary btn-sm" onclick="CustomerProducts.openEditProductModal(${prod.id})" title="تعديل بيانات وسعر هذا الصنف">
                  ✏️ تعديل
                </button>
                <button class="btn btn-danger btn-sm" onclick="CustomerProducts.deleteProductPrompt(${prod.id})" title="حذف هذا الصنف من حساب العميل">
                  🗑️ حذف
                </button>
              </div>
            </td>
          </tr>
        `;
      });

      tableBody.innerHTML = rowsHTML.join('');

      // تذييل الجدول بالإجمالي الكلي لحساب العميل
      if (tableFoot) {
        tableFoot.innerHTML = `
          <tr style="background: #f8fafc; font-weight: 800; border-top: 2px solid var(--border-medium);">
            <td colspan="3" style="text-align: right; padding: 12px 18px; font-size: 0.95rem;">
              إجمالي المسحوبات الكلي (${purchasesCount} صنف):
              <span style="color: var(--danger); font-size: 1.05rem; margin-right: 6px;">${UI.formatCurrency(totalPurchases)}</span>
              ${totalPayments > 0 ? ` | إجمالي المسدد: <span style="color: var(--success); font-size: 1.05rem; margin-right: 6px;">- ${UI.formatCurrency(totalPayments)}</span>` : ''}
            </td>
            <td class="table-amount" style="color: ${totalDebt > 0 ? 'var(--danger)' : 'var(--success)'}; font-size: 1.25rem; padding: 12px 18px; white-space: nowrap;">
              ${UI.formatCurrency(totalDebt)}
            </td>
            <td></td>
          </tr>
        `;
      }
    } catch (err) {
      console.error('Error rendering customer products table:', err);
    }
  },

  async archiveCurrentCustomerLedger() {
    if (!this.currentCustomerId) return;
    const allProducts = await getProductsByCustomer(this.currentCustomerId);
    const activeCount = allProducts.filter((p) => !p.isArchived).length;
    if (activeCount === 0) {
      UI.showToast('لا توجد معاملات حالية في سجل هذا العميل لترحيلها إلى الأرشيف', 'warning');
      return;
    }

    const custName = (this.currentCustomer && this.currentCustomer.name) || 'هذا العميل';
    const confirmed = await UI.confirmAction({
      title: `ترحيل سجل العميل للأرشيف`,
      message: `هل أنت متأكد من ترحيل جميع الحركات الحالية للعميل "${custName}" (${UI.formatNumber(activeCount)} حركة) إلى الأرشيف؟ (لن يتأثر صافي مديونية الشكك نهائياً)`,
      confirmText: 'نعم، ترحيل إلى الأرشيف',
      cancelText: 'إلغاء',
      isDanger: false,
    });
    if (!confirmed) return;

    const btn = document.getElementById('archiveCustLedgerBtn');
    try {
      UI.setButtonLoading(btn, true);
      const batch = await archiveCustomerLedgerBatch(this.currentCustomerId);
      UI.showToast(`تم ترحيل ${UI.formatNumber(batch.recordsCount)} حركة إلى دفعة الأرشيف #${batch.batchNumber} دون التأثير على رصيد العميل`, 'success');
      await this.renderCustomerProducts(this.currentCustomerId);
      if (typeof Archive !== 'undefined') await Archive.render();
    } catch (err) {
      UI.showToast(err.message || 'تعذر ترحيل سجل العميل للأرشيف', 'error');
    } finally {
      UI.setButtonLoading(btn, false);
    }
  },

  /**
   * فتح نافذة إضافة أصناف لحساب العميل (اسم الأصناف، سعر الأصناف، تاريخ الأصناف فقط)
   */
  openAddProductModal() {
    const form = document.getElementById('addProductForm');
    if (form) form.reset();

    const dateInput = document.getElementById('newProdDate');
    if (dateInput) {
      dateInput.value = UI.getTodayDate();
    }

    UI.openModal('addProductModal');

    setTimeout(() => {
      const nameInput = document.getElementById('newProdName');
      if (nameInput) nameInput.focus();
    }, 150);
  },

  /**
   * حفظ الأصناف في خانة واحدة في حساب العميل
   */
  async handleSaveProductSubmit() {
    if (this._isSaving) return;
    if (!this.currentCustomerId) {
      UI.showToast('خطأ: لم يتم تحديد العميل', 'error');
      return;
    }

    const nameInput = document.getElementById('newProdName');
    const priceInput = document.getElementById('newProdPrice');
    const dateInput = document.getElementById('newProdDate');
    const submitBtn = document.getElementById('saveProductBtn');

    const name = (nameInput ? nameInput.value : '').trim();
    const rawPrice = priceInput ? priceInput.value : '';
    const price = UI.parseNumber ? UI.parseNumber(rawPrice) : (parseFloat(rawPrice) || 0);
    const date = (dateInput && dateInput.value) ? dateInput.value : UI.getTodayDate();

    if (!name) {
      UI.showToast('يرجى إدخال اسم الأصناف', 'error');
      if (nameInput) nameInput.focus();
      return;
    }

    if (price <= 0) {
      UI.showToast('يرجى إدخال سعر صحيح للأصناف بالجنيه', 'error');
      if (priceInput) priceInput.focus();
      return;
    }

    this._isSaving = true;
    try {
      UI.setButtonLoading(submitBtn, true);

      await addProduct({
        customerId: this.currentCustomerId,
        name,
        price,
        qty: 1,
        unitPrice: price,
        costPrice: 0,
        costTotal: 0,
        inventoryId: null,
        warehouseId: null,
        posInvoice: false,
        date,
      });

      UI.setButtonLoading(submitBtn, false);
      UI.closeModal('addProductModal');
      UI.showToast(`تمت إضافة "${name}" بقيمة ${UI.formatCurrency(price)} بنجاح`, 'success');

      await this.renderCustomerHeader(this.currentCustomerId);
      await this.renderCustomerProducts(this.currentCustomerId);
      await Dashboard.render();
      if (typeof Budget !== 'undefined' && Auth.isManager()) {
        await Budget.render();
      }
    } catch (err) {
      UI.setButtonLoading(submitBtn, false);
      console.error('Error saving customer product:', err);
      UI.showToast('تعذر حفظ الأصناف في قاعدة البيانات', 'error');
    } finally {
      this._isSaving = false;
    }
  },

  /**
   * فتح نافذة تعديل صنف مسجل
   */
  async openEditProductModal(productId) {
    try {
      const product = await getProduct(productId);
      if (!product) {
        UI.showToast('لم يتم العثور على بيانات الصنف', 'error');
        return;
      }

      const idInput = document.getElementById('editProdId');
      const nameInput = document.getElementById('editProdName');
      const priceInput = document.getElementById('editProdPrice');
      const dateInput = document.getElementById('editProdDate');

      if (idInput) idInput.value = product.id;
      if (nameInput) nameInput.value = product.name || '';
      if (priceInput) priceInput.value = Math.abs(Number(product.price) || 0);
      if (dateInput) {
        dateInput.value = product.date || (product.createdAt ? product.createdAt.split('T')[0] : UI.getTodayDate());
      }

      UI.openModal('editProductModal');

      setTimeout(() => {
        if (priceInput) priceInput.focus();
      }, 150);
    } catch (err) {
      console.error('Error opening edit product modal:', err);
      UI.showToast('حدث خطأ أثناء تحميل بيانات الصنف', 'error');
    }
  },

  /**
   * حفظ تعديل الصنف
   */
  async handleUpdateProductSubmit() {
    if (this._isSaving) return;
    const idInput = document.getElementById('editProdId');
    const nameInput = document.getElementById('editProdName');
    const priceInput = document.getElementById('editProdPrice');
    const dateInput = document.getElementById('editProdDate');
    const submitBtn = document.getElementById('updateProductBtn');

    const productId = idInput ? Number(idInput.value) : null;
    const name = (nameInput ? nameInput.value : '').trim();
    const rawPrice = priceInput ? priceInput.value : '';
    let price = UI.parseNumber ? UI.parseNumber(rawPrice) : (parseFloat(rawPrice) || 0);
    const date = (dateInput && dateInput.value) ? dateInput.value : UI.getTodayDate();

    if (!productId) {
      UI.showToast('رقم الصنف غير محدد', 'error');
      return;
    }

    if (!name) {
      UI.showToast('يرجى إدخال اسم الصنف', 'error');
      if (nameInput) nameInput.focus();
      return;
    }

    if (price <= 0) {
      UI.showToast('يرجى إدخال مبلغ صحيح', 'error');
      if (priceInput) priceInput.focus();
      return;
    }

    this._isSaving = true;
    try {
      // فحص إذا كان الصنف الأصلي عبارة عن سداد دفعة
      const originalProduct = await getProduct(productId);
      if (originalProduct && ((Number(originalProduct.price) || 0) < 0 || originalProduct.type === 'payment')) {
        price = -Math.abs(price);
      }

      UI.setButtonLoading(submitBtn, true);

      await updateProduct(productId, {
        name,
        price,
        date,
      });

      UI.setButtonLoading(submitBtn, false);
      UI.closeModal('editProductModal');
      UI.showToast('تم تعديل بيانات المعاملة بنجاح ✅', 'success');

      if (this.currentCustomerId) {
        await this.renderCustomerHeader(this.currentCustomerId);
        await this.renderCustomerProducts(this.currentCustomerId);
      }
      await Dashboard.render();
      if (typeof Treasuries !== 'undefined' && Auth.isManager()) {
        await Treasuries.render();
      }
      if (typeof Budget !== 'undefined' && Auth.isManager()) {
        await Budget.render();
      }
    } catch (err) {
      UI.setButtonLoading(submitBtn, false);
      console.error('Error updating product:', err);
      UI.showToast('تعذر حفظ التعديلات', 'error');
    } finally {
      this._isSaving = false;
    }
  },

  /**
   * فتح نافذة تسجيل دفعة نقدية مسددة
   */
  openAddPaymentModal() {
    const form = document.getElementById('addPaymentForm');
    if (form) form.reset();

    const dateInput = document.getElementById('paymentDate');
    if (dateInput) {
      dateInput.value = UI.getTodayDate();
    }

    const treasurySelect = document.getElementById('paymentTreasuryId');
    if (treasurySelect) {
      treasurySelect.value = 'cash';
    }

    UI.openModal('addPaymentModal');

    setTimeout(() => {
      const amountInput = document.getElementById('paymentAmount');
      if (amountInput) amountInput.focus();
    }, 150);
  },

  /**
   * حفظ دفعة السداد في حساب العميل والخزنة / المحفظة المحددة
   */
  async handleSavePaymentSubmit() {
    if (this._isSaving) return;
    if (!this.currentCustomerId) {
      UI.showToast('خطأ: لم يتم تحديد العميل', 'error');
      return;
    }

    const amountInput = document.getElementById('paymentAmount');
    const treasurySelect = document.getElementById('paymentTreasuryId');
    const noteInput = document.getElementById('paymentNotes') || document.getElementById('paymentNote');
    const dateInput = document.getElementById('paymentDate');
    const submitBtn = document.getElementById('savePaymentBtn');

    const rawAmount = amountInput ? amountInput.value : '';
    const amount = UI.parseNumber ? UI.parseNumber(rawAmount) : (parseFloat(rawAmount) || 0);
    const treasuryId = normalizeTreasuryId(treasurySelect ? treasurySelect.value : 'cash');
    const tMeta = getTreasuryAccountMeta(treasuryId);
    const note = (noteInput ? noteInput.value : '').trim() || `سداد دفعة (${tMeta.shortName})`;
    const date = (dateInput && dateInput.value) ? dateInput.value : UI.getTodayDate();

    if (amount <= 0) {
      UI.showToast('يرجى إدخال مبلغ الدفعة المسددة بشكل صحيح', 'error');
      if (amountInput) amountInput.focus();
      return;
    }

    this._isSaving = true;
    try {
      UI.setButtonLoading(submitBtn, true);

      // يتم حفظ الدفعة بقيمة سالبة لخصمها من المديونية وإضافتها إلى الخزنة/المحفظة المختارة
      await addProduct({
        customerId: this.currentCustomerId,
        customerName: this.currentCustomerName || `عميل #${this.currentCustomerId}`,
        name: note,
        price: -Math.abs(amount),
        date,
        type: 'payment',
        treasuryId,
      });

      UI.setButtonLoading(submitBtn, false);
      UI.closeModal('addPaymentModal');
      UI.showToast(`تم تسجيل سداد ${UI.formatCurrency(amount)} وإيداعه في ${tMeta.shortName} ✅`, 'success');

      // تحديث بيانات العميل والجدول والداشبورد والخزائن
      await this.renderCustomerHeader(this.currentCustomerId);
      await this.renderCustomerProducts(this.currentCustomerId);
      await Dashboard.render();
      if (typeof Treasuries !== 'undefined' && Auth.isManager()) {
        await Treasuries.render();
      }
      if (typeof Budget !== 'undefined' && Auth.isManager()) {
        await Budget.render();
      }
    } catch (err) {
      UI.setButtonLoading(submitBtn, false);
      console.error('Error saving payment:', err);
      UI.showToast('تعذر حفظ الدفعة في قاعدة البيانات', 'error');
    } finally {
      this._isSaving = false;
    }
  },

  /**
   * تعيين مبلغ سريع في حقل السداد المباشر
   */
  setDirectPaymentAmount(amount) {
    const amountInput = document.getElementById('directPayAmount');
    if (amountInput) {
      amountInput.value = amount;
      amountInput.focus();
    }
  },

  /**
   * حفظ دفعة السداد المباشر من الصندوق المخصص في صفحة العميل
   */
  async handleDirectPaymentSubmit() {
    if (this._isSaving) return;
    if (!this.currentCustomerId) {
      UI.showToast('خطأ: لم يتم تحديد العميل', 'error');
      return;
    }

    const amountInput = document.getElementById('directPayAmount');
    const treasurySelect = document.getElementById('directPayTreasuryId');
    const noteInput = document.getElementById('directPayNotes');
    const dateInput = document.getElementById('directPayDate');
    const submitBtn = document.getElementById('directPaySubmitBtn');

    const rawAmount = amountInput ? amountInput.value : '';
    const amount = UI.parseNumber ? UI.parseNumber(rawAmount) : (parseFloat(rawAmount) || 0);
    const treasuryId = normalizeTreasuryId(treasurySelect ? treasurySelect.value : 'cash');
    const tMeta = getTreasuryAccountMeta(treasuryId);
    const note = (noteInput && noteInput.value.trim()) ? noteInput.value.trim() : `سداد دفعة (${tMeta.shortName})`;
    const date = (dateInput && dateInput.value) ? dateInput.value : UI.getTodayDate();

    if (amount <= 0) {
      UI.showToast('يرجى إدخال مبلغ الدفعة المسددة بشكل صحيح (أكبر من صفر)', 'error');
      if (amountInput) amountInput.focus();
      return;
    }

    this._isSaving = true;
    try {
      UI.setButtonLoading(submitBtn, true);

      // حفظ الدفعة بقيمة سالبة لخصمها مباشرة من إجمالي مديونية العميل وإضافتها للخزنة/المحفظة المختارة
      await addProduct({
        customerId: this.currentCustomerId,
        customerName: this.currentCustomerName || `عميل #${this.currentCustomerId}`,
        name: note,
        price: -Math.abs(amount),
        date,
        type: 'payment',
        treasuryId,
      });

      UI.setButtonLoading(submitBtn, false);

      // تفريغ حقل المبلغ
      if (amountInput) {
        amountInput.value = '';
      }

      UI.showToast(`تم تسجيل سداد ${UI.formatCurrency(amount)} في ${tMeta.shortName} بنجاح ✅`, 'success');

      // تحديث شاشة العميل والملخص المالي والجدول والداشبورد والخزائن
      await this.renderCustomerHeader(this.currentCustomerId);
      await this.renderCustomerProducts(this.currentCustomerId);
      await Dashboard.render();
      if (typeof Treasuries !== 'undefined' && Auth.isManager()) {
        await Treasuries.render();
      }
      if (typeof Budget !== 'undefined' && Auth.isManager()) {
        await Budget.render();
      }
    } catch (err) {
      UI.setButtonLoading(submitBtn, false);
      console.error('Error saving direct payment:', err);
      UI.showToast('تعذر حفظ الدفعة في قاعدة البيانات', 'error');
    } finally {
      this._isSaving = false;
    }
  },

  /**
   * حذف صنف من حساب العميل مع تأكيد وتحديث الحسابات
   */
  async deleteProductPrompt(productId, productName) {
    let name = productName;
    if (!name) {
      try {
        const prod = await getProduct(productId);
        if (prod) name = prod.name;
      } catch (e) {
        console.error(e);
      }
    }
    name = name || 'هذا الصنف';

    const confirmed = await UI.confirmAction({
      title: `حذف المعاملة: ${name}`,
      message: `هل أنت متأكد من حذف "${name}" من حساب العميل؟ سيتم تحديث إجمالي حساب الشكك فوراً.`,
      confirmText: 'نعم، حذف المعاملة',
      cancelText: 'إلغاء',
      isDanger: true,
    });

    if (!confirmed) return;

    try {
      await deleteProduct(productId);
      UI.showToast(`تم حذف "${name}" بنجاح`, 'success');

      // تحديث شاشة العميل والداشبورد والخزائن
      if (this.currentCustomerId) {
        await this.renderCustomerHeader(this.currentCustomerId);
        await this.renderCustomerProducts(this.currentCustomerId);
      }
      await Dashboard.render();
      if (typeof Treasuries !== 'undefined' && Auth.isManager()) {
        await Treasuries.render();
      }
      if (typeof Budget !== 'undefined' && Auth.isManager()) {
        await Budget.render();
      }
    } catch (err) {
      console.error('Error deleting product:', err);
      UI.showToast('حدث خطأ أثناء حذف الصنف', 'error');
    }
  },
};

// إتاحة Orders كاسم بديل للتوافق
const Orders = CustomerProducts;
