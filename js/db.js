/**
 * ==========================================================================
 * TruckPartsDB - محرك قاعدة البيانات المحلي IndexedDB (الإصدار الاحترافي v2)
 * إدارة حسابات الشكك، المخازن المتعددة، الموردين وفواتير الشراء،
 * المبيعات، المصروفات والإيرادات، وصلاحيات المستخدمين بدون إنترنت
 * ==========================================================================
 */

const DB_NAME = 'TruckPartsDB';
const DB_VERSION = 4;

const TREASURY_ACCOUNTS = [
  { id: 'cash', name: 'الخزنة الرئيسية (كاش)', shortName: 'الخزنة الرئيسية', icon: '💵', color: '#059669' },
  { id: 'vodafone_cash', name: 'محفظة فودافون كاش', shortName: 'فودافون كاش', icon: '📱', color: '#dc2626' },
  { id: 'instapay', name: 'حساب إنستا باي (InstaPay)', shortName: 'إنستا باي', icon: '⚡', color: '#6366f1' },
];

function normalizeTreasuryId(id) {
  if (id === 'vodafone_cash' || id === 'instapay' || id === 'cash') return id;
  return 'cash';
}

function getTreasuryAccountMeta(id) {
  const norm = normalizeTreasuryId(id);
  return TREASURY_ACCOUNTS.find((t) => t.id === norm) || TREASURY_ACCOUNTS[0];
}

let dbInstance = null;

function getLocalTodayDate() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * فتح وتهيئة قاعدة بيانات IndexedDB
 */
function openDatabase() {
  return new Promise((resolve, reject) => {
    if (dbInstance) {
      return resolve(dbInstance);
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onerror = (event) => {
      console.error('IndexedDB Error:', event.target.error);
      reject('تعذر فتح قاعدة البيانات: ' + event.target.error);
    };

    request.onsuccess = (event) => {
      dbInstance = event.target.result;
      dbInstance.onversionchange = () => {
        dbInstance.close();
        dbInstance = null;
      };
      resolve(dbInstance);
    };

    request.onupgradeneeded = (event) => {
      const db = event.target.result;

      // 1. Store: Customers (العملاء)
      if (!db.objectStoreNames.contains('customers')) {
        const customerStore = db.createObjectStore('customers', {
          keyPath: 'id',
          autoIncrement: true,
        });
        customerStore.createIndex('name', 'name', { unique: false });
        customerStore.createIndex('createdAt', 'createdAt', { unique: false });
      }

      // 2. Store: Products (مسحوبات الشكك والدفعات المسجلة على حساب العميل)
      if (!db.objectStoreNames.contains('products')) {
        const productStore = db.createObjectStore('products', {
          keyPath: 'id',
          autoIncrement: true,
        });
        productStore.createIndex('customerId', 'customerId', { unique: false });
        productStore.createIndex('date', 'date', { unique: false });
        productStore.createIndex('name', 'name', { unique: false });
      }

      // 3. Store: Orders (للتوافق العام)
      if (!db.objectStoreNames.contains('orders')) {
        const orderStore = db.createObjectStore('orders', {
          keyPath: 'id',
          autoIncrement: true,
        });
        orderStore.createIndex('customerId', 'customerId', { unique: false });
      }

      // 4. Store: Warehouses (المخازن المتعددة)
      if (!db.objectStoreNames.contains('warehouses')) {
        const whStore = db.createObjectStore('warehouses', {
          keyPath: 'id',
          autoIncrement: true,
        });
        whStore.createIndex('name', 'name', { unique: false });
      }

      // 5. Store: Inventory (أصناف المخزون بدون باركود)
      if (!db.objectStoreNames.contains('inventory')) {
        const invStore = db.createObjectStore('inventory', {
          keyPath: 'id',
          autoIncrement: true,
        });
        invStore.createIndex('name', 'name', { unique: false });
        invStore.createIndex('category', 'category', { unique: false });
      }

      // 6. Store: Transfers (تحويلات البضاعة بين المخازن)
      if (!db.objectStoreNames.contains('transfers')) {
        const trStore = db.createObjectStore('transfers', {
          keyPath: 'id',
          autoIncrement: true,
        });
        trStore.createIndex('date', 'date', { unique: false });
      }

      // 7. Store: Suppliers (الموردين)
      if (!db.objectStoreNames.contains('suppliers')) {
        const supStore = db.createObjectStore('suppliers', {
          keyPath: 'id',
          autoIncrement: true,
        });
        supStore.createIndex('name', 'name', { unique: false });
      }

      // 8. Store: Purchases (فواتير الشراء من الموردين وسدادهم)
      if (!db.objectStoreNames.contains('purchases')) {
        const purStore = db.createObjectStore('purchases', {
          keyPath: 'id',
          autoIncrement: true,
        });
        purStore.createIndex('supplierId', 'supplierId', { unique: false });
        purStore.createIndex('date', 'date', { unique: false });
      }

      // 9. Store: CashSales (فواتير البيع النقدي المباشر)
      if (!db.objectStoreNames.contains('cashSales')) {
        const saleStore = db.createObjectStore('cashSales', {
          keyPath: 'id',
          autoIncrement: true,
        });
        saleStore.createIndex('date', 'date', { unique: false });
      }

      // 10. Store: FinancialEntries (المصروفات اليومية والإيرادات الأخرى)
      if (!db.objectStoreNames.contains('financialEntries')) {
        const finStore = db.createObjectStore('financialEntries', {
          keyPath: 'id',
          autoIncrement: true,
        });
        finStore.createIndex('date', 'date', { unique: false });
        finStore.createIndex('entryType', 'entryType', { unique: false });
      }

      // 11. Store: Settings (إعدادات النظام وأرقام الـ PIN)
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }

      // 12. Store: TreasuryTransactions (حركات الخزائن النقدية والمحافظ الإلكترونية)
      if (!db.objectStoreNames.contains('treasuryTransactions')) {
        const trTxStore = db.createObjectStore('treasuryTransactions', {
          keyPath: 'id',
          autoIncrement: true,
        });
        trTxStore.createIndex('treasuryId', 'treasuryId', { unique: false });
        trTxStore.createIndex('type', 'type', { unique: false });
        trTxStore.createIndex('date', 'date', { unique: false });
        trTxStore.createIndex('refKey', 'refKey', { unique: false });
      }

      // 13. Store: ArchiveBatches (دفعات ومجموعات أرشفة الفواتير)
      if (!db.objectStoreNames.contains('archiveBatches')) {
        const batchStore = db.createObjectStore('archiveBatches', {
          keyPath: 'id',
          autoIncrement: true,
        });
        batchStore.createIndex('batchNumber', 'batchNumber', { unique: false });
        batchStore.createIndex('archivedAt', 'archivedAt', { unique: false });
      }
    };
  });
}

// --------------------------------------------------------------------------
// دوال مساعدة عامة للـ Stores
// --------------------------------------------------------------------------

async function getAllFromStore(storeName) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([storeName], 'readonly');
    const req = tx.objectStore(storeName).getAll();
    req.onsuccess = () => resolve(req.result || []);
    req.onerror = (e) => reject(e.target.error);
  });
}

async function getByIdFromStore(storeName, id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([storeName], 'readonly');
    const req = tx.objectStore(storeName).get(Number(id));
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = (e) => reject(e.target.error);
  });
}

async function addToStore(storeName, data) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([storeName], 'readwrite');
    const req = tx.objectStore(storeName).add(data);
    req.onsuccess = () => resolve({ id: req.result, ...data });
    req.onerror = (e) => reject(e.target.error);
  });
}

async function putInStore(storeName, data) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([storeName], 'readwrite');
    const req = tx.objectStore(storeName).put(data);
    req.onsuccess = () => resolve(data);
    req.onerror = (e) => reject(e.target.error);
  });
}

async function deleteFromStore(storeName, id) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([storeName], 'readwrite');
    const req = tx.objectStore(storeName).delete(Number(id));
    req.onsuccess = () => resolve(true);
    req.onerror = (e) => reject(e.target.error);
  });
}

// --------------------------------------------------------------------------
// الإعدادات وصلاحيات الـ PIN (Settings & Auth)
// --------------------------------------------------------------------------

async function getSetting(key, defaultValue = null) {
  try {
    const db = await openDatabase();
    if (!db.objectStoreNames.contains('settings')) {
      return defaultValue;
    }
    return await new Promise((resolve) => {
      const tx = db.transaction(['settings'], 'readonly');
      const req = tx.objectStore('settings').get(key);
      req.onsuccess = () => resolve(req.result ? req.result.value : defaultValue);
      req.onerror = () => resolve(defaultValue);
    });
  } catch {
    return defaultValue;
  }
}

async function setSetting(key, value) {
  return putInStore('settings', { key, value, updatedAt: new Date().toISOString() });
}

async function getAuthSettings() {
  const managerPin = await getSetting('managerPin', '1234');
  const cashierPin = await getSetting('cashierPin', '1111');
  const lockEnabled = await getSetting('lockEnabled', true);
  const storeName = await getSetting('storeName', 'T-Heavy-Parts');
  return {
    managerPin: String(managerPin || '1234'),
    cashierPin: String(cashierPin || '1111'),
    lockEnabled: lockEnabled !== false,
    storeName: storeName || 'T-Heavy-Parts',
  };
}

async function getSupplierAlertLimit() {
  const val = await getSetting('supplierDebtAlertLimit', 10000);
  const num = Number(val);
  return isNaN(num) || num < 0 ? 10000 : num;
}

async function setSupplierAlertLimit(limit) {
  const clean = Math.max(0, Number(limit) || 0);
  return setSetting('supplierDebtAlertLimit', clean);
}

async function getProductAlertLimit() {
  const val = await getSetting('productLowStockLimit', 3);
  const num = Number(val);
  return isNaN(num) || num < 0 ? 3 : num;
}

async function setProductAlertLimit(limit) {
  const clean = Math.max(0, Number(limit) || 0);
  return setSetting('productLowStockLimit', clean);
}

const DEFAULT_PRODUCT_CATEGORIES = [
  'الحدادة',
  'فرامل',
  'فلاتر وزيوت',
  'كهرباء',
  'عفشة وشاسيه',
  'دبرياج وفتيس',
  'تبريد ومحرك',
  'هواء وباكم',
];

async function getProductCategories() {
  const saved = await getSetting('productCategories', null);
  if (Array.isArray(saved) && saved.length > 0) {
    const cleaned = [];
    const seen = new Set();
    for (const raw of saved) {
      const val = String(raw || '').trim();
      if (val && !seen.has(val)) {
        seen.add(val);
        cleaned.push(val);
      }
    }
    if (cleaned.length > 0) return cleaned;
  }
  return [...DEFAULT_PRODUCT_CATEGORIES];
}

async function saveProductCategories(categories) {
  const cleaned = [];
  const seen = new Set();
  for (const raw of (categories || [])) {
    const val = String(raw || '').trim();
    if (val && !seen.has(val)) {
      seen.add(val);
      cleaned.push(val);
    }
  }
  await setSetting('productCategories', cleaned);
  return cleaned;
}

async function addProductCategory(categoryName) {
  const name = String(categoryName || '').trim();
  if (!name) throw new Error('يرجى إدخال اسم الصنف / المجموعة');
  const list = await getProductCategories();
  if (list.includes(name)) {
    throw new Error(`الصنف "${name}" موجود بالفعل`);
  }
  list.push(name);
  return saveProductCategories(list);
}

async function renameProductCategory(oldName, newName) {
  const oldClean = String(oldName || '').trim();
  const newClean = String(newName || '').trim();
  if (!newClean) throw new Error('يرجى إدخال الاسم الجديد للصنف');
  if (oldClean === newClean) return getProductCategories();

  const list = await getProductCategories();
  if (list.includes(newClean)) {
    throw new Error(`يوجد صنف آخر بنفس الاسم "${newClean}"`);
  }

  const nextList = list.map((c) => (c === oldClean ? newClean : c));
  await saveProductCategories(nextList);

  const inventory = await getAllInventory();
  const db = await openDatabase();
  const matching = inventory.filter((it) => String(it.category || '').trim() === oldClean);
  if (matching.length > 0) {
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['inventory'], 'readwrite');
      const store = tx.objectStore('inventory');
      const now = new Date().toISOString();
      for (const it of matching) {
        store.put({ ...it, category: newClean, updatedAt: now });
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = (e) => reject(e.target.error);
    });
  }

  return nextList;
}

async function deleteProductCategory(categoryName) {
  const clean = String(categoryName || '').trim();
  const list = await getProductCategories();
  if (list.length <= 1) {
    throw new Error('يجب الإبقاء على صنف واحد على الأقل لتصنيف المنتجات');
  }

  const nextList = list.filter((c) => c !== clean);
  await saveProductCategories(nextList);

  const fallback = nextList[0] || 'غير مصنف';
  const inventory = await getAllInventory();
  const matching = inventory.filter((it) => String(it.category || '').trim() === clean);
  if (matching.length > 0) {
    const db = await openDatabase();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(['inventory'], 'readwrite');
      const store = tx.objectStore('inventory');
      const now = new Date().toISOString();
      for (const it of matching) {
        store.put({ ...it, category: fallback, updatedAt: now });
      }
      tx.oncomplete = () => resolve(true);
      tx.onerror = (e) => reject(e.target.error);
    });
  }

  return nextList;
}

// --------------------------------------------------------------------------
// العمليات على العملاء (Customers CRUD)
// --------------------------------------------------------------------------

async function addCustomer(customer) {
  const newCustomer = {
    name: customer.name.trim(),
    vehicle: (customer.vehicle || '').trim(),
    phone: (customer.phone || '').trim(),
    createdAt: customer.createdAt || new Date().toISOString(),
  };
  return addToStore('customers', newCustomer);
}

async function getCustomer(id) {
  return getByIdFromStore('customers', id);
}

async function getAllCustomers() {
  return getAllFromStore('customers');
}

async function searchCustomers(query) {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['customers'], 'readonly');
    const store = tx.objectStore('customers');
    const request = store.openCursor();
    const results = [];
    const normalizedQuery = (typeof UI !== 'undefined' && UI.normalizeText)
      ? UI.normalizeText(query)
      : (query || '').trim().toLowerCase();

    if (!normalizedQuery) {
      resolve([]);
      return;
    }

    request.onsuccess = (event) => {
      const cursor = event.target.result;
      if (cursor) {
        const cust = cursor.value;
        const normName = (typeof UI !== 'undefined' && UI.normalizeText) ? UI.normalizeText(cust.name) : (cust.name || '').toLowerCase();
        const normVehicle = (typeof UI !== 'undefined' && UI.normalizeText) ? UI.normalizeText(cust.vehicle) : (cust.vehicle || '').toLowerCase();
        const normPhone = (typeof UI !== 'undefined' && UI.normalizeText) ? UI.normalizeText(cust.phone) : (cust.phone || '').toLowerCase();

        if (normName.includes(normalizedQuery) || normVehicle.includes(normalizedQuery) || normPhone.includes(normalizedQuery)) {
          results.push(cust);
        }
        cursor.continue();
      } else {
        resolve(results);
      }
    };
    request.onerror = (e) => reject(e.target.error);
  });
}

async function updateCustomer(customer) {
  const updated = {
    ...customer,
    id: Number(customer.id),
    name: customer.name.trim(),
    vehicle: (customer.vehicle || '').trim(),
    phone: (customer.phone || '').trim(),
  };
  await putInStore('customers', updated);
  return updated.id;
}

async function deleteCustomerCascade(customerId) {
  const id = Number(customerId);
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const hasTrStore = db.objectStoreNames.contains('treasuryTransactions');
    const stores = hasTrStore
      ? ['customers', 'products', 'orders', 'treasuryTransactions']
      : ['customers', 'products', 'orders'];
    const tx = db.transaction(stores, 'readwrite');
    const customerStore = tx.objectStore('customers');
    const productStore = tx.objectStore('products');
    const orderStore = tx.objectStore('orders');
    const trStore = hasTrStore ? tx.objectStore('treasuryTransactions') : null;

    customerStore.delete(id);

    const productIndex = productStore.index('customerId');
    const prodCursorReq = productIndex.openCursor(IDBKeyRange.only(id));
    prodCursorReq.onsuccess = (e) => {
      const cursor = e.target.result;
      if (cursor) {
        const prodId = cursor.primaryKey;
        cursor.delete();
        if (trStore && trStore.indexNames.contains('refKey')) {
          const refCurReq = trStore.index('refKey').openCursor(IDBKeyRange.only(`products:${prodId}`));
          refCurReq.onsuccess = (ev) => {
            const refCur = ev.target.result;
            if (refCur) {
              refCur.delete();
              refCur.continue();
            }
          };
        }
        cursor.continue();
      }
    };

    if (orderStore.indexNames.contains('customerId')) {
      const orderIndex = orderStore.index('customerId');
      const orderCursorReq = orderIndex.openCursor(IDBKeyRange.only(id));
      orderCursorReq.onsuccess = (e) => {
        const cursor = e.target.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };
    }

    tx.oncomplete = () => resolve(true);
    tx.onerror = (e) => reject(e.target.error);
  });
}

// --------------------------------------------------------------------------
// العمليات على قطع الغيار والمنتجات (Customer Products & Payments CRUD)
// --------------------------------------------------------------------------

async function addProduct(product) {
  const db = await openDatabase();
  const customerId = Number(product.customerId);
  const name = (product.name || '').trim();
  const price = Number(product.price) || 0;
  const qty = Number(product.qty) || 1;
  const unitPrice = product.unitPrice !== undefined ? (Number(product.unitPrice) || 0) : (qty > 0 ? price / qty : price);
  const costPrice = Number(product.costPrice) || 0;
  const costTotal = product.costTotal !== undefined ? (Number(product.costTotal) || 0) : (price >= 0 ? costPrice * qty : 0);
  const inventoryId = product.inventoryId ? Number(product.inventoryId) : null;
  const warehouseId = product.warehouseId ? Number(product.warehouseId) : null;
  const date = product.date || getLocalTodayDate();
  const createdAt = product.createdAt || new Date().toISOString();
  const isPayment = product.type === 'payment' || price < 0;
  const treasuryId = isPayment ? normalizeTreasuryId(product.treasuryId) : null;

  return new Promise((resolve, reject) => {
    const stores = ['products'];
    if (inventoryId && warehouseId && price >= 0) stores.push('inventory');
    if (isPayment && Math.abs(price) > 0 && db.objectStoreNames.contains('treasuryTransactions')) {
      stores.push('treasuryTransactions');
    }

    const tx = db.transaction(stores, 'readwrite');
    const store = tx.objectStore('products');

    const newProduct = {
      customerId,
      customerName: (product.customerName || '').trim(),
      invoiceNumber: product.invoiceNumber ? String(product.invoiceNumber).trim() : '',
      name,
      price,
      qty,
      unitPrice,
      costPrice,
      costTotal,
      items: Array.isArray(product.items) ? product.items : null,
      inventoryId,
      warehouseId,
      warehouseName: (product.warehouseName || '').trim(),
      notes: (product.notes || '').trim(),
      type: product.type || (price < 0 ? 'payment' : 'item'),
      treasuryId,
      posInvoice: Boolean(product.posInvoice),
      isArchived: Boolean(product.isArchived),
      archiveBatchId: product.archiveBatchId || null,
      archivedAt: product.isArchived ? (product.archivedAt || createdAt) : null,
      archiveOrder: Number(product.archiveOrder) || 0,
      date,
      createdAt,
    };

    const request = store.add(newProduct);
    let insertedId = null;
    request.onsuccess = () => {
      insertedId = request.result;
      if (isPayment && Math.abs(price) > 0 && stores.includes('treasuryTransactions')) {
        const trStore = tx.objectStore('treasuryTransactions');
        const tMeta = getTreasuryAccountMeta(treasuryId);
        trStore.add({
          treasuryId,
          direction: 'in',
          type: 'debt_collection',
          amount: Math.abs(price),
          date,
          title: `تحصيل دفعة شكك (${tMeta.shortName})`,
          partyName: (product.customerName || `عميل #${customerId}`).trim(),
          notes: name || 'سداد دفعة من حساب الشكك',
          transferGroupId: null,
          counterpartTreasuryId: null,
          refStore: 'products',
          refId: insertedId,
          refKey: `products:${insertedId}`,
          createdAt,
        });
      }
    };

    // خصم الكمية من المخزن المحدد إذا كان الصنف مرتبطاً بالمخزون
    if (inventoryId && warehouseId && price >= 0) {
      const invStore = tx.objectStore('inventory');
      const getInv = invStore.get(inventoryId);
      getInv.onsuccess = () => {
        const inv = getInv.result;
        if (inv) {
          const stockMap = { ...(inv.stockByWarehouse || {}) };
          const currentQty = Number(stockMap[warehouseId]) || 0;
          stockMap[warehouseId] = Math.max(0, currentQty - qty);
          invStore.put({ ...inv, stockByWarehouse: stockMap, updatedAt: new Date().toISOString() });
        }
      };
    }

    tx.oncomplete = () => resolve({ id: insertedId, ...newProduct });
    tx.onerror = (e) => reject(e.target.error);
  });
}

async function getProduct(productId) {
  return getByIdFromStore('products', productId);
}

async function getProductsByCustomer(customerId) {
  const db = await openDatabase();
  const id = Number(customerId);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(['products'], 'readonly');
    const store = tx.objectStore('products');
    const index = store.index('customerId');
    const request = index.getAll(IDBKeyRange.only(id));

    request.onsuccess = () => {
      const products = request.result || [];
      products.sort((a, b) => {
        const dateA = a.date || (a.createdAt ? a.createdAt.split('T')[0] : '');
        const dateB = b.date || (b.createdAt ? b.createdAt.split('T')[0] : '');
        const dateCompare = dateA.localeCompare(dateB);
        if (dateCompare !== 0) return dateCompare;

        const timeA = a.createdAt || '';
        const timeB = b.createdAt || '';
        const timeCompare = timeA.localeCompare(timeB);
        if (timeCompare !== 0) return timeCompare;

        return (Number(a.id) || 0) - (Number(b.id) || 0);
      });
      resolve(products);
    };
    request.onerror = (e) => reject(e.target.error);
  });
}

async function updateProduct(idOrData, data) {
  const db = await openDatabase();
  let id;
  let productData;

  if (typeof idOrData === 'object' && idOrData !== null) {
    id = Number(idOrData.id);
    productData = idOrData;
  } else {
    id = Number(idOrData);
    productData = data || {};
  }

  return new Promise((resolve, reject) => {
    const hasTrStore = db.objectStoreNames.contains('treasuryTransactions');
    const stores = hasTrStore ? ['products', 'treasuryTransactions'] : ['products'];
    const tx = db.transaction(stores, 'readwrite');
    const store = tx.objectStore('products');
    const trStore = hasTrStore ? tx.objectStore('treasuryTransactions') : null;
    const getReq = store.get(id);
    let updatedResult = null;

    getReq.onsuccess = () => {
      const existing = getReq.result;
      if (!existing) {
        reject(new Error('الصنف غير موجود'));
        return;
      }

      const nextPrice = productData.price !== undefined ? (Number(productData.price) || 0) : existing.price;
      const nextType = productData.type || existing.type || (nextPrice < 0 ? 'payment' : 'item');
      const isPayment = nextType === 'payment' || nextPrice < 0;
      const nextTreasuryId = isPayment
        ? normalizeTreasuryId(productData.treasuryId || existing.treasuryId || 'cash')
        : existing.treasuryId || null;

      const updated = {
        ...existing,
        name: (productData.name !== undefined ? productData.name : existing.name).trim(),
        price: nextPrice,
        date: productData.date || existing.date,
        type: nextType,
        treasuryId: nextTreasuryId,
        costPrice: productData.costPrice !== undefined ? (Number(productData.costPrice) || 0) : (existing.costPrice || 0),
        costTotal: productData.costTotal !== undefined ? (Number(productData.costTotal) || 0) : (existing.costTotal || 0),
        notes: productData.notes !== undefined ? productData.notes : existing.notes,
        updatedAt: new Date().toISOString(),
      };

      const putReq = store.put(updated);
      putReq.onsuccess = () => {
        updatedResult = updated;
        if (trStore && isPayment && trStore.indexNames.contains('refKey')) {
          const refKey = `products:${id}`;
          const trReq = trStore.index('refKey').getAll(IDBKeyRange.only(refKey));
          trReq.onsuccess = () => {
            const list = trReq.result || [];
            const tMeta = getTreasuryAccountMeta(nextTreasuryId);
            if (list.length > 0) {
              for (const tr of list) {
                trStore.put({
                  ...tr,
                  treasuryId: nextTreasuryId,
                  amount: Math.abs(updated.price),
                  date: updated.date,
                  title: `تحصيل دفعة شكك (${tMeta.shortName})`,
                  notes: updated.name,
                });
              }
            } else if (Math.abs(updated.price) > 0) {
              trStore.add({
                treasuryId: nextTreasuryId,
                direction: 'in',
                type: 'debt_collection',
                amount: Math.abs(updated.price),
                date: updated.date,
                title: `تحصيل دفعة شكك (${tMeta.shortName})`,
                partyName: `عميل #${updated.customerId}`,
                notes: updated.name,
                transferGroupId: null,
                counterpartTreasuryId: null,
                refStore: 'products',
                refId: id,
                refKey,
                createdAt: updated.createdAt || new Date().toISOString(),
              });
            }
          };
        }
      };
      putReq.onerror = (e) => reject(e.target.error);
    };
    getReq.onerror = (e) => reject(e.target.error);
    tx.oncomplete = () => resolve(updatedResult);
    tx.onerror = (e) => reject(e.target.error);
  });
}

async function deleteProduct(productId) {
  const id = Number(productId);
  const db = await openDatabase();
  const hasTrStore = db.objectStoreNames.contains('treasuryTransactions');
  const hasInvStore = db.objectStoreNames.contains('inventory');

  return new Promise((resolve, reject) => {
    const stores = ['products'];
    if (hasInvStore) stores.push('inventory');
    if (hasTrStore) stores.push('treasuryTransactions');

    const tx = db.transaction(stores, 'readwrite');
    const prodStore = tx.objectStore('products');
    const invStore = hasInvStore ? tx.objectStore('inventory') : null;

    const getReq = prodStore.get(id);
    getReq.onsuccess = () => {
      const prod = getReq.result;

      // استرجاع الكميات المباعة للمخزن إذا كان السجل فاتورة مبيعات / صنفاً مرتبطاً بالمخزون (وليس دفعة سداد)
      if (prod && invStore && prod.type !== 'payment' && (Number(prod.price) || 0) >= 0) {
        const restoreByInv = new Map();
        const addRestore = (invIdRaw, whIdRaw, qtyRaw) => {
          const invId = Number(invIdRaw);
          const whId = whIdRaw ? Number(whIdRaw) : null;
          const qty = Number(qtyRaw) || 0;
          if (!invId || !whId || qty <= 0) return;
          if (!restoreByInv.has(invId)) restoreByInv.set(invId, new Map());
          const whMap = restoreByInv.get(invId);
          whMap.set(whId, (whMap.get(whId) || 0) + qty);
        };

        if (Array.isArray(prod.items) && prod.items.length > 0) {
          for (const it of prod.items) {
            addRestore(it && it.inventoryId, (it && it.warehouseId) || prod.warehouseId, (it && it.qty) || 1);
          }
        } else if (prod.inventoryId && prod.warehouseId) {
          addRestore(prod.inventoryId, prod.warehouseId, prod.qty || 1);
        }

        const now = new Date().toISOString();
        for (const [invId, whMap] of restoreByInv.entries()) {
          const invReq = invStore.get(invId);
          invReq.onsuccess = () => {
            const inv = invReq.result;
            if (inv) {
              const stockMap = { ...(inv.stockByWarehouse || {}) };
              for (const [whId, qty] of whMap.entries()) {
                stockMap[whId] = (Number(stockMap[whId]) || 0) + qty;
              }
              invStore.put({ ...inv, stockByWarehouse: stockMap, updatedAt: now });
            }
          };
        }
      }

      prodStore.delete(id);

      if (hasTrStore) {
        const trStore = tx.objectStore('treasuryTransactions');
        if (trStore.indexNames.contains('refKey')) {
          const curReq = trStore.index('refKey').openCursor(IDBKeyRange.only(`products:${id}`));
          curReq.onsuccess = (e) => {
            const cursor = e.target.result;
            if (cursor) {
              cursor.delete();
              cursor.continue();
            }
          };
        }
      }
    };

    tx.oncomplete = () => resolve(true);
    tx.onerror = (e) => reject(e.target.error);
  });
}

async function getAllProducts() {
  return getAllFromStore('products');
}

// --------------------------------------------------------------------------
// المخازن المتعددة والمخزون والتحويلات (Warehouses, Inventory & Transfers)
// --------------------------------------------------------------------------

async function getAllWarehouses() {
  return getAllFromStore('warehouses');
}

async function addWarehouse(wh) {
  return addToStore('warehouses', {
    name: (wh.name || '').trim(),
    location: (wh.location || '').trim(),
    notes: (wh.notes || '').trim(),
    isDefault: Boolean(wh.isDefault),
    createdAt: new Date().toISOString(),
  });
}

async function updateWarehouse(wh) {
  const updated = {
    ...wh,
    id: Number(wh.id),
    name: (wh.name || '').trim(),
    location: (wh.location || '').trim(),
    notes: (wh.notes || '').trim(),
    updatedAt: new Date().toISOString(),
  };
  await putInStore('warehouses', updated);
  return updated;
}

async function deleteWarehouse(id) {
  return deleteFromStore('warehouses', id);
}

async function getAllInventory() {
  return getAllFromStore('inventory');
}

async function getInventoryItem(id) {
  return getByIdFromStore('inventory', id);
}

async function addInventoryItem(item) {
  const newItem = {
    name: (item.name || '').trim(),
    category: (item.category || 'قطع غيار عامة').trim(),
    unit: (item.unit || 'قطعة').trim(),
    costPrice: Number(item.costPrice) || 0,
    sellPrice: Number(item.sellPrice) || 0,
    minStock: Number(item.minStock) || 2,
    stockByWarehouse: item.stockByWarehouse || {},
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  return addToStore('inventory', newItem);
}

async function updateInventoryItem(item) {
  const existing = await getInventoryItem(item.id);
  const updated = {
    ...(existing || {}),
    ...item,
    id: Number(item.id),
    name: (item.name || '').trim(),
    category: (item.category || 'قطع غيار عامة').trim(),
    unit: (item.unit || 'قطعة').trim(),
    costPrice: Number(item.costPrice) || 0,
    sellPrice: Number(item.sellPrice) || 0,
    minStock: Number(item.minStock) || 2,
    stockByWarehouse: item.stockByWarehouse || (existing ? existing.stockByWarehouse : {}),
    updatedAt: new Date().toISOString(),
  };
  await putInStore('inventory', updated);
  return updated;
}

async function deleteInventoryItem(id) {
  return deleteFromStore('inventory', id);
}

async function getAllTransfers() {
  const list = await getAllFromStore('transfers');
  return list.sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
}

/**
 * تحويل كمية بضاعة بين مخزنين بشكل ذري في IndexedDB
 */
async function transferStock({ inventoryId, fromWarehouseId, toWarehouseId, qty, date, notes }) {
  const itemId = Number(inventoryId);
  const fromId = String(fromWarehouseId);
  const toId = String(toWarehouseId);
  const amount = Number(qty) || 0;

  if (!itemId || !fromId || !toId || fromId === toId) {
    throw new Error('يرجى اختيار الصنف ومخزنين مختلفين للتحويل');
  }
  if (amount <= 0) {
    throw new Error('يرجى إدخال كمية صحيحة أكبر من صفر');
  }

  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['inventory', 'transfers'], 'readwrite');
    const invStore = tx.objectStore('inventory');
    const trStore = tx.objectStore('transfers');

    const getReq = invStore.get(itemId);
    getReq.onsuccess = () => {
      const item = getReq.result;
      if (!item) {
        try { tx.abort(); } catch {}
        reject(new Error('الصنف غير موجود في المخزون'));
        return;
      }

      const stockMap = { ...(item.stockByWarehouse || {}) };
      const available = Number(stockMap[fromId]) || 0;

      if (available < amount) {
        try { tx.abort(); } catch {}
        reject(new Error(`الكمية المتاحة في المخزن المصدر (${available}) أقل من المطلوب (${amount})`));
        return;
      }

      stockMap[fromId] = available - amount;
      stockMap[toId] = (Number(stockMap[toId]) || 0) + amount;

      invStore.put({
        ...item,
        stockByWarehouse: stockMap,
        updatedAt: new Date().toISOString(),
      });

      const transferRecord = {
        inventoryId: itemId,
        itemName: item.name,
        fromWarehouseId: Number(fromWarehouseId),
        toWarehouseId: Number(toWarehouseId),
        qty: amount,
        date: date || getLocalTodayDate(),
        notes: (notes || '').trim(),
        createdAt: new Date().toISOString(),
      };
      trStore.add(transferRecord);
    };

    tx.oncomplete = () => resolve(true);
    tx.onerror = (e) => reject(e.target.error);
  });
}

/**
 * خصم كميات عدة أصناف من مخزن محدد (يستخدم عند تجميع مبيعات الشكك في بند واحد)
 */
async function deductWarehouseStockItems(warehouseId, items) {
  const whId = warehouseId ? Number(warehouseId) : null;
  const list = Array.isArray(items) ? items.filter((it) => it && it.inventoryId && (Number(it.qty) || 0) > 0) : [];
  if (!whId || list.length === 0) return true;

  // تجميع الكميات لكل صنف قبل التحديث لتجنب تضارب القراءة عند تكرار نفس الصنف
  const qtyByInv = new Map();
  for (const item of list) {
    const invId = Number(item.inventoryId);
    const qty = Number(item.qty) || 0;
    if (invId && qty > 0) {
      qtyByInv.set(invId, (qtyByInv.get(invId) || 0) + qty);
    }
  }
  if (qtyByInv.size === 0) return true;

  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['inventory'], 'readwrite');
    const invStore = tx.objectStore('inventory');
    const now = new Date().toISOString();

    for (const [invId, totalQty] of qtyByInv.entries()) {
      const req = invStore.get(invId);
      req.onsuccess = () => {
        const inv = req.result;
        if (inv) {
          const stockMap = { ...(inv.stockByWarehouse || {}) };
          const current = Number(stockMap[whId]) || 0;
          stockMap[whId] = Math.max(0, current - totalQty);
          invStore.put({ ...inv, stockByWarehouse: stockMap, updatedAt: now });
        }
      };
    }

    tx.oncomplete = () => resolve(true);
    tx.onerror = (e) => reject(e.target.error);
  });
}

// --------------------------------------------------------------------------
// الموردين وفواتير الشراء (Suppliers & Purchase Invoices)
// --------------------------------------------------------------------------

async function getAllSuppliers() {
  return getAllFromStore('suppliers');
}

async function getSupplier(id) {
  return getByIdFromStore('suppliers', Number(id));
}

async function getPurchasesBySupplier(supplierId) {
  const list = await getAllPurchases();
  const sId = Number(supplierId);
  return list.filter((p) => Number(p.supplierId) === sId);
}

async function addSupplier(supplier) {
  return addToStore('suppliers', {
    name: (supplier.name || '').trim(),
    company: (supplier.company || '').trim(),
    phone: (supplier.phone || '').trim(),
    notes: (supplier.notes || '').trim(),
    createdAt: new Date().toISOString(),
  });
}

async function updateSupplier(supplier) {
  const updated = {
    ...supplier,
    id: Number(supplier.id),
    name: (supplier.name || '').trim(),
    company: (supplier.company || '').trim(),
    phone: (supplier.phone || '').trim(),
    notes: (supplier.notes || '').trim(),
    updatedAt: new Date().toISOString(),
  };
  await putInStore('suppliers', updated);
  return updated;
}

async function deleteSupplier(id) {
  return deleteFromStore('suppliers', id);
}

async function getAllPurchases() {
  const list = await getAllFromStore('purchases');
  return list.sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
}

async function getActiveSupplierPurchases(supplierId = null) {
  const [purchases, suppliers] = await Promise.all([
    getAllPurchases(),
    getAllSuppliers(),
  ]);
  const supMap = {};
  for (const s of suppliers) supMap[Number(s.id)] = s;
  const sIdNum = supplierId ? Number(supplierId) : null;

  return purchases
    .filter((p) => {
      if (p.isArchived) return false;
      if (sIdNum && Number(p.supplierId) !== sIdNum) return false;
      return true;
    })
    .map((p) => {
      const sup = supMap[Number(p.supplierId)];
      return {
        ...p,
        supplierName: (p.supplierName || (sup && sup.name) || `مورد #${p.supplierId}`).trim(),
        supplierCompany: (sup && sup.company) || '',
      };
    });
}

/**
 * تسجيل فاتورة شراء جديدة وزيادة كميات الأصناف في المخزن المحدد تلقائياً
 */
async function addPurchaseInvoice(invoice) {
  const db = await openDatabase();
  const supplierId = Number(invoice.supplierId);
  const warehouseId = Number(invoice.warehouseId);
  const rawItems = Array.isArray(invoice.items) ? invoice.items : [];
  const items = rawItems.map((it) => ({ ...it }));
  const totalAmount = items.reduce((sum, it) => sum + ((Number(it.qty) || 0) * (Number(it.unitCost) || 0)), 0);
  const paidAmount = Math.max(0, Number(invoice.paidAmount) || 0);
  const remainingAmount = Math.max(0, totalAmount - paidAmount);
  const treasuryId = paidAmount > 0 ? normalizeTreasuryId(invoice.treasuryId) : null;
  const date = invoice.date || getLocalTodayDate();
  const createdAt = new Date().toISOString();

  return new Promise((resolve, reject) => {
    const hasTrStore = db.objectStoreNames.contains('treasuryTransactions');
    const stores = hasTrStore ? ['purchases', 'inventory', 'treasuryTransactions'] : ['purchases', 'inventory'];
    const tx = db.transaction(stores, 'readwrite');
    const purStore = tx.objectStore('purchases');
    const invStore = tx.objectStore('inventory');

    const record = {
      type: 'invoice',
      invoiceNumber: (invoice.invoiceNumber || `PUR-${Date.now().toString().slice(-6)}`).trim(),
      supplierId,
      supplierName: (invoice.supplierName || '').trim(),
      warehouseId,
      warehouseName: (invoice.warehouseName || '').trim(),
      date,
      items,
      totalAmount,
      paidAmount,
      remainingAmount,
      treasuryId,
      notes: (invoice.notes || '').trim(),
      createdAt,
    };

    let createdId = null;
    let pendingNewInvAdds = 0;
    let itemsLinkedUpdated = false;

    const syncCreatedIdsToPurchaseRecord = () => {
      if (createdId !== null && pendingNewInvAdds === 0 && itemsLinkedUpdated) {
        purStore.put({ id: createdId, ...record });
      }
    };

    const purReq = purStore.add(record);
    purReq.onsuccess = () => {
      createdId = purReq.result;
      if (hasTrStore && paidAmount > 0) {
        tx.objectStore('treasuryTransactions').add({
          treasuryId,
          direction: 'out',
          type: 'supplier_pay_out',
          amount: paidAmount,
          date,
          title: `سداد جزء من فاتورة شراء ${record.invoiceNumber}`,
          partyName: record.supplierName || 'مورد',
          notes: record.notes || 'دفعة مقدمة لفاتورة شراء',
          transferGroupId: null,
          counterpartTreasuryId: null,
          refStore: 'purchases',
          refId: createdId,
          refKey: `purchases:${createdId}`,
          createdAt,
        });
      }
      syncCreatedIdsToPurchaseRecord();
    };

    // تجميع الأصناف الموجودة مسبقاً لتجنب تضارب التحديث إذا تكرر نفس الصنف داخل الفاتورة
    const existingInvUpdates = new Map();
    const newInvItems = [];

    items.forEach((item, idx) => {
      const qty = Number(item.qty) || 0;
      const unitCost = Number(item.unitCost) || 0;
      const unitSell = Number(item.unitSell) || 0;
      if (qty <= 0) return;

      if (item.inventoryId) {
        const invId = Number(item.inventoryId);
        const prev = existingInvUpdates.get(invId) || { qty: 0, unitCost: 0, unitSell: 0 };
        existingInvUpdates.set(invId, {
          qty: prev.qty + qty,
          unitCost: unitCost > 0 ? unitCost : prev.unitCost,
          unitSell: unitSell > 0 ? unitSell : prev.unitSell,
        });
      } else if (item.name) {
        newInvItems.push({ idx, item, qty, unitCost, unitSell });
      }
    });

    const now = new Date().toISOString();
    for (const [invId, agg] of existingInvUpdates.entries()) {
      const invReq = invStore.get(invId);
      invReq.onsuccess = () => {
        const inv = invReq.result;
        if (inv) {
          const stockMap = { ...(inv.stockByWarehouse || {}) };
          stockMap[warehouseId] = (Number(stockMap[warehouseId]) || 0) + agg.qty;
          invStore.put({
            ...inv,
            costPrice: agg.unitCost > 0 ? agg.unitCost : inv.costPrice,
            sellPrice: agg.unitSell > 0 ? agg.unitSell : inv.sellPrice,
            stockByWarehouse: stockMap,
            updatedAt: now,
          });
        }
      };
    }

    pendingNewInvAdds = newInvItems.length;
    for (const entry of newInvItems) {
      const stockMap = {};
      stockMap[warehouseId] = entry.qty;
      const addReq = invStore.add({
        name: entry.item.name.trim(),
        category: (entry.item.category || 'الحدادة').trim(),
        unit: 'قطعة',
        costPrice: entry.unitCost,
        sellPrice: entry.unitSell > 0 ? entry.unitSell : Math.round(entry.unitCost * 1.25),
        minStock: 2,
        stockByWarehouse: stockMap,
        createdAt: now,
        updatedAt: now,
      });
      addReq.onsuccess = () => {
        items[entry.idx].inventoryId = addReq.result;
        itemsLinkedUpdated = true;
        pendingNewInvAdds -= 1;
        syncCreatedIdsToPurchaseRecord();
      };
    }

    tx.oncomplete = () => resolve({ id: createdId, ...record });
    tx.onerror = (e) => reject(e.target.error);
  });
}

/**
 * تسجيل دفعة سداد لمورد (تُخصم من إجمالي المتبقي للمورد ومن الخزنة المختارة)
 */
async function addSupplierPayment({ supplierId, supplierName, amount, date, notes, treasuryId = 'cash' }) {
  const paid = Math.abs(Number(amount) || 0);
  if (paid <= 0) throw new Error('يرجى إدخال مبلغ سداد صحيح');
  const resolvedTreasuryId = normalizeTreasuryId(treasuryId);
  const resolvedDate = date || getLocalTodayDate();
  const createdAt = new Date().toISOString();
  const db = await openDatabase();
  const hasTrStore = db.objectStoreNames.contains('treasuryTransactions');

  return new Promise((resolve, reject) => {
    const stores = hasTrStore ? ['purchases', 'treasuryTransactions'] : ['purchases'];
    const tx = db.transaction(stores, 'readwrite');
    const record = {
      type: 'payment',
      invoiceNumber: `PAY-${Date.now().toString().slice(-6)}`,
      supplierId: Number(supplierId),
      supplierName: (supplierName || '').trim(),
      date: resolvedDate,
      items: [],
      totalAmount: 0,
      paidAmount: paid,
      remainingAmount: -paid,
      treasuryId: resolvedTreasuryId,
      notes: (notes || 'سداد دفعة للمورد').trim(),
      createdAt,
    };

    const req = tx.objectStore('purchases').add(record);
    let createdId = null;
    req.onsuccess = () => {
      createdId = req.result;
      if (hasTrStore) {
        tx.objectStore('treasuryTransactions').add({
          treasuryId: resolvedTreasuryId,
          direction: 'out',
          type: 'supplier_pay_out',
          amount: paid,
          date: resolvedDate,
          title: `سداد دفعة للمورد (${record.invoiceNumber})`,
          partyName: record.supplierName || 'مورد',
          notes: record.notes,
          transferGroupId: null,
          counterpartTreasuryId: null,
          refStore: 'purchases',
          refId: createdId,
          refKey: `purchases:${createdId}`,
          createdAt,
        });
      }
    };
    tx.oncomplete = () => resolve({ id: createdId, ...record });
    tx.onerror = (e) => reject(e.target.error);
  });
}

/**
 * تسجيل فاتورة بيع أو مرتجع بضاعة للمورد (تُخصم من المخزن ومن رصيد المورد)
 */
async function addSupplierSaleOrReturn(sale) {
  const db = await openDatabase();
  const supplierId = Number(sale.supplierId);
  const warehouseId = Number(sale.warehouseId);
  const items = Array.isArray(sale.items) ? sale.items : [];
  const totalAmount = items.reduce((sum, it) => sum + ((Number(it.qty) || 0) * (Number(it.unitPrice) || 0)), 0);
  const paidAmount = Math.max(0, Number(sale.paidAmount) || 0);
  const creditDeduction = totalAmount - paidAmount;
  const treasuryId = paidAmount > 0 ? normalizeTreasuryId(sale.treasuryId) : null;
  const date = sale.date || getLocalTodayDate();
  const createdAt = new Date().toISOString();

  return new Promise((resolve, reject) => {
    const hasTrStore = db.objectStoreNames.contains('treasuryTransactions');
    const stores = hasTrStore ? ['purchases', 'inventory', 'treasuryTransactions'] : ['purchases', 'inventory'];
    const tx = db.transaction(stores, 'readwrite');
    const purStore = tx.objectStore('purchases');
    const invStore = tx.objectStore('inventory');

    const record = {
      type: 'sale_to_supplier',
      invoiceNumber: (sale.invoiceNumber || `SUP-SLS-${Date.now().toString().slice(-5)}`).trim(),
      supplierId,
      supplierName: (sale.supplierName || '').trim(),
      warehouseId,
      warehouseName: (sale.warehouseName || '').trim(),
      date,
      items,
      totalAmount,
      paidAmount,
      remainingAmount: -creditDeduction,
      treasuryId,
      notes: (sale.notes || 'بيع / مرتجع بضاعة للمورد').trim(),
      createdAt,
    };

    const purReq = purStore.add(record);
    let createdId = null;
    purReq.onsuccess = () => {
      createdId = purReq.result;
      if (hasTrStore && paidAmount > 0) {
        tx.objectStore('treasuryTransactions').add({
          treasuryId,
          direction: 'in',
          type: 'supplier_sale_in',
          amount: paidAmount,
          date,
          title: `تحصيل نقدي من مرتجع/بيع للمورد (${record.invoiceNumber})`,
          partyName: record.supplierName || 'مورد',
          notes: record.notes,
          transferGroupId: null,
          counterpartTreasuryId: null,
          refStore: 'purchases',
          refId: createdId,
          refKey: `purchases:${createdId}`,
          createdAt,
        });
      }
    };

    // خصم الكمية المباعة/المرتجعة للمورد من المخزن المحدد (مع تجميع التكرارات)
    const deductByInv = new Map();
    for (const item of items) {
      const qty = Number(item.qty) || 0;
      if (item.inventoryId && warehouseId && qty > 0) {
        const invId = Number(item.inventoryId);
        deductByInv.set(invId, (deductByInv.get(invId) || 0) + qty);
      }
    }
    const now = new Date().toISOString();
    for (const [invId, totalQty] of deductByInv.entries()) {
      const invReq = invStore.get(invId);
      invReq.onsuccess = () => {
        const inv = invReq.result;
        if (inv) {
          const stockMap = { ...(inv.stockByWarehouse || {}) };
          const current = Number(stockMap[warehouseId]) || 0;
          stockMap[warehouseId] = Math.max(0, current - totalQty);
          invStore.put({
            ...inv,
            stockByWarehouse: stockMap,
            updatedAt: now,
          });
        }
      };
    }

    tx.oncomplete = () => resolve({ id: createdId, ...record });
    tx.onerror = (e) => reject(e.target.error);
  });
}

async function deletePurchaseRecord(id) {
  const numId = Number(id);
  const db = await openDatabase();
  const hasTrStore = db.objectStoreNames.contains('treasuryTransactions');
  const hasInvStore = db.objectStoreNames.contains('inventory');

  return new Promise((resolve, reject) => {
    const stores = ['purchases'];
    if (hasInvStore) stores.push('inventory');
    if (hasTrStore) stores.push('treasuryTransactions');

    const tx = db.transaction(stores, 'readwrite');
    const purStore = tx.objectStore('purchases');
    const invStore = hasInvStore ? tx.objectStore('inventory') : null;

    const getReq = purStore.get(numId);
    getReq.onsuccess = () => {
      const rec = getReq.result;

      // عكس أثر المخزون عند حذف فاتورة شراء أو بيع/مرتجع للمورد
      if (rec && invStore && rec.warehouseId && Array.isArray(rec.items) && rec.type !== 'payment') {
        const whId = Number(rec.warehouseId);
        const isSaleToSup = rec.type === 'sale_to_supplier';
        const deltaByInv = new Map();

        for (const it of rec.items) {
          const invId = it && it.inventoryId ? Number(it.inventoryId) : 0;
          const qty = Number(it && it.qty) || 0;
          if (invId && qty > 0) {
            const delta = isSaleToSup ? qty : -qty;
            deltaByInv.set(invId, (deltaByInv.get(invId) || 0) + delta);
          }
        }

        const now = new Date().toISOString();
        for (const [invId, delta] of deltaByInv.entries()) {
          const invReq = invStore.get(invId);
          invReq.onsuccess = () => {
            const inv = invReq.result;
            if (inv) {
              const stockMap = { ...(inv.stockByWarehouse || {}) };
              const current = Number(stockMap[whId]) || 0;
              stockMap[whId] = Math.max(0, current + delta);
              invStore.put({ ...inv, stockByWarehouse: stockMap, updatedAt: now });
            }
          };
        }
      }

      purStore.delete(numId);

      if (hasTrStore) {
        const trStore = tx.objectStore('treasuryTransactions');
        if (trStore.indexNames.contains('refKey')) {
          const curReq = trStore.index('refKey').openCursor(IDBKeyRange.only(`purchases:${numId}`));
          curReq.onsuccess = (e) => {
            const cursor = e.target.result;
            if (cursor) {
              cursor.delete();
              cursor.continue();
            }
          };
        }
      }
    };

    tx.oncomplete = () => resolve(true);
    tx.onerror = (e) => reject(e.target.error);
  });
}

async function getSuppliersWithBalanceSummary() {
  const [suppliers, purchases] = await Promise.all([
    getAllSuppliers(),
    getAllPurchases(),
  ]);

  const balanceMap = {};
  const totalPurMap = {};
  const totalPaidMap = {};
  const totalSalesMap = {};

  for (const p of purchases) {
    const sId = p.supplierId;
    if (p.type === 'payment') {
      const paid = Number(p.paidAmount) || 0;
      totalPaidMap[sId] = (totalPaidMap[sId] || 0) + paid;
      balanceMap[sId] = (balanceMap[sId] || 0) - paid;
    } else if (p.type === 'sale_to_supplier') {
      const tot = Number(p.totalAmount) || 0;
      const paid = Number(p.paidAmount) || 0;
      totalSalesMap[sId] = (totalSalesMap[sId] || 0) + tot;
      balanceMap[sId] = (balanceMap[sId] || 0) - (tot - paid);
    } else {
      const tot = Number(p.totalAmount) || 0;
      const paid = Number(p.paidAmount) || 0;
      totalPurMap[sId] = (totalPurMap[sId] || 0) + tot;
      totalPaidMap[sId] = (totalPaidMap[sId] || 0) + paid;
      balanceMap[sId] = (balanceMap[sId] || 0) + (tot - paid);
    }
  }

  return suppliers.map((s) => ({
    ...s,
    totalPurchases: totalPurMap[s.id] || 0,
    totalPaid: totalPaidMap[s.id] || 0,
    totalSalesToSupplier: totalSalesMap[s.id] || 0,
    remainingBalance: balanceMap[s.id] || 0,
  }));
}

/**
 * جلب التقرير التفصيلي الكامل لمورد واحد (الشراء، البيع للمورد، المدفوعات، وحركة بيع بضاعة هذا المورد للعملاء)
 */
async function getSupplierDetailedReport(supplierId) {
  const sId = Number(supplierId);
  const [supplier, ledger, cashSales, customerProducts, customers] = await Promise.all([
    getSupplier(sId),
    getPurchasesBySupplier(sId),
    getAllCashSales(),
    getAllProducts(),
    getAllCustomers(),
  ]);

  if (!supplier) return null;

  const customerMap = {};
  customers.forEach((c) => {
    customerMap[Number(c.id)] = c.name;
  });

  let totalPurchases = 0;
  let totalPaid = 0;
  let totalSalesToSupplier = 0;
  let netRemaining = 0;
  let invoicesCount = 0;
  let salesToSupplierCount = 0;
  let paymentsCount = 0;

  const suppliedInventoryIds = new Set();
  const suppliedItemNames = new Set();
  const norm = (str) => (str || '').toString().trim().toLowerCase();

  for (const p of ledger) {
    if (p.type === 'payment') {
      const paid = Number(p.paidAmount) || 0;
      totalPaid += paid;
      netRemaining -= paid;
      paymentsCount += 1;
    } else if (p.type === 'sale_to_supplier') {
      const tot = Number(p.totalAmount) || 0;
      const paid = Number(p.paidAmount) || 0;
      totalSalesToSupplier += tot;
      netRemaining -= (tot - paid);
      salesToSupplierCount += 1;
    } else {
      const tot = Number(p.totalAmount) || 0;
      const paid = Number(p.paidAmount) || 0;
      totalPurchases += tot;
      totalPaid += paid;
      netRemaining += (tot - paid);
      invoicesCount += 1;

      for (const it of p.items || []) {
        if (it.inventoryId) suppliedInventoryIds.add(Number(it.inventoryId));
        if (it.name) suppliedItemNames.add(norm(it.name));
      }
    }
  }

  // تتبع مبيعات الأصناف الموردة من هذا المورد للعملاء (كاش + شكك)
  const suppliedItemSales = [];
  const hasSuppliedItems = suppliedInventoryIds.size > 0 || suppliedItemNames.size > 0;

  if (hasSuppliedItems) {
    for (const sale of cashSales) {
      for (const it of sale.items || []) {
        const matchesId = it.inventoryId && suppliedInventoryIds.has(Number(it.inventoryId));
        const matchesName = it.name && suppliedItemNames.has(norm(it.name));
        if (matchesId || matchesName) {
          const qty = Number(it.qty) || 1;
          const unitPrice = Number(it.unitPrice) || 0;
          const unitCost = Number(it.costPrice) || 0;
          const saleTotal = qty * unitPrice;
          const costTotal = qty * unitCost;
          suppliedItemSales.push({
            source: 'كاش',
            invoiceNumber: sale.invoiceNumber || '-',
            customerName: sale.customerName || 'عميل نقدي',
            itemName: it.name,
            qty,
            date: sale.date || sale.createdAt,
            saleTotal,
            costTotal,
            profit: saleTotal - costTotal,
          });
        }
      }
    }

    for (const prod of customerProducts) {
      const price = Number(prod.price) || 0;
      if (price <= 0 || prod.type === 'payment') continue;
      const matchesId = prod.inventoryId && suppliedInventoryIds.has(Number(prod.inventoryId));
      const cleanName = norm(String(prod.name || '').replace(/\s*\(×\d+.*?\)\s*$/g, ''));
      const matchesName = cleanName && suppliedItemNames.has(cleanName);
      if (matchesId || matchesName) {
        const costTotal = Number(prod.costTotal) || ((Number(prod.costPrice) || 0) * (Number(prod.qty) || 1));
        suppliedItemSales.push({
          source: 'شكك',
          invoiceNumber: `عميل #${prod.customerId}`,
          customerName: customerMap[Number(prod.customerId)] || `عميل #${prod.customerId}`,
          itemName: prod.name,
          qty: Number(prod.qty) || 1,
          date: prod.date || prod.createdAt,
          saleTotal: price,
          costTotal,
          profit: price - costTotal,
        });
      }
    }

    suppliedItemSales.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
  }

  return {
    supplier,
    ledger,
    suppliedItemSales,
    summary: {
      totalPurchases,
      totalPaid,
      totalSalesToSupplier,
      netRemaining,
      invoicesCount,
      salesToSupplierCount,
      paymentsCount,
    },
  };
}

// --------------------------------------------------------------------------
// المبيعات المباشرة (كاش / فودافون كاش / إنستا باي / دفع جزئي + شكك)
// --------------------------------------------------------------------------

async function getAllCashSales() {
  const list = await getAllFromStore('cashSales');
  return list.sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
}

async function addCashSale(sale) {
  const db = await openDatabase();
  const rawItems = Array.isArray(sale.items) ? sale.items : [];
  const paymentMethod = sale.paymentMethod || 'cash'; // 'cash' | 'vodafone_cash' | 'instapay' | 'partial'
  const isPartial = paymentMethod === 'partial';
  const date = sale.date || getLocalTodayDate();
  const createdAt = sale.createdAt || new Date().toISOString();

  return new Promise((resolve, reject) => {
    const hasTrStore = db.objectStoreNames.contains('treasuryTransactions');
    const stores = ['cashSales', 'inventory', 'products'];
    if (hasTrStore) stores.push('treasuryTransactions');

    const tx = db.transaction(stores, 'readwrite');
    const saleStore = tx.objectStore('cashSales');
    const invStore = tx.objectStore('inventory');

    // قراءة أصناف المخزون المرتبطة أولاً لتثبيت سعر التكلفة وقت البيع وخصم الكميات بدقة
    const invIdsToFetch = [...new Set(rawItems.map((it) => Number(it.inventoryId)).filter(Boolean))];
    const invCache = new Map();

    const finalizeTransaction = () => {
      // تثبيت سعر الشراء (التكلفة) وقت البيع داخل كل بند من بنود الفاتورة
      const items = rawItems.map((it) => {
        const qty = Number(it.qty) || 1;
        const unitPrice = Number(it.unitPrice) || 0;
        const inv = it.inventoryId ? invCache.get(Number(it.inventoryId)) : null;
        const explicitCost =
          it.costPrice !== undefined && it.costPrice !== null && it.costPrice !== ''
            ? Number(it.costPrice) || 0
            : null;
        const snapshotCostPrice =
          explicitCost !== null && (explicitCost > 0 || !inv)
            ? explicitCost
            : (inv ? Number(inv.costPrice) || 0 : 0);
        return {
          ...it,
          qty,
          unitPrice,
          costPrice: snapshotCostPrice,
          costTotal: Math.round(qty * snapshotCostPrice * 100) / 100,
        };
      });

      const invoiceTotal = items.reduce((sum, it) => sum + it.qty * it.unitPrice, 0);
      const fullCost = items.reduce((sum, it) => sum + it.costTotal, 0);

      const paidAmount = isPartial
        ? Math.max(0, Math.min(invoiceTotal, Number(sale.paidAmount) || 0))
        : invoiceTotal;
      const shekekAmount = isPartial ? Math.max(0, invoiceTotal - paidAmount) : 0;

      const treasuryId = normalizeTreasuryId(isPartial ? sale.treasuryId : paymentMethod);
      const paidRatio = invoiceTotal > 0 ? paidAmount / invoiceTotal : 1;
      const immediateCost = isPartial ? Math.round(fullCost * paidRatio * 100) / 100 : fullCost;
      const shekekCost = isPartial ? Math.max(0, Math.round((fullCost - immediateCost) * 100) / 100) : 0;

      const record = {
        invoiceNumber: (sale.invoiceNumber || `SLS-${Date.now().toString().slice(-6)}`).trim(),
        customerId: sale.customerId ? Number(sale.customerId) : null,
        customerName: (sale.customerName || 'عميل نقدي').trim(),
        warehouseId: sale.warehouseId ? Number(sale.warehouseId) : null,
        warehouseName: (sale.warehouseName || '').trim(),
        date,
        items,
        paymentMethod,
        treasuryId,
        invoiceTotal,
        paidAmount,
        shekekAmount,
        totalAmount: paidAmount, // المحصل الفوري (لتجنب ازدواج الحساب مع الشكك في الأرباح)
        totalCost: immediateCost,
        fullCost,
        shekekProductId: null,
        isArchived: Boolean(sale.isArchived),
        archivedAt: sale.isArchived ? createdAt : null,
        notes: (sale.notes || '').trim(),
        createdAt,
      };

      let createdId = null;
      const req = saleStore.add(record);
      req.onsuccess = () => {
        createdId = req.result;

        if (hasTrStore && paidAmount > 0) {
          const tMeta = getTreasuryAccountMeta(treasuryId);
          tx.objectStore('treasuryTransactions').add({
            treasuryId,
            direction: 'in',
            type: 'sale_in',
            amount: paidAmount,
            date,
            title: isPartial
              ? `دفعة مقدمة فاتورة ${record.invoiceNumber} (${tMeta.shortName})`
              : `فاتورة بيع ${record.invoiceNumber} (${tMeta.shortName})`,
            partyName: record.customerName,
            notes: isPartial
              ? `مدفوع ${paidAmount} والباقي ${shekekAmount} شكك`
              : (record.notes || 'بيع مباشر'),
            transferGroupId: null,
            counterpartTreasuryId: null,
            refStore: 'cashSales',
            refId: createdId,
            refKey: `cashSales:${createdId}`,
            createdAt,
          });
        }

        if (isPartial && shekekAmount > 0 && record.customerId) {
          const combinedName = items
            .map((it) => (Number(it.qty) > 1 ? `${String(it.name || '').trim()} (×${it.qty})` : String(it.name || '').trim()))
            .join(' + ');
          const shekekProd = {
            customerId: record.customerId,
            customerName: record.customerName,
            name: `متبقي فاتورة ${record.invoiceNumber}: ${combinedName} (إجمالي ${invoiceTotal} - مدفوع ${paidAmount})`,
            price: shekekAmount,
            qty: 1,
            unitPrice: shekekAmount,
            costPrice: shekekCost,
            costTotal: shekekCost,
            inventoryId: null,
            warehouseId: record.warehouseId,
            warehouseName: record.warehouseName,
            type: 'item',
            posInvoice: false,
            isArchived: Boolean(record.isArchived),
            archiveBatchId: null,
            archivedAt: record.archivedAt || null,
            date,
            createdAt,
          };
          const prodReq = tx.objectStore('products').add(shekekProd);
          prodReq.onsuccess = () => {
            record.shekekProductId = prodReq.result;
            saleStore.put({ id: createdId, ...record });
          };
        }
      };

      // خصم الكميات من المخزن المحدد مرة واحدة
      for (const item of items) {
        const qty = Number(item.qty) || 1;
        const whId = item.warehouseId || sale.warehouseId;
        if (item.inventoryId && whId && qty > 0) {
          const inv = invCache.get(Number(item.inventoryId));
          if (inv) {
            const stockMap = { ...(inv.stockByWarehouse || {}) };
            const current = Number(stockMap[whId]) || 0;
            stockMap[whId] = Math.max(0, current - qty);
            inv.stockByWarehouse = stockMap;
            invStore.put({ ...inv, stockByWarehouse: stockMap, updatedAt: new Date().toISOString() });
          }
        }
      }

      tx.oncomplete = () => resolve({ id: createdId, ...record });
    };

    if (invIdsToFetch.length === 0) {
      finalizeTransaction();
    } else {
      let pending = invIdsToFetch.length;
      for (const invId of invIdsToFetch) {
        const gReq = invStore.get(invId);
        gReq.onsuccess = () => {
          if (gReq.result) invCache.set(invId, gReq.result);
          pending -= 1;
          if (pending === 0) finalizeTransaction();
        };
        gReq.onerror = () => {
          pending -= 1;
          if (pending === 0) finalizeTransaction();
        };
      }
    }

    tx.onerror = (e) => reject(e.target.error);
  });
}

async function setCashSaleArchived(id, isArchived) {
  const existing = await getByIdFromStore('cashSales', id);
  if (!existing) throw new Error('الفاتورة غير موجودة');
  const archivedAt = isArchived ? new Date().toISOString() : null;
  const updated = {
    ...existing,
    isArchived: Boolean(isArchived),
    archivedAt,
  };
  await putInStore('cashSales', updated);
  if (existing.shekekProductId) {
    const linkedProd = await getByIdFromStore('products', Number(existing.shekekProductId));
    if (linkedProd) {
      await putInStore('products', {
        ...linkedProd,
        isArchived: Boolean(isArchived),
        archivedAt,
      });
    }
  }
  return updated;
}

async function deleteCashSale(id) {
  const numId = Number(id);
  const db = await openDatabase();
  const hasTrStore = db.objectStoreNames.contains('treasuryTransactions');
  const hasInvStore = db.objectStoreNames.contains('inventory');

  return new Promise((resolve, reject) => {
    const stores = ['cashSales', 'products'];
    if (hasInvStore) stores.push('inventory');
    if (hasTrStore) stores.push('treasuryTransactions');

    const tx = db.transaction(stores, 'readwrite');
    const saleStore = tx.objectStore('cashSales');
    const invStore = hasInvStore ? tx.objectStore('inventory') : null;
    const getReq = saleStore.get(numId);

    getReq.onsuccess = () => {
      const sale = getReq.result;

      // استرجاع الكميات المباعة للمخزون بدقة (مع تجميع التكرارات)
      if (sale && invStore && Array.isArray(sale.items)) {
        const restoreByInv = new Map();
        for (const item of sale.items) {
          const invId = item && item.inventoryId ? Number(item.inventoryId) : 0;
          const whId = Number((item && item.warehouseId) || sale.warehouseId || 0);
          const qty = Number(item && item.qty) || 1;
          if (!invId || !whId || qty <= 0) continue;
          if (!restoreByInv.has(invId)) restoreByInv.set(invId, new Map());
          const whMap = restoreByInv.get(invId);
          whMap.set(whId, (whMap.get(whId) || 0) + qty);
        }

        const now = new Date().toISOString();
        for (const [invId, whMap] of restoreByInv.entries()) {
          const invReq = invStore.get(invId);
          invReq.onsuccess = () => {
            const inv = invReq.result;
            if (inv) {
              const stockMap = { ...(inv.stockByWarehouse || {}) };
              for (const [whId, qty] of whMap.entries()) {
                stockMap[whId] = (Number(stockMap[whId]) || 0) + qty;
              }
              invStore.put({ ...inv, stockByWarehouse: stockMap, updatedAt: now });
            }
          };
        }
      }

      saleStore.delete(numId);

      if (sale && sale.shekekProductId) {
        tx.objectStore('products').delete(Number(sale.shekekProductId));
      }

      if (hasTrStore) {
        const trStore = tx.objectStore('treasuryTransactions');
        if (trStore.indexNames.contains('refKey')) {
          const curReq = trStore.index('refKey').openCursor(IDBKeyRange.only(`cashSales:${numId}`));
          curReq.onsuccess = (e) => {
            const cursor = e.target.result;
            if (cursor) {
              cursor.delete();
              cursor.continue();
            }
          };
        }
      }
    };

    tx.oncomplete = () => resolve(true);
    tx.onerror = (e) => reject(e.target.error);
  });
}

// --------------------------------------------------------------------------
// نظام أرشفة الفواتير والمجموعات (Invoices Archive Batches System)
// قاعدة الأمان المالي: تغيير حالة وربط بالدفعة فقط - حظر الحذف الفعلي نهائياً
// --------------------------------------------------------------------------

function formatArchiveDateTime(isoString) {
  const d = isoString ? new Date(isoString) : new Date();
  const valid = !Number.isNaN(d.getTime()) ? d : new Date();
  const yyyy = valid.getFullYear();
  const mm = String(valid.getMonth() + 1).padStart(2, '0');
  const dd = String(valid.getDate()).padStart(2, '0');
  const hours24 = valid.getHours();
  const mins = String(valid.getMinutes()).padStart(2, '0');
  const period = hours24 >= 12 ? 'م' : 'ص';
  const hours12 = hours24 % 12 || 12;
  return {
    dateIso: `${yyyy}-${mm}-${dd}`,
    dateFormatted: `${yyyy}/${mm}/${dd}`,
    timeFormatted: `${hours12}:${mins} ${period}`,
  };
}

function normalizePosCashSaleRecord(s, customerMap = {}) {
  const paymentMethod = s.paymentMethod || 'cash';
  const treasuryId = normalizeTreasuryId(s.treasuryId || (paymentMethod === 'partial' ? 'cash' : paymentMethod));
  const fullTotal =
    Number(s.invoiceTotal) > 0
      ? Number(s.invoiceTotal)
      : (Number(s.paidAmount) || Number(s.totalAmount) || 0) + (Number(s.shekekAmount) || 0);
  const paidAmount = paymentMethod === 'partial' ? (Number(s.paidAmount) || Number(s.totalAmount) || 0) : fullTotal;
  const shekekAmount = paymentMethod === 'partial' ? Math.max(0, fullTotal - paidAmount) : 0;
  const custName =
    (s.customerName || '').trim() ||
    (s.customerId && customerMap[Number(s.customerId)]) ||
    'عميل نقدي';

  return {
    store: 'cashSales',
    id: Number(s.id),
    uid: `cashSales:${s.id}`,
    invoiceNumber: (s.invoiceNumber || `SLS-${s.id}`).trim(),
    customerId: s.customerId ? Number(s.customerId) : null,
    customerName: custName,
    warehouseId: s.warehouseId ? Number(s.warehouseId) : null,
    warehouseName: (s.warehouseName || '').trim(),
    date: s.date || (s.createdAt ? s.createdAt.split('T')[0] : ''),
    createdAt: s.createdAt || '',
    paymentMethod,
    treasuryId,
    invoiceTotal: fullTotal,
    paidAmount,
    shekekAmount,
    items: Array.isArray(s.items) ? s.items : [],
    notes: (s.notes || '').trim(),
    shekekProductId: s.shekekProductId ? Number(s.shekekProductId) : null,
    isArchived: Boolean(s.isArchived),
    archiveBatchId: s.archiveBatchId ? Number(s.archiveBatchId) : null,
    archivedAt: s.archivedAt || null,
    archiveOrder: Number(s.archiveOrder) || 0,
  };
}

function normalizePosShekekRecord(p, customerMap = {}) {
  const fullTotal = Number(p.price) || 0;
  const custName =
    (p.customerName || '').trim() ||
    customerMap[Number(p.customerId)] ||
    `عميل #${p.customerId}`;
  const items =
    Array.isArray(p.items) && p.items.length > 0
      ? p.items
      : [
          {
            inventoryId: p.inventoryId || null,
            name: (p.name || 'أصناف شكك').trim(),
            qty: Number(p.qty) || 1,
            unitPrice: Number(p.unitPrice) || fullTotal,
          },
        ];

  return {
    store: 'products',
    id: Number(p.id),
    uid: `products:${p.id}`,
    invoiceNumber: (p.invoiceNumber || `SHK-${p.id}`).trim(),
    customerId: p.customerId ? Number(p.customerId) : null,
    customerName: custName,
    warehouseId: p.warehouseId ? Number(p.warehouseId) : null,
    warehouseName: (p.warehouseName || '').trim(),
    date: p.date || (p.createdAt ? p.createdAt.split('T')[0] : ''),
    createdAt: p.createdAt || '',
    paymentMethod: 'shekek',
    treasuryId: null,
    invoiceTotal: fullTotal,
    paidAmount: 0,
    shekekAmount: fullTotal,
    items,
    notes: (p.notes || '').trim(),
    shekekProductId: null,
    isArchived: Boolean(p.isArchived),
    archiveBatchId: p.archiveBatchId ? Number(p.archiveBatchId) : null,
    archivedAt: p.archivedAt || null,
    archiveOrder: Number(p.archiveOrder) || 0,
  };
}

function sortPosInvoicesNewestFirst(list) {
  return list.sort((a, b) => {
    const dCmp = String(b.date || '').localeCompare(String(a.date || ''));
    if (dCmp !== 0) return dCmp;
    const cCmp = String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    if (cCmp !== 0) return cCmp;
    return (Number(b.id) || 0) - (Number(a.id) || 0);
  });
}

async function getActivePosInvoices() {
  const [cashSales, products, customers] = await Promise.all([
    getAllFromStore('cashSales'),
    getAllFromStore('products'),
    getAllFromStore('customers'),
  ]);

  const customerMap = {};
  for (const c of customers) customerMap[Number(c.id)] = c.name;

  const linkedPartialProdIds = new Set(
    cashSales.map((s) => Number(s.shekekProductId)).filter(Boolean)
  );

  const activeInvoices = [];

  for (const s of cashSales) {
    if (s.isArchived) continue;
    activeInvoices.push(normalizePosCashSaleRecord(s, customerMap));
  }

  for (const p of products) {
    if (p.isArchived) continue;
    if ((Number(p.price) || 0) <= 0 || p.type === 'payment') continue;
    if (linkedPartialProdIds.has(Number(p.id))) continue;
    const isPosShekek = Boolean(p.posInvoice) || String(p.invoiceNumber || '').startsWith('SHK-');
    if (!isPosShekek) continue;
    activeInvoices.push(normalizePosShekekRecord(p, customerMap));
  }

  return sortPosInvoicesNewestFirst(activeInvoices);
}

async function getPosInvoiceRecord(storeName, id) {
  const targetStore = storeName === 'products' ? 'products' : 'cashSales';
  const [rec, customers] = await Promise.all([
    getByIdFromStore(targetStore, Number(id)),
    getAllFromStore('customers'),
  ]);
  if (!rec) return null;
  const customerMap = {};
  for (const c of customers) customerMap[Number(c.id)] = c.name;
  return targetStore === 'products'
    ? normalizePosShekekRecord(rec, customerMap)
    : normalizePosCashSaleRecord(rec, customerMap);
}

const ARCHIVE_CATEGORY_META = {
  sales: {
    id: 'sales',
    label: 'فواتير المبيعات (كاش وشكك)',
    shortLabel: 'فواتير المبيعات',
    icon: '🛒',
    managerOnly: false,
    unitLabel: 'فاتورة',
  },
  suppliers: {
    id: 'suppliers',
    label: 'فواتير ومعاملات الموردين',
    shortLabel: 'فواتير الموردين',
    icon: '📦',
    managerOnly: true,
    unitLabel: 'معاملة',
  },
  customers: {
    id: 'customers',
    label: 'سجلات وحسابات العملاء',
    shortLabel: 'سجلات العملاء',
    icon: '👥',
    managerOnly: false,
    unitLabel: 'حركة',
  },
  treasuries: {
    id: 'treasuries',
    label: 'حركات الخزائن والمحافظ',
    shortLabel: 'حركات الخزائن',
    icon: '🏦',
    managerOnly: true,
    unitLabel: 'حركة',
  },
  financials: {
    id: 'financials',
    label: 'المصروفات والإيرادات',
    shortLabel: 'المصروفات والإيرادات',
    icon: '💸',
    managerOnly: true,
    unitLabel: 'قيد',
  },
  transfers: {
    id: 'transfers',
    label: 'تحويلات البضاعة بين المخازن',
    shortLabel: 'تحويلات المخازن',
    icon: '🔄',
    managerOnly: true,
    unitLabel: 'تحويل',
  },
};

function getArchiveCategoryMeta(category) {
  return ARCHIVE_CATEGORY_META[category] || ARCHIVE_CATEGORY_META.sales;
}

/**
 * ترحيل جميع الفواتير الحالية في شاشة البيع إلى دفعة أرشفة جديدة (Status Change Only - لا حذف نهائياً)
 */
async function archiveCurrentInvoicesBatch() {
  const db = await openDatabase();
  const hasBatchesStore = db.objectStoreNames.contains('archiveBatches');
  if (!hasBatchesStore) {
    throw new Error('مخزن الأرشيف غير مهيأ بعد، يرجى إعادة تحميل الصفحة');
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(['archiveBatches', 'cashSales', 'products', 'customers'], 'readwrite');
    const batchStore = tx.objectStore('archiveBatches');
    const saleStore = tx.objectStore('cashSales');
    const prodStore = tx.objectStore('products');
    const custStore = tx.objectStore('customers');

    let batches = [];
    let cashSales = [];
    let products = [];
    let customers = [];
    let pending = 4;
    let createdBatch = null;
    let errorDuringTx = null;

    const onOneDone = () => {
      pending -= 1;
      if (pending !== 0) return;

      const customerMap = {};
      for (const c of customers) customerMap[Number(c.id)] = c.name;

      const linkedPartialProdIds = new Set(
        cashSales.map((s) => Number(s.shekekProductId)).filter(Boolean)
      );

      const rawCashActive = [];
      const rawShekekActive = [];

      for (const s of cashSales) {
        if (!s.isArchived) {
          rawCashActive.push({
            norm: normalizePosCashSaleRecord(s, customerMap),
            raw: s,
          });
        }
      }

      for (const p of products) {
        if (p.isArchived) continue;
        if ((Number(p.price) || 0) <= 0 || p.type === 'payment') continue;
        if (linkedPartialProdIds.has(Number(p.id))) continue;
        const isPosShekek = Boolean(p.posInvoice) || String(p.invoiceNumber || '').startsWith('SHK-');
        if (!isPosShekek) continue;
        rawShekekActive.push({
          norm: normalizePosShekekRecord(p, customerMap),
          raw: p,
        });
      }

      const combined = [...rawCashActive, ...rawShekekActive].sort((a, b) => {
        const dCmp = String(b.norm.date || '').localeCompare(String(a.norm.date || ''));
        if (dCmp !== 0) return dCmp;
        const cCmp = String(b.norm.createdAt || '').localeCompare(String(a.norm.createdAt || ''));
        if (cCmp !== 0) return cCmp;
        return (Number(b.norm.id) || 0) - (Number(a.norm.id) || 0);
      });

      if (combined.length === 0) {
        errorDuringTx = new Error('لا توجد فواتير حالية في الشاشة لترحيلها إلى الأرشيف');
        try { tx.abort(); } catch {}
        return;
      }

      const maxBatchNum = batches.reduce((max, b) => Math.max(max, Number(b.batchNumber) || 0), 0);
      const batchNumber = maxBatchNum + 1;
      const archivedAt = new Date().toISOString();
      const dt = formatArchiveDateTime(archivedAt);

      let totalAmount = 0;
      let cashTotal = 0;
      let vodafoneTotal = 0;
      let instapayTotal = 0;
      let shekekTotal = 0;
      let partialTotal = 0;
      let cashCount = 0;
      let vodafoneCount = 0;
      let instapayCount = 0;
      let shekekCount = 0;
      let partialCount = 0;

      const invoiceRefs = combined.map((entry, idx) => {
        const inv = entry.norm;
        const amt = Number(inv.invoiceTotal) || 0;
        totalAmount += amt;

        if (inv.paymentMethod === 'vodafone_cash') {
          vodafoneTotal += amt;
          vodafoneCount += 1;
        } else if (inv.paymentMethod === 'instapay') {
          instapayTotal += amt;
          instapayCount += 1;
        } else if (inv.paymentMethod === 'shekek') {
          shekekTotal += amt;
          shekekCount += 1;
        } else if (inv.paymentMethod === 'partial') {
          partialTotal += amt;
          partialCount += 1;
        } else {
          cashTotal += amt;
          cashCount += 1;
        }

        return {
          store: inv.store,
          id: Number(inv.id),
          invoiceNumber: inv.invoiceNumber,
          order: idx + 1,
        };
      });

      const batchRecord = {
        batchNumber,
        category: 'sales',
        categoryLabel: ARCHIVE_CATEGORY_META.sales.label,
        scopeContext: null,
        label: `دفعة أرشفة #${batchNumber} (فواتير المبيعات) - بتاريخ ${dt.dateFormatted} - الساعة ${dt.timeFormatted}`,
        date: dt.dateIso,
        dateFormatted: dt.dateFormatted,
        timeFormatted: dt.timeFormatted,
        archivedAt,
        recordsCount: combined.length,
        invoicesCount: combined.length,
        totalAmount,
        cashTotal,
        vodafoneTotal,
        instapayTotal,
        shekekTotal,
        partialTotal,
        cashCount,
        vodafoneCount,
        instapayCount,
        shekekCount,
        partialCount,
        invoiceRefs,
        refs: invoiceRefs,
      };

      const addBatchReq = batchStore.add(batchRecord);
      addBatchReq.onsuccess = () => {
        const batchId = addBatchReq.result;
        createdBatch = { id: batchId, ...batchRecord };

        // تغيير الحالة فقط (Soft Archive) وربطها برقم الدفعة — يمنع الحذف نهائياً
        combined.forEach((entry, idx) => {
          const order = idx + 1;
          const updatedRec = {
            ...entry.raw,
            isArchived: true,
            archiveBatchId: batchId,
            archivedAt,
            archiveOrder: order,
          };

          if (entry.norm.store === 'cashSales') {
            saleStore.put(updatedRec);
            if (entry.raw.shekekProductId) {
              const linkedReq = prodStore.get(Number(entry.raw.shekekProductId));
              linkedReq.onsuccess = () => {
                if (linkedReq.result) {
                  prodStore.put({
                    ...linkedReq.result,
                    isArchived: true,
                    archiveBatchId: batchId,
                    archivedAt,
                    archiveOrder: order,
                  });
                }
              };
            }
          } else {
            prodStore.put(updatedRec);
          }
        });
      };
    };

    const r1 = batchStore.getAll();
    r1.onsuccess = () => { batches = r1.result || []; onOneDone(); };
    const r2 = saleStore.getAll();
    r2.onsuccess = () => { cashSales = r2.result || []; onOneDone(); };
    const r3 = prodStore.getAll();
    r3.onsuccess = () => { products = r3.result || []; onOneDone(); };
    const r4 = custStore.getAll();
    r4.onsuccess = () => { customers = r4.result || []; onOneDone(); };

    tx.oncomplete = () => resolve(createdBatch);
    tx.onabort = () => reject(errorDuringTx || new Error('تم إلغاء عملية الأرشفة'));
    tx.onerror = (e) => reject(errorDuringTx || e.target.error);
  });
}

/**
 * أرشفة سجل فواتير ومعاملات الموردين (إما السجل العام أو لمورد محدد)
 * قاعدة الأمان المالي: تغيير حالة فقط بدون حذف أو تأثير على أرصدة الموردين أو الخزائن
 */
async function archiveSuppliersBatch(supplierId = null) {
  const db = await openDatabase();
  if (!db.objectStoreNames.contains('archiveBatches')) {
    throw new Error('مخزن الأرشيف غير مهيأ بعد، يرجى إعادة تحميل الصفحة');
  }
  const sIdNum = supplierId ? Number(supplierId) : null;

  return new Promise((resolve, reject) => {
    const tx = db.transaction(['archiveBatches', 'purchases', 'suppliers'], 'readwrite');
    const batchStore = tx.objectStore('archiveBatches');
    const purStore = tx.objectStore('purchases');
    const supStore = tx.objectStore('suppliers');

    let batches = [];
    let purchases = [];
    let suppliers = [];
    let pending = 3;
    let createdBatch = null;
    let errorDuringTx = null;

    const onOneDone = () => {
      pending -= 1;
      if (pending !== 0) return;

      const supMap = {};
      for (const s of suppliers) supMap[Number(s.id)] = s.name;

      const target = purchases
        .filter((p) => {
          if (p.isArchived) return false;
          if (sIdNum && Number(p.supplierId) !== sIdNum) return false;
          return true;
        })
        .sort((a, b) => String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || '')));

      if (target.length === 0) {
        errorDuringTx = new Error('لا توجد فواتير أو معاملات موردين حالية لترحيلها إلى الأرشيف');
        try { tx.abort(); } catch {}
        return;
      }

      const maxBatchNum = batches.reduce((max, b) => Math.max(max, Number(b.batchNumber) || 0), 0);
      const batchNumber = maxBatchNum + 1;
      const archivedAt = new Date().toISOString();
      const dt = formatArchiveDateTime(archivedAt);

      let totalAmount = 0;
      let invoiceCount = 0;
      let invoiceTotal = 0;
      let invoicePaidTotal = 0;
      let saleToSupplierCount = 0;
      let saleToSupplierTotal = 0;
      let paymentCount = 0;
      let paymentTotal = 0;

      const refs = target.map((r, idx) => {
        const type = r.type || 'invoice';
        if (type === 'payment') {
          const paid = Number(r.paidAmount) || 0;
          paymentCount += 1;
          paymentTotal += paid;
          totalAmount += paid;
        } else if (type === 'sale_to_supplier') {
          const tot = Number(r.totalAmount) || 0;
          saleToSupplierCount += 1;
          saleToSupplierTotal += tot;
          totalAmount += tot;
        } else {
          const tot = Number(r.totalAmount) || 0;
          invoiceCount += 1;
          invoiceTotal += tot;
          invoicePaidTotal += Number(r.paidAmount) || 0;
          totalAmount += tot;
        }
        return {
          store: 'purchases',
          id: Number(r.id),
          invoiceNumber: r.invoiceNumber || `PUR-${r.id}`,
          order: idx + 1,
        };
      });

      const scopedSupName = sIdNum ? (supMap[sIdNum] || target[0].supplierName || `مورد #${sIdNum}`) : null;
      const scopeContext = sIdNum ? { partyId: sIdNum, partyName: scopedSupName } : null;
      const scopeTitle = scopedSupName ? `مورد: ${scopedSupName}` : 'فواتير الموردين';

      const batchRecord = {
        batchNumber,
        category: 'suppliers',
        categoryLabel: ARCHIVE_CATEGORY_META.suppliers.label,
        scopeContext,
        label: `دفعة أرشفة #${batchNumber} (${scopeTitle}) - بتاريخ ${dt.dateFormatted} - الساعة ${dt.timeFormatted}`,
        date: dt.dateIso,
        dateFormatted: dt.dateFormatted,
        timeFormatted: dt.timeFormatted,
        archivedAt,
        recordsCount: target.length,
        invoicesCount: target.length,
        totalAmount,
        summaryMetrics: {
          invoiceCount,
          invoiceTotal,
          invoicePaidTotal,
          saleToSupplierCount,
          saleToSupplierTotal,
          paymentCount,
          paymentTotal,
        },
        refs,
        invoiceRefs: refs,
      };

      const addReq = batchStore.add(batchRecord);
      addReq.onsuccess = () => {
        const batchId = addReq.result;
        createdBatch = { id: batchId, ...batchRecord };
        target.forEach((raw, idx) => {
          purStore.put({
            ...raw,
            isArchived: true,
            archiveBatchId: batchId,
            archivedAt,
            archiveOrder: idx + 1,
          });
        });
      };
    };

    batchStore.getAll().onsuccess = (e) => { batches = e.target.result || []; onOneDone(); };
    purStore.getAll().onsuccess = (e) => { purchases = e.target.result || []; onOneDone(); };
    supStore.getAll().onsuccess = (e) => { suppliers = e.target.result || []; onOneDone(); };

    tx.oncomplete = () => resolve(createdBatch);
    tx.onabort = () => reject(errorDuringTx || new Error('تم إلغاء عملية الأرشفة'));
    tx.onerror = (e) => reject(errorDuringTx || e.target.error);
  });
}

/**
 * أرشفة سجل معاملات عميل واحد (الشكك والمسحوبات والدفعات) بدون أي تأثير على صافي المديونية
 */
async function archiveCustomerLedgerBatch(customerId) {
  const cIdNum = Number(customerId);
  if (!cIdNum) throw new Error('يرجى تحديد العميل أولاً');
  const db = await openDatabase();
  if (!db.objectStoreNames.contains('archiveBatches')) {
    throw new Error('مخزن الأرشيف غير مهيأ بعد، يرجى إعادة تحميل الصفحة');
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(['archiveBatches', 'products', 'customers'], 'readwrite');
    const batchStore = tx.objectStore('archiveBatches');
    const prodStore = tx.objectStore('products');
    const custStore = tx.objectStore('customers');

    let batches = [];
    let products = [];
    let customer = null;
    let pending = 3;
    let createdBatch = null;
    let errorDuringTx = null;

    const onOneDone = () => {
      pending -= 1;
      if (pending !== 0) return;

      const target = products
        .filter((p) => !p.isArchived && Number(p.customerId) === cIdNum)
        .sort((a, b) => String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || '')));

      if (target.length === 0) {
        errorDuringTx = new Error('لا توجد معاملات حالية في سجل هذا العميل لترحيلها إلى الأرشيف');
        try { tx.abort(); } catch {}
        return;
      }

      const maxBatchNum = batches.reduce((max, b) => Math.max(max, Number(b.batchNumber) || 0), 0);
      const batchNumber = maxBatchNum + 1;
      const archivedAt = new Date().toISOString();
      const dt = formatArchiveDateTime(archivedAt);

      let purchasesCount = 0;
      let purchasesTotal = 0;
      let paymentsCount = 0;
      let paymentsTotal = 0;

      const refs = target.map((p, idx) => {
        const price = Number(p.price) || 0;
        if (price < 0 || p.type === 'payment') {
          paymentsCount += 1;
          paymentsTotal += Math.abs(price);
        } else {
          purchasesCount += 1;
          purchasesTotal += price;
        }
        return {
          store: 'products',
          id: Number(p.id),
          invoiceNumber: p.invoiceNumber || `CUST-${p.id}`,
          order: idx + 1,
        };
      });

      const custName = (customer && customer.name) || `عميل #${cIdNum}`;
      const batchRecord = {
        batchNumber,
        category: 'customers',
        categoryLabel: ARCHIVE_CATEGORY_META.customers.label,
        scopeContext: { partyId: cIdNum, partyName: custName },
        label: `دفعة أرشفة #${batchNumber} (عميل: ${custName}) - بتاريخ ${dt.dateFormatted} - الساعة ${dt.timeFormatted}`,
        date: dt.dateIso,
        dateFormatted: dt.dateFormatted,
        timeFormatted: dt.timeFormatted,
        archivedAt,
        recordsCount: target.length,
        invoicesCount: target.length,
        totalAmount: purchasesTotal,
        summaryMetrics: {
          purchasesCount,
          purchasesTotal,
          paymentsCount,
          paymentsTotal,
          netChange: purchasesTotal - paymentsTotal,
        },
        refs,
        invoiceRefs: refs,
      };

      const addReq = batchStore.add(batchRecord);
      addReq.onsuccess = () => {
        const batchId = addReq.result;
        createdBatch = { id: batchId, ...batchRecord };
        target.forEach((raw, idx) => {
          prodStore.put({
            ...raw,
            isArchived: true,
            archiveBatchId: batchId,
            archivedAt,
            archiveOrder: idx + 1,
          });
        });
      };
    };

    batchStore.getAll().onsuccess = (e) => { batches = e.target.result || []; onOneDone(); };
    prodStore.getAll().onsuccess = (e) => { products = e.target.result || []; onOneDone(); };
    custStore.get(cIdNum).onsuccess = (e) => { customer = e.target.result || null; onOneDone(); };

    tx.oncomplete = () => resolve(createdBatch);
    tx.onabort = () => reject(errorDuringTx || new Error('تم إلغاء عملية الأرشفة'));
    tx.onerror = (e) => reject(errorDuringTx || e.target.error);
  });
}

/**
 * أرشفة سجل حركات الخزائن والمحافظ بدون المساس بأرصدة أي خزنة أو محفظة نهائياً
 */
async function archiveTreasuriesBatch(treasuryId = 'all') {
  const db = await openDatabase();
  if (!db.objectStoreNames.contains('archiveBatches')) {
    throw new Error('مخزن الأرشيف غير مهيأ بعد، يرجى إعادة تحميل الصفحة');
  }
  const filterAcc = treasuryId && treasuryId !== 'all' ? normalizeTreasuryId(treasuryId) : 'all';

  return new Promise((resolve, reject) => {
    const tx = db.transaction(['archiveBatches', 'treasuryTransactions'], 'readwrite');
    const batchStore = tx.objectStore('archiveBatches');
    const trStore = tx.objectStore('treasuryTransactions');

    let batches = [];
    let transactions = [];
    let pending = 2;
    let createdBatch = null;
    let errorDuringTx = null;

    const onOneDone = () => {
      pending -= 1;
      if (pending !== 0) return;

      const target = transactions
        .filter((t) => {
          if (t.isArchived) return false;
          if (filterAcc !== 'all' && normalizeTreasuryId(t.treasuryId) !== filterAcc) return false;
          return true;
        })
        .sort((a, b) => String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || '')));

      if (target.length === 0) {
        errorDuringTx = new Error('لا توجد حركات خزائن حالية لترحيلها إلى الأرشيف');
        try { tx.abort(); } catch {}
        return;
      }

      const maxBatchNum = batches.reduce((max, b) => Math.max(max, Number(b.batchNumber) || 0), 0);
      const batchNumber = maxBatchNum + 1;
      const archivedAt = new Date().toISOString();
      const dt = formatArchiveDateTime(archivedAt);

      let inTotal = 0;
      let outTotal = 0;
      let transferIn = 0;
      let transferOut = 0;

      const refs = target.map((t, idx) => {
        const amt = Math.abs(Number(t.amount) || 0);
        if (t.type === 'transfer_in') transferIn += amt;
        else if (t.type === 'transfer_out') transferOut += amt;
        else if (t.direction === 'out') outTotal += amt;
        else inTotal += amt;

        return {
          store: 'treasuryTransactions',
          id: Number(t.id),
          invoiceNumber: `TR-${t.id}`,
          order: idx + 1,
        };
      });

      const scopeContext = filterAcc !== 'all'
        ? { treasuryId: filterAcc, partyName: getTreasuryAccountMeta(filterAcc).shortName }
        : null;
      const scopeTitle = scopeContext ? scopeContext.partyName : 'حركات الخزائن والمحافظ';

      const batchRecord = {
        batchNumber,
        category: 'treasuries',
        categoryLabel: ARCHIVE_CATEGORY_META.treasuries.label,
        scopeContext,
        label: `دفعة أرشفة #${batchNumber} (${scopeTitle}) - بتاريخ ${dt.dateFormatted} - الساعة ${dt.timeFormatted}`,
        date: dt.dateIso,
        dateFormatted: dt.dateFormatted,
        timeFormatted: dt.timeFormatted,
        archivedAt,
        recordsCount: target.length,
        invoicesCount: target.length,
        totalAmount: inTotal + outTotal + transferIn,
        summaryMetrics: { inTotal, outTotal, transferIn, transferOut },
        refs,
        invoiceRefs: refs,
      };

      const addReq = batchStore.add(batchRecord);
      addReq.onsuccess = () => {
        const batchId = addReq.result;
        createdBatch = { id: batchId, ...batchRecord };
        target.forEach((raw, idx) => {
          trStore.put({
            ...raw,
            isArchived: true,
            archiveBatchId: batchId,
            archivedAt,
            archiveOrder: idx + 1,
          });
        });
      };
    };

    batchStore.getAll().onsuccess = (e) => { batches = e.target.result || []; onOneDone(); };
    trStore.getAll().onsuccess = (e) => { transactions = e.target.result || []; onOneDone(); };

    tx.oncomplete = () => resolve(createdBatch);
    tx.onabort = () => reject(errorDuringTx || new Error('تم إلغاء عملية الأرشفة'));
    tx.onerror = (e) => reject(errorDuringTx || e.target.error);
  });
}

/**
 * أرشفة سجل المصروفات اليومية والإيرادات الأخرى بدون التأثير على الأرباح أو الميزانية
 */
async function archiveFinancialEntriesBatch(entryType = 'all') {
  const db = await openDatabase();
  if (!db.objectStoreNames.contains('archiveBatches')) {
    throw new Error('مخزن الأرشيف غير مهيأ بعد، يرجى إعادة تحميل الصفحة');
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(['archiveBatches', 'financialEntries'], 'readwrite');
    const batchStore = tx.objectStore('archiveBatches');
    const finStore = tx.objectStore('financialEntries');

    let batches = [];
    let entries = [];
    let pending = 2;
    let createdBatch = null;
    let errorDuringTx = null;

    const onOneDone = () => {
      pending -= 1;
      if (pending !== 0) return;

      const target = entries
        .filter((f) => {
          if (f.isArchived) return false;
          if (entryType === 'expense') return f.entryType !== 'revenue';
          if (entryType === 'revenue') return f.entryType === 'revenue';
          return true;
        })
        .sort((a, b) => String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || '')));

      if (target.length === 0) {
        errorDuringTx = new Error('لا توجد مصروفات أو إيرادات حالية لترحيلها إلى الأرشيف');
        try { tx.abort(); } catch {}
        return;
      }

      const maxBatchNum = batches.reduce((max, b) => Math.max(max, Number(b.batchNumber) || 0), 0);
      const batchNumber = maxBatchNum + 1;
      const archivedAt = new Date().toISOString();
      const dt = formatArchiveDateTime(archivedAt);

      let expenseCount = 0;
      let expenseTotal = 0;
      let revenueCount = 0;
      let revenueTotal = 0;

      const refs = target.map((f, idx) => {
        const amt = Number(f.amount) || 0;
        if (f.entryType === 'revenue') {
          revenueCount += 1;
          revenueTotal += amt;
        } else {
          expenseCount += 1;
          expenseTotal += amt;
        }
        return {
          store: 'financialEntries',
          id: Number(f.id),
          invoiceNumber: `FIN-${f.id}`,
          order: idx + 1,
        };
      });

      const scopeTitle = entryType === 'expense' ? 'المصروفات اليومية' : 'المصروفات والإيرادات';

      const batchRecord = {
        batchNumber,
        category: 'financials',
        categoryLabel: ARCHIVE_CATEGORY_META.financials.label,
        scopeContext: entryType !== 'all' ? { entryType, partyName: scopeTitle } : null,
        label: `دفعة أرشفة #${batchNumber} (${scopeTitle}) - بتاريخ ${dt.dateFormatted} - الساعة ${dt.timeFormatted}`,
        date: dt.dateIso,
        dateFormatted: dt.dateFormatted,
        timeFormatted: dt.timeFormatted,
        archivedAt,
        recordsCount: target.length,
        invoicesCount: target.length,
        totalAmount: expenseTotal + revenueTotal,
        summaryMetrics: { expenseCount, expenseTotal, revenueCount, revenueTotal },
        refs,
        invoiceRefs: refs,
      };

      const addReq = batchStore.add(batchRecord);
      addReq.onsuccess = () => {
        const batchId = addReq.result;
        createdBatch = { id: batchId, ...batchRecord };
        target.forEach((raw, idx) => {
          finStore.put({
            ...raw,
            isArchived: true,
            archiveBatchId: batchId,
            archivedAt,
            archiveOrder: idx + 1,
          });
        });
      };
    };

    batchStore.getAll().onsuccess = (e) => { batches = e.target.result || []; onOneDone(); };
    finStore.getAll().onsuccess = (e) => { entries = e.target.result || []; onOneDone(); };

    tx.oncomplete = () => resolve(createdBatch);
    tx.onabort = () => reject(errorDuringTx || new Error('تم إلغاء عملية الأرشفة'));
    tx.onerror = (e) => reject(errorDuringTx || e.target.error);
  });
}

/**
 * أرشفة سجل تحويلات البضاعة بين المخازن بدون أي تأثير على أرصدة المخزون
 */
async function archiveTransfersBatch() {
  const db = await openDatabase();
  if (!db.objectStoreNames.contains('archiveBatches')) {
    throw new Error('مخزن الأرشيف غير مهيأ بعد، يرجى إعادة تحميل الصفحة');
  }

  return new Promise((resolve, reject) => {
    const tx = db.transaction(['archiveBatches', 'transfers'], 'readwrite');
    const batchStore = tx.objectStore('archiveBatches');
    const trStore = tx.objectStore('transfers');

    let batches = [];
    let transfers = [];
    let pending = 2;
    let createdBatch = null;
    let errorDuringTx = null;

    const onOneDone = () => {
      pending -= 1;
      if (pending !== 0) return;

      const target = transfers
        .filter((t) => !t.isArchived)
        .sort((a, b) => String(b.date || b.createdAt || '').localeCompare(String(a.date || a.createdAt || '')));

      if (target.length === 0) {
        errorDuringTx = new Error('لا توجد تحويلات مخازن حالية لترحيلها إلى الأرشيف');
        try { tx.abort(); } catch {}
        return;
      }

      const maxBatchNum = batches.reduce((max, b) => Math.max(max, Number(b.batchNumber) || 0), 0);
      const batchNumber = maxBatchNum + 1;
      const archivedAt = new Date().toISOString();
      const dt = formatArchiveDateTime(archivedAt);

      let totalQty = 0;
      const refs = target.map((t, idx) => {
        totalQty += Number(t.qty) || 0;
        return {
          store: 'transfers',
          id: Number(t.id),
          invoiceNumber: `TRF-${t.id}`,
          order: idx + 1,
        };
      });

      const batchRecord = {
        batchNumber,
        category: 'transfers',
        categoryLabel: ARCHIVE_CATEGORY_META.transfers.label,
        scopeContext: null,
        label: `دفعة أرشفة #${batchNumber} (تحويلات المخازن) - بتاريخ ${dt.dateFormatted} - الساعة ${dt.timeFormatted}`,
        date: dt.dateIso,
        dateFormatted: dt.dateFormatted,
        timeFormatted: dt.timeFormatted,
        archivedAt,
        recordsCount: target.length,
        invoicesCount: target.length,
        totalAmount: 0,
        summaryMetrics: { totalQty },
        refs,
        invoiceRefs: refs,
      };

      const addReq = batchStore.add(batchRecord);
      addReq.onsuccess = () => {
        const batchId = addReq.result;
        createdBatch = { id: batchId, ...batchRecord };
        target.forEach((raw, idx) => {
          trStore.put({
            ...raw,
            isArchived: true,
            archiveBatchId: batchId,
            archivedAt,
            archiveOrder: idx + 1,
          });
        });
      };
    };

    batchStore.getAll().onsuccess = (e) => { batches = e.target.result || []; onOneDone(); };
    trStore.getAll().onsuccess = (e) => { transfers = e.target.result || []; onOneDone(); };

    tx.oncomplete = () => resolve(createdBatch);
    tx.onabort = () => reject(errorDuringTx || new Error('تم إلغاء عملية الأرشفة'));
    tx.onerror = (e) => reject(errorDuringTx || e.target.error);
  });
}

async function getAllArchiveBatches(allowedCategories = null) {
  const db = await openDatabase();
  const hasBatches = db.objectStoreNames.contains('archiveBatches');
  const [batches, cashSales, products, customers] = await Promise.all([
    hasBatches ? getAllFromStore('archiveBatches') : Promise.resolve([]),
    getAllFromStore('cashSales'),
    getAllFromStore('products'),
    getAllFromStore('customers'),
  ]);

  const normalizedBatches = batches.map((b) => {
    const cat = b.category && ARCHIVE_CATEGORY_META[b.category] ? b.category : 'sales';
    const meta = getArchiveCategoryMeta(cat);
    const refs = Array.isArray(b.refs) ? b.refs : (Array.isArray(b.invoiceRefs) ? b.invoiceRefs : []);
    const count = Number(b.recordsCount || b.invoicesCount || refs.length || 0);
    return {
      ...b,
      category: cat,
      categoryLabel: b.categoryLabel || meta.label,
      categoryMeta: meta,
      recordsCount: count,
      invoicesCount: count,
      refs,
      invoiceRefs: refs,
    };
  });

  // دعم عرض أي فواتير مبيعات مؤرشفة قديمة بدون رقم دفعة
  const customerMap = {};
  for (const c of customers) customerMap[Number(c.id)] = c.name;
  const linkedPartialProdIds = new Set(cashSales.map((s) => Number(s.shekekProductId)).filter(Boolean));
  const legacyArchived = [];
  for (const s of cashSales) {
    if (s.isArchived && !s.archiveBatchId) {
      legacyArchived.push(normalizePosCashSaleRecord(s, customerMap));
    }
  }
  for (const p of products) {
    if (p.isArchived && !p.archiveBatchId && !linkedPartialProdIds.has(Number(p.id))) {
      if ((Number(p.price) || 0) > 0 && p.type !== 'payment') {
        legacyArchived.push(normalizePosShekekRecord(p, customerMap));
      }
    }
  }

  if (legacyArchived.length > 0) {
    let legacyTotal = 0;
    let cashTotal = 0;
    let vodafoneTotal = 0;
    let instapayTotal = 0;
    let shekekTotal = 0;
    let partialTotal = 0;
    for (const inv of legacyArchived) {
      legacyTotal += inv.invoiceTotal;
      if (inv.paymentMethod === 'vodafone_cash') vodafoneTotal += inv.invoiceTotal;
      else if (inv.paymentMethod === 'instapay') instapayTotal += inv.invoiceTotal;
      else if (inv.paymentMethod === 'shekek') shekekTotal += inv.invoiceTotal;
      else if (inv.paymentMethod === 'partial') partialTotal += inv.invoiceTotal;
      else cashTotal += inv.invoiceTotal;
    }
    const lastIso = legacyArchived[0].archivedAt || new Date().toISOString();
    const dt = formatArchiveDateTime(lastIso);
    normalizedBatches.push({
      id: 'legacy',
      batchNumber: 0,
      category: 'sales',
      categoryLabel: ARCHIVE_CATEGORY_META.sales.label,
      categoryMeta: ARCHIVE_CATEGORY_META.sales,
      scopeContext: null,
      label: `فواتير مؤرشفة سابقة - بتاريخ ${dt.dateFormatted}`,
      date: dt.dateIso,
      dateFormatted: dt.dateFormatted,
      timeFormatted: dt.timeFormatted,
      archivedAt: lastIso,
      recordsCount: legacyArchived.length,
      invoicesCount: legacyArchived.length,
      totalAmount: legacyTotal,
      cashTotal,
      vodafoneTotal,
      instapayTotal,
      shekekTotal,
      partialTotal,
      isLegacyFallback: true,
      refs: [],
      invoiceRefs: [],
    });
  }

  const allowedSet = Array.isArray(allowedCategories) ? new Set(allowedCategories) : null;
  return normalizedBatches
    .filter((b) => !allowedSet || allowedSet.has(b.category))
    .sort((a, b) => {
      const nCmp = (Number(b.batchNumber) || 0) - (Number(a.batchNumber) || 0);
      if (nCmp !== 0) return nCmp;
      return String(b.archivedAt || '').localeCompare(String(a.archivedAt || ''));
    });
}

async function getArchiveBatchDetails(batchId) {
  const db = await openDatabase();
  const hasBatches = db.objectStoreNames.contains('archiveBatches');

  if (batchId === 'legacy') {
    const [cashSales, products, customers] = await Promise.all([
      getAllFromStore('cashSales'),
      getAllFromStore('products'),
      getAllFromStore('customers'),
    ]);
    const customerMap = {};
    for (const c of customers) customerMap[Number(c.id)] = c.name;
    const linkedPartialProdIds = new Set(cashSales.map((s) => Number(s.shekekProductId)).filter(Boolean));
    const allLegacy = [];
    for (const s of cashSales) {
      if (s.isArchived && !s.archiveBatchId) allLegacy.push(normalizePosCashSaleRecord(s, customerMap));
    }
    for (const p of products) {
      if (p.isArchived && !p.archiveBatchId && !linkedPartialProdIds.has(Number(p.id)) && (Number(p.price) || 0) > 0 && p.type !== 'payment') {
        allLegacy.push(normalizePosShekekRecord(p, customerMap));
      }
    }
    sortPosInvoicesNewestFirst(allLegacy);
    const allBatches = await getAllArchiveBatches();
    const batch = allBatches.find((b) => b.id === 'legacy') || {
      id: 'legacy',
      batchNumber: 0,
      category: 'sales',
      categoryMeta: ARCHIVE_CATEGORY_META.sales,
      label: 'فواتير مؤرشفة سابقة',
      recordsCount: allLegacy.length,
      invoicesCount: allLegacy.length,
      totalAmount: allLegacy.reduce((sum, i) => sum + i.invoiceTotal, 0),
    };
    return { batch, category: 'sales', records: allLegacy, invoices: allLegacy };
  }

  const batches = hasBatches ? await getAllFromStore('archiveBatches') : [];
  const numBatchId = Number(batchId);
  const rawBatch = batches.find((b) => Number(b.id) === numBatchId);
  if (!rawBatch) return null;

  const category = rawBatch.category && ARCHIVE_CATEGORY_META[rawBatch.category] ? rawBatch.category : 'sales';
  const batch = {
    ...rawBatch,
    category,
    categoryMeta: getArchiveCategoryMeta(category),
    recordsCount: Number(rawBatch.recordsCount || rawBatch.invoicesCount || 0),
    invoicesCount: Number(rawBatch.recordsCount || rawBatch.invoicesCount || 0),
  };

  if (category === 'sales') {
    const [cashSales, products, customers] = await Promise.all([
      getAllFromStore('cashSales'),
      getAllFromStore('products'),
      getAllFromStore('customers'),
    ]);
    const customerMap = {};
    for (const c of customers) customerMap[Number(c.id)] = c.name;
    const linkedPartialProdIds = new Set(cashSales.map((s) => Number(s.shekekProductId)).filter(Boolean));
    const cashById = new Map(cashSales.map((s) => [Number(s.id), s]));
    const prodById = new Map(products.map((p) => [Number(p.id), p]));
    const seenUids = new Set();
    const invoices = [];
    const refs = Array.isArray(rawBatch.refs) ? rawBatch.refs : (rawBatch.invoiceRefs || []);

    refs.slice().sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)).forEach((ref) => {
      if (ref.store === 'cashSales') {
        const s = cashById.get(Number(ref.id));
        if (s) {
          const norm = normalizePosCashSaleRecord(s, customerMap);
          seenUids.add(norm.uid);
          invoices.push(norm);
        }
      } else if (ref.store === 'products') {
        const p = prodById.get(Number(ref.id));
        if (p) {
          const norm = normalizePosShekekRecord(p, customerMap);
          seenUids.add(norm.uid);
          invoices.push(norm);
        }
      }
    });

    for (const s of cashSales) {
      if (Number(s.archiveBatchId) === numBatchId && !seenUids.has(`cashSales:${s.id}`)) {
        invoices.push(normalizePosCashSaleRecord(s, customerMap));
      }
    }
    for (const p of products) {
      if (
        Number(p.archiveBatchId) === numBatchId &&
        !linkedPartialProdIds.has(Number(p.id)) &&
        (Number(p.price) || 0) > 0 &&
        p.type !== 'payment' &&
        !seenUids.has(`products:${p.id}`)
      ) {
        invoices.push(normalizePosShekekRecord(p, customerMap));
      }
    }
    return { batch, category: 'sales', records: invoices, invoices };
  }

  if (category === 'suppliers') {
    const [purchases, suppliers] = await Promise.all([
      getAllFromStore('purchases'),
      getAllFromStore('suppliers'),
    ]);
    const supMap = {};
    for (const s of suppliers) supMap[Number(s.id)] = s.name;
    const byId = new Map(purchases.map((p) => [Number(p.id), p]));
    const seen = new Set();
    const records = [];
    const refs = Array.isArray(rawBatch.refs) ? rawBatch.refs : (rawBatch.invoiceRefs || []);

    refs.slice().sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)).forEach((ref) => {
      const p = byId.get(Number(ref.id));
      if (p) {
        seen.add(Number(p.id));
        records.push({
          ...p,
          supplierName: (p.supplierName || supMap[Number(p.supplierId)] || `مورد #${p.supplierId}`).trim(),
        });
      }
    });
    for (const p of purchases) {
      if (Number(p.archiveBatchId) === numBatchId && !seen.has(Number(p.id))) {
        records.push({
          ...p,
          supplierName: (p.supplierName || supMap[Number(p.supplierId)] || `مورد #${p.supplierId}`).trim(),
        });
      }
    }
    return { batch, category: 'suppliers', records, invoices: [] };
  }

  if (category === 'customers') {
    const [products, customers] = await Promise.all([
      getAllFromStore('products'),
      getAllFromStore('customers'),
    ]);
    const custMap = {};
    for (const c of customers) custMap[Number(c.id)] = c.name;
    const byId = new Map(products.map((p) => [Number(p.id), p]));
    const seen = new Set();
    const records = [];
    const refs = Array.isArray(rawBatch.refs) ? rawBatch.refs : (rawBatch.invoiceRefs || []);

    refs.slice().sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)).forEach((ref) => {
      const p = byId.get(Number(ref.id));
      if (p) {
        seen.add(Number(p.id));
        records.push({
          ...p,
          customerName: (p.customerName || custMap[Number(p.customerId)] || `عميل #${p.customerId}`).trim(),
        });
      }
    });
    for (const p of products) {
      if (Number(p.archiveBatchId) === numBatchId && !seen.has(Number(p.id))) {
        records.push({
          ...p,
          customerName: (p.customerName || custMap[Number(p.customerId)] || `عميل #${p.customerId}`).trim(),
        });
      }
    }
    return { batch, category: 'customers', records, invoices: [] };
  }

  if (category === 'treasuries') {
    const txs = await getAllFromStore('treasuryTransactions');
    const byId = new Map(txs.map((t) => [Number(t.id), t]));
    const seen = new Set();
    const records = [];
    const refs = Array.isArray(rawBatch.refs) ? rawBatch.refs : (rawBatch.invoiceRefs || []);
    refs.slice().sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)).forEach((ref) => {
      const t = byId.get(Number(ref.id));
      if (t) {
        seen.add(Number(t.id));
        records.push({ ...t, treasuryId: normalizeTreasuryId(t.treasuryId) });
      }
    });
    for (const t of txs) {
      if (Number(t.archiveBatchId) === numBatchId && !seen.has(Number(t.id))) {
        records.push({ ...t, treasuryId: normalizeTreasuryId(t.treasuryId) });
      }
    }
    return { batch, category: 'treasuries', records, invoices: [] };
  }

  if (category === 'financials') {
    const entries = await getAllFromStore('financialEntries');
    const byId = new Map(entries.map((f) => [Number(f.id), f]));
    const seen = new Set();
    const records = [];
    const refs = Array.isArray(rawBatch.refs) ? rawBatch.refs : (rawBatch.invoiceRefs || []);
    refs.slice().sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)).forEach((ref) => {
      const f = byId.get(Number(ref.id));
      if (f) {
        seen.add(Number(f.id));
        records.push({ ...f, treasuryId: normalizeTreasuryId(f.treasuryId || 'cash') });
      }
    });
    for (const f of entries) {
      if (Number(f.archiveBatchId) === numBatchId && !seen.has(Number(f.id))) {
        records.push({ ...f, treasuryId: normalizeTreasuryId(f.treasuryId || 'cash') });
      }
    }
    return { batch, category: 'financials', records, invoices: [] };
  }

  if (category === 'transfers') {
    const [transfers, warehouses] = await Promise.all([
      getAllFromStore('transfers'),
      getAllFromStore('warehouses'),
    ]);
    const whMap = {};
    for (const w of warehouses) whMap[Number(w.id)] = w.name;
    const byId = new Map(transfers.map((t) => [Number(t.id), t]));
    const seen = new Set();
    const records = [];
    const refs = Array.isArray(rawBatch.refs) ? rawBatch.refs : (rawBatch.invoiceRefs || []);
    refs.slice().sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0)).forEach((ref) => {
      const t = byId.get(Number(ref.id));
      if (t) {
        seen.add(Number(t.id));
        records.push({
          ...t,
          productName: t.productName || t.itemName || 'صنف غير محدد',
          fromWarehouseName: whMap[Number(t.fromWarehouseId)] || `مخزن #${t.fromWarehouseId}`,
          toWarehouseName: whMap[Number(t.toWarehouseId)] || `مخزن #${t.toWarehouseId}`,
        });
      }
    });
    for (const t of transfers) {
      if (Number(t.archiveBatchId) === numBatchId && !seen.has(Number(t.id))) {
        records.push({
          ...t,
          productName: t.productName || t.itemName || 'صنف غير محدد',
          fromWarehouseName: whMap[Number(t.fromWarehouseId)] || `مخزن #${t.fromWarehouseId}`,
          toWarehouseName: whMap[Number(t.toWarehouseId)] || `مخزن #${t.toWarehouseId}`,
        });
      }
    }
    return { batch, category: 'transfers', records, invoices: [] };
  }

  return { batch, category, records: [], invoices: [] };
}

// --------------------------------------------------------------------------
// المصروفات اليومية والإيرادات الأخرى (Expenses & Other Revenues)
// --------------------------------------------------------------------------

async function getAllFinancialEntries() {
  const list = await getAllFromStore('financialEntries');
  return list.sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
}

async function addFinancialEntry({ entryType, title, amount, category, date, notes, treasuryId = 'cash' }) {
  const resolvedType = entryType === 'revenue' ? 'revenue' : 'expense';
  const cleanAmount = Math.abs(Number(amount) || 0);
  const resolvedTreasuryId = normalizeTreasuryId(treasuryId);
  const resolvedDate = date || getLocalTodayDate();
  const createdAt = new Date().toISOString();

  const db = await openDatabase();
  const hasTrStore = db.objectStoreNames.contains('treasuryTransactions');

  return new Promise((resolve, reject) => {
    const stores = hasTrStore && cleanAmount > 0 ? ['financialEntries', 'treasuryTransactions'] : ['financialEntries'];
    const tx = db.transaction(stores, 'readwrite');
    const record = {
      entryType: resolvedType,
      title: (title || '').trim(),
      amount: cleanAmount,
      category: (category || (resolvedType === 'revenue' ? 'إيرادات أخرى' : 'مصروفات يومية')).trim(),
      treasuryId: resolvedTreasuryId,
      date: resolvedDate,
      notes: (notes || '').trim(),
      createdAt,
    };

    const req = tx.objectStore('financialEntries').add(record);
    let createdId = null;
    req.onsuccess = () => {
      createdId = req.result;
      if (hasTrStore && cleanAmount > 0) {
        tx.objectStore('treasuryTransactions').add({
          treasuryId: resolvedTreasuryId,
          direction: resolvedType === 'revenue' ? 'in' : 'out',
          type: resolvedType === 'revenue' ? 'revenue_in' : 'expense_out',
          amount: cleanAmount,
          date: resolvedDate,
          title: record.title,
          partyName: record.category,
          notes: record.notes,
          transferGroupId: null,
          counterpartTreasuryId: null,
          refStore: 'financialEntries',
          refId: createdId,
          refKey: `financialEntries:${createdId}`,
          createdAt,
        });
      }
    };
    tx.oncomplete = () => resolve({ id: createdId, ...record });
    tx.onerror = (e) => reject(e.target.error);
  });
}

async function deleteFinancialEntry(id) {
  const numId = Number(id);
  const db = await openDatabase();
  const hasTrStore = db.objectStoreNames.contains('treasuryTransactions');
  if (!hasTrStore) return deleteFromStore('financialEntries', numId);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(['financialEntries', 'treasuryTransactions'], 'readwrite');
    tx.objectStore('financialEntries').delete(numId);
    const trStore = tx.objectStore('treasuryTransactions');
    if (trStore.indexNames.contains('refKey')) {
      const curReq = trStore.index('refKey').openCursor(IDBKeyRange.only(`financialEntries:${numId}`));
      curReq.onsuccess = (e) => {
        const cursor = e.target.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };
    }
    tx.oncomplete = () => resolve(true);
    tx.onerror = (e) => reject(e.target.error);
  });
}

// --------------------------------------------------------------------------
// الخزائن والمحافظ الإلكترونية والتحويلات الداخلية (Treasuries & Internal Transfers)
// --------------------------------------------------------------------------

async function getAllTreasuryTransactions() {
  const db = await openDatabase();
  if (!db.objectStoreNames.contains('treasuryTransactions')) return [];
  const list = await getAllFromStore('treasuryTransactions');
  return list.sort((a, b) => {
    const dateA = a.date || (a.createdAt ? a.createdAt.split('T')[0] : '');
    const dateB = b.date || (b.createdAt ? b.createdAt.split('T')[0] : '');
    const dCmp = dateA.localeCompare(dateB);
    if (dCmp !== 0) return dCmp;
    const tCmp = (a.createdAt || '').localeCompare(b.createdAt || '');
    if (tCmp !== 0) return tCmp;
    return (Number(a.id) || 0) - (Number(b.id) || 0);
  });
}

async function addTreasuryTransaction(entry) {
  const amount = Math.abs(Number(entry.amount) || 0);
  if (amount <= 0) throw new Error('يرجى إدخال مبلغ صحيح أكبر من صفر');
  const treasuryId = normalizeTreasuryId(entry.treasuryId);
  const direction = entry.direction === 'out' ? 'out' : 'in';

  return addToStore('treasuryTransactions', {
    treasuryId,
    direction,
    type: entry.type || (direction === 'in' ? 'opening_in' : 'adjustment_out'),
    amount,
    date: entry.date || getLocalTodayDate(),
    title: (entry.title || (direction === 'in' ? 'إيداع / رصيد افتتاحي' : 'سحب / تسوية خزنة')).trim(),
    partyName: (entry.partyName || '').trim(),
    notes: (entry.notes || '').trim(),
    transferGroupId: entry.transferGroupId || null,
    counterpartTreasuryId: entry.counterpartTreasuryId || null,
    refStore: entry.refStore || null,
    refId: entry.refId || null,
    refKey: entry.refKey || null,
    createdAt: entry.createdAt || new Date().toISOString(),
  });
}

async function transferBetweenTreasuries({ fromTreasuryId, toTreasuryId, amount, date, notes }) {
  const fromId = normalizeTreasuryId(fromTreasuryId);
  const toId = normalizeTreasuryId(toTreasuryId);
  const cleanAmount = Math.abs(Number(amount) || 0);

  if (fromId === toId) {
    throw new Error('يجب اختيار حسابين مختلفين لإجراء التحويل الداخلي');
  }
  if (cleanAmount <= 0) {
    throw new Error('يرجى إدخال مبلغ تحويل صحيح أكبر من صفر');
  }

  const fromMeta = getTreasuryAccountMeta(fromId);
  const toMeta = getTreasuryAccountMeta(toId);
  const resolvedDate = date || getLocalTodayDate();
  const createdAt = new Date().toISOString();
  const transferGroupId = `TRF-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const cleanNotes = (notes || `تحويل من ${fromMeta.shortName} إلى ${toMeta.shortName}`).trim();

  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['treasuryTransactions'], 'readwrite');
    const store = tx.objectStore('treasuryTransactions');

    const outRecord = {
      treasuryId: fromId,
      direction: 'out',
      type: 'transfer_out',
      amount: cleanAmount,
      date: resolvedDate,
      title: `تحويل داخلي صادر إلى ${toMeta.shortName}`,
      partyName: toMeta.name,
      notes: cleanNotes,
      transferGroupId,
      counterpartTreasuryId: toId,
      refStore: 'transfer',
      refId: null,
      refKey: `transfer:${transferGroupId}`,
      createdAt,
    };

    const inRecord = {
      treasuryId: toId,
      direction: 'in',
      type: 'transfer_in',
      amount: cleanAmount,
      date: resolvedDate,
      title: `تحويل داخلي وارد من ${fromMeta.shortName}`,
      partyName: fromMeta.name,
      notes: cleanNotes,
      transferGroupId,
      counterpartTreasuryId: fromId,
      refStore: 'transfer',
      refId: null,
      refKey: `transfer:${transferGroupId}`,
      createdAt,
    };

    store.add(outRecord);
    store.add(inRecord);

    tx.oncomplete = () => resolve({ transferGroupId, amount: cleanAmount, fromId, toId });
    tx.onerror = (e) => reject(e.target.error);
  });
}

async function deleteTreasuryTransaction(id) {
  const numId = Number(id);
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['treasuryTransactions'], 'readwrite');
    const store = tx.objectStore('treasuryTransactions');
    const getReq = store.get(numId);
    getReq.onsuccess = () => {
      const rec = getReq.result;
      if (!rec) return;
      if (rec.transferGroupId) {
        const curReq = store.openCursor();
        curReq.onsuccess = (e) => {
          const cursor = e.target.result;
          if (cursor) {
            if (cursor.value.transferGroupId === rec.transferGroupId) {
              cursor.delete();
            }
            cursor.continue();
          }
        };
      } else {
        store.delete(numId);
      }
    };
    tx.oncomplete = () => resolve(true);
    tx.onerror = (e) => reject(e.target.error);
  });
}

async function getTreasuryBalancesSummary(filters = {}) {
  const allTx = await getAllTreasuryTransactions();

  // 1. الأرصدة الحالية الإجمالية لكل خزنة + الرصيد الجاري لكل حركة حسب الخزنة
  const balances = {
    cash: 0,
    vodafone_cash: 0,
    instapay: 0,
  };

  const accountStats = {
    cash: { inTotal: 0, outTotal: 0, transferIn: 0, transferOut: 0, txCount: 0 },
    vodafone_cash: { inTotal: 0, outTotal: 0, transferIn: 0, transferOut: 0, txCount: 0 },
    instapay: { inTotal: 0, outTotal: 0, transferIn: 0, transferOut: 0, txCount: 0 },
  };

  const enrichedChronological = allTx.map((tx) => {
    const tId = normalizeTreasuryId(tx.treasuryId);
    const amt = Math.abs(Number(tx.amount) || 0);
    const isIn = tx.direction !== 'out';

    balances[tId] += isIn ? amt : -amt;
    accountStats[tId].txCount += 1;

    if (tx.type === 'transfer_in') {
      accountStats[tId].transferIn += amt;
    } else if (tx.type === 'transfer_out') {
      accountStats[tId].transferOut += amt;
    } else if (isIn) {
      accountStats[tId].inTotal += amt;
    } else {
      accountStats[tId].outTotal += amt;
    }

    return {
      ...tx,
      treasuryId: tId,
      amount: amt,
      runningAccountBalance: balances[tId],
    };
  });

  // 2. تطبيق الفلاتر للجدول وتقرير الجرد
  const accountFilter = filters.treasuryId || 'all';
  const typeFilter = filters.type || 'all';
  const dateFrom = filters.dateFrom || '';
  const dateTo = filters.dateTo || '';
  const search = (filters.search || '').trim();
  const normSearch = typeof UI !== 'undefined' && UI.normalizeText ? UI.normalizeText(search) : search.toLowerCase();

  let filteredTotalIn = 0;
  let filteredTotalOut = 0;
  let filteredTransferIn = 0;
  let filteredTransferOut = 0;

  const includeArchived = filters.includeArchived === true;
  const archivedCount = enrichedChronological.filter((tx) => tx.isArchived).length;

  const filteredList = enrichedChronological.filter((tx) => {
    if (!includeArchived && tx.isArchived) return false;
    if (accountFilter !== 'all' && tx.treasuryId !== accountFilter) return false;
    if (dateFrom && (tx.date || '') < dateFrom) return false;
    if (dateTo && (tx.date || '') > dateTo) return false;

    if (typeFilter === 'sales' && tx.type !== 'sale_in') return false;
    if (typeFilter === 'collections' && tx.type !== 'debt_collection') return false;
    if (typeFilter === 'transfers' && tx.type !== 'transfer_in' && tx.type !== 'transfer_out') return false;
    if (typeFilter === 'expenses_suppliers' && !['expense_out', 'revenue_in', 'supplier_pay_out', 'supplier_sale_in'].includes(tx.type)) return false;
    if (typeFilter === 'manual' && !['opening_in', 'adjustment_out'].includes(tx.type)) return false;

    if (normSearch) {
      const hay = `${tx.title || ''} ${tx.partyName || ''} ${tx.notes || ''} ${tx.date || ''}`;
      const normHay = typeof UI !== 'undefined' && UI.normalizeText ? UI.normalizeText(hay) : hay.toLowerCase();
      if (!normHay.includes(normSearch)) return false;
    }

    if (tx.type === 'transfer_in') {
      filteredTransferIn += tx.amount;
    } else if (tx.type === 'transfer_out') {
      filteredTransferOut += tx.amount;
    } else if (tx.direction !== 'out') {
      filteredTotalIn += tx.amount;
    } else {
      filteredTotalOut += tx.amount;
    }

    return true;
  });

  const totalLiquidity = balances.cash + balances.vodafone_cash + balances.instapay;

  return {
    balances,
    totalLiquidity,
    accountStats,
    archivedCount,
    allTransactions: enrichedChronological.slice().reverse(),
    transactions: filteredList.slice().reverse(), // الأحدث أولاً للعرض
    filteredSummary: {
      totalIn: filteredTotalIn,
      totalOut: filteredTotalOut,
      transferIn: filteredTransferIn,
      transferOut: filteredTransferOut,
      count: filteredList.length,
    },
  };
}

// --------------------------------------------------------------------------
// إحصائيات وحسابات النظام والأرباح (Calculations, Dashboard & Profit Reports)
// --------------------------------------------------------------------------

async function getCustomerTotalDebt(customerId) {
  const products = await getProductsByCustomer(customerId);
  return products.reduce((sum, p) => sum + (Number(p.price) || 0), 0);
}

async function getDashboardStats() {
  const [customers, products, cashSales, inventory, warehouses, purchases, treasurySummary] = await Promise.all([
    getAllCustomers(),
    getAllProducts(),
    getAllCashSales(),
    getAllInventory(),
    getAllWarehouses(),
    getAllPurchases(),
    getTreasuryBalancesSummary(),
  ]);

  let grandTotalDebt = 0;
  const debtByCust = {};

  for (const prod of products) {
    const val = Number(prod.price) || 0;
    grandTotalDebt += val;
    const cId = prod.customerId;
    debtByCust[cId] = (debtByCust[cId] || 0) + val;
  }

  let activeDebtorsCount = 0;
  for (const c of customers) {
    if ((debtByCust[c.id] || 0) > 0) {
      activeDebtorsCount++;
    }
  }

  const today = getLocalTodayDate();
  let todayCashSales = 0;
  let todayShekekSales = 0;
  for (const s of cashSales) {
    if ((s.date || '').startsWith(today)) todayCashSales += Number(s.totalAmount) || 0;
  }
  for (const p of products) {
    if ((p.date || '').startsWith(today) && (Number(p.price) || 0) > 0) {
      todayShekekSales += Number(p.price) || 0;
    }
  }

  const productAlertLimit = await getProductAlertLimit();
  let lowStockCount = 0;
  let totalInventoryQty = 0;
  for (const inv of inventory) {
    const totalQty = Object.values(inv.stockByWarehouse || {}).reduce((s, q) => s + (Number(q) || 0), 0);
    totalInventoryQty += totalQty;
    if (totalQty <= productAlertLimit) lowStockCount++;
  }

  const supplierBalMap = {};
  for (const pur of purchases) {
    const sId = pur.supplierId;
    if (pur.type === 'payment') {
      supplierBalMap[sId] = (supplierBalMap[sId] || 0) - (Number(pur.paidAmount) || 0);
    } else if (pur.type === 'sale_to_supplier') {
      supplierBalMap[sId] = (supplierBalMap[sId] || 0) - ((Number(pur.totalAmount) || 0) - (Number(pur.paidAmount) || 0));
    } else {
      supplierBalMap[sId] = (supplierBalMap[sId] || 0) + ((Number(pur.totalAmount) || 0) - (Number(pur.paidAmount) || 0));
    }
  }
  let totalSupplierDebt = 0;
  for (const bal of Object.values(supplierBalMap)) {
    totalSupplierDebt += Math.max(0, bal);
  }

  return {
    grandTotalDebt,
    totalCustomersCount: customers.length,
    totalProductsCount: products.length,
    activeDebtorsCount,
    todayCashSales,
    todayShekekSales,
    warehousesCount: warehouses.length,
    inventoryCount: inventory.length,
    totalInventoryQty,
    lowStockCount,
    totalSupplierDebt,
    treasuryBalances: treasurySummary.balances,
    totalLiquidity: treasurySummary.totalLiquidity,
  };
}

async function getCustomersWithDebtSummary() {
  const [customers, products] = await Promise.all([
    getAllCustomers(),
    getAllProducts(),
  ]);

  const debtByCustomer = {};
  for (const prod of products) {
    const cId = prod.customerId;
    debtByCustomer[cId] = (debtByCustomer[cId] || 0) + (Number(prod.price) || 0);
  }

  return customers.map((c) => ({
    ...c,
    totalDebt: debtByCustomer[c.id] || 0,
  }));
}

/**
 * حساب الأرباح والتقارير المالية لفترة محددة (YYYY-MM أو الكل)
 * الصيغة: (المبيعات + الإيرادات الأخرى) - (تكلفة البضاعة المباعة + المصروفات اليومية) = صافي الربح
 */
async function calculateProfitMetrics(monthFilter = 'all') {
  const [products, cashSales, financialEntries, purchases] = await Promise.all([
    getAllProducts(),
    getAllCashSales(),
    getAllFinancialEntries(),
    getAllPurchases(),
  ]);

  const matchMonth = (dateStr) => {
    if (!monthFilter || monthFilter === 'all') return true;
    return String(dateStr || '').startsWith(monthFilter);
  };

  let cashSalesTotal = 0;
  let cashSalesCost = 0;
  let cashSalesCount = 0;
  for (const s of cashSales) {
    if (!matchMonth(s.date || s.createdAt)) continue;
    const itemCostFallback = (s.items || []).reduce(
      (sum, it) => sum + ((Number(it.qty) || 1) * (Number(it.costPrice) || 0)),
      0
    );
    const resolvedCost = s.totalCost !== undefined && s.totalCost !== null ? Number(s.totalCost) || 0 : itemCostFallback;
    cashSalesTotal += Number(s.totalAmount) || 0;
    cashSalesCost += resolvedCost;
    cashSalesCount++;
  }

  let shekekSalesTotal = 0;
  let shekekSalesCost = 0;
  let shekekPaymentsCollected = 0;
  let shekekSalesCount = 0;
  for (const p of products) {
    const d = p.date || (p.createdAt ? p.createdAt.split('T')[0] : '');
    if (!matchMonth(d)) continue;
    const price = Number(p.price) || 0;
    if (price > 0) {
      shekekSalesTotal += price;
      const fallbackProdCost = (Number(p.costPrice) || 0) * (Number(p.qty) || 1);
      shekekSalesCost += p.costTotal !== undefined && p.costTotal !== null ? (Number(p.costTotal) || fallbackProdCost) : fallbackProdCost;
      shekekSalesCount++;
    } else if (price < 0) {
      shekekPaymentsCollected += Math.abs(price);
    }
  }

  let otherRevenues = 0;
  let dailyExpenses = 0;
  for (const f of financialEntries) {
    if (!matchMonth(f.date || f.createdAt)) continue;
    if (f.entryType === 'revenue') {
      otherRevenues += Number(f.amount) || 0;
    } else {
      dailyExpenses += Number(f.amount) || 0;
    }
  }

  let purchasesTotal = 0;
  let purchasesPaid = 0;
  for (const pur of purchases) {
    if (!matchMonth(pur.date || pur.createdAt)) continue;
    if (pur.type === 'payment') {
      purchasesPaid += Number(pur.paidAmount) || 0;
    } else if (pur.type === 'sale_to_supplier') {
      continue;
    } else {
      purchasesTotal += Number(pur.totalAmount) || 0;
      purchasesPaid += Number(pur.paidAmount) || 0;
    }
  }

  const totalSales = cashSalesTotal + shekekSalesTotal;
  const totalCostOfGoods = cashSalesCost + shekekSalesCost;
  const grossProfit = totalSales - totalCostOfGoods;
  const netProfit = (totalSales + otherRevenues) - (totalCostOfGoods + dailyExpenses);

  return {
    month: monthFilter,
    cashSalesTotal,
    shekekSalesTotal,
    totalSales,
    cashSalesCount,
    shekekSalesCount,
    shekekPaymentsCollected,
    otherRevenues,
    totalCostOfGoods,
    dailyExpenses,
    grossProfit,
    netProfit,
    purchasesTotal,
    purchasesPaid,
  };
}

/**
 * تقرير ميزانية المحل والمركز المالي والأرباح (Store Budget & Profit Dashboard Engine)
 * يشمل جميع الفواتير (الرئيسية + الأرشيف)، يعتمد تكلفة الصنف المحفوظة وقت البيع،
 * ويستبعد التحويلات الداخلية بين الخزائن من حسابات الأرباح والمصروفات.
 */
async function getStoreBudgetAndProfitReport({ dateFrom = '', dateTo = '' } = {}) {
  const [customers, products, cashSales, inventory, financialEntries, purchases, treasurySummary] = await Promise.all([
    getAllCustomers(),
    getAllProducts(),
    getAllCashSales(),
    getAllInventory(),
    getAllFinancialEntries(),
    getAllPurchases(),
    getTreasuryBalancesSummary(),
  ]);

  const inRange = (rawDate) => {
    const d = String(rawDate || '').split('T')[0];
    if (!d) return !dateFrom && !dateTo;
    if (dateFrom && d < dateFrom) return false;
    if (dateTo && d > dateTo) return false;
    return true;
  };

  const customerMap = {};
  for (const c of customers) customerMap[Number(c.id)] = c.name;

  // 1. المركز المالي الحالي للمحل (قيمة المخزون بالتكلفة + السيولة + فلوس الشكك بالسوق)
  let inventoryCostValue = 0;
  let inventorySellValue = 0;
  let inventoryTotalPieces = 0;
  for (const item of inventory) {
    const totalQty = Object.values(item.stockByWarehouse || {}).reduce((s, q) => s + Math.max(0, Number(q) || 0), 0);
    inventoryTotalPieces += totalQty;
    inventoryCostValue += totalQty * (Number(item.costPrice) || 0);
    inventorySellValue += totalQty * (Number(item.sellPrice) || 0);
  }

  const treasuryBalances = treasurySummary.balances || { cash: 0, vodafone_cash: 0, instapay: 0 };
  const totalLiquidity =
    (Number(treasuryBalances.cash) || 0) +
    (Number(treasuryBalances.vodafone_cash) || 0) +
    (Number(treasuryBalances.instapay) || 0);

  let marketReceivables = 0;
  const debtByCustomer = {};
  for (const p of products) {
    const price = Number(p.price) || 0;
    marketReceivables += price;
    debtByCustomer[p.customerId] = (debtByCustomer[p.customerId] || 0) + price;
  }
  const activeDebtorsCount = Object.values(debtByCustomer).filter((v) => v > 0).length;

  let supplierDebt = 0;
  const supBalMap = {};
  for (const pur of purchases) {
    const sId = pur.supplierId;
    if (pur.type === 'payment') {
      supBalMap[sId] = (supBalMap[sId] || 0) - (Number(pur.paidAmount) || 0);
    } else if (pur.type === 'sale_to_supplier') {
      supBalMap[sId] = (supBalMap[sId] || 0) - ((Number(pur.totalAmount) || 0) - (Number(pur.paidAmount) || 0));
    } else {
      supBalMap[sId] = (supBalMap[sId] || 0) + ((Number(pur.totalAmount) || 0) - (Number(pur.paidAmount) || 0));
    }
  }
  for (const bal of Object.values(supBalMap)) supplierDebt += Math.max(0, bal);

  const totalStoreCapital = inventoryCostValue + totalLiquidity + marketReceivables;

  // 2. حساب أرباح الفترة المحددة (كافة الفواتير: النشطة + الأرشيف)
  let cashOnlySalesTotal = 0;
  let vodafoneSalesTotal = 0;
  let instapaySalesTotal = 0;
  let directSalesTotal = 0; // cash + vodafone + instapay + partial paid part
  let directSalesCogs = 0;
  let activeInvoicesCount = 0;
  let archivedInvoicesCount = 0;
  let archivedSalesTotal = 0;

  const profitInvoices = [];

  for (const s of cashSales) {
    const d = s.date || (s.createdAt ? s.createdAt.split('T')[0] : '');
    if (!inRange(d)) continue;

    const amount = Number(s.totalAmount) || 0;
    const itemSnapshotCost = (s.items || []).reduce(
      (sum, it) => sum + ((Number(it.qty) || 1) * (Number(it.costPrice) || 0)),
      0
    );
    const cogs = s.totalCost !== undefined && s.totalCost !== null ? (Number(s.totalCost) || 0) : itemSnapshotCost;
    const trId = normalizeTreasuryId(s.treasuryId || (s.paymentMethod === 'partial' ? 'cash' : s.paymentMethod));

    directSalesTotal += amount;
    directSalesCogs += cogs;

    if (trId === 'vodafone_cash') vodafoneSalesTotal += amount;
    else if (trId === 'instapay') instapaySalesTotal += amount;
    else cashOnlySalesTotal += amount;

    if (s.isArchived) {
      archivedInvoicesCount++;
      archivedSalesTotal += amount;
    } else {
      activeInvoicesCount++;
    }

    profitInvoices.push({
      source: s.isArchived ? 'مؤرشف' : 'فاتورة بيع',
      isArchived: Boolean(s.isArchived),
      ref: s.invoiceNumber || `SLS-${s.id}`,
      customerName: s.customerName || 'عميل نقدي',
      paymentLabel: s.paymentMethod === 'partial' ? `جزئي (${getTreasuryAccountMeta(trId).shortName})` : getTreasuryAccountMeta(trId).shortName,
      date: d,
      saleAmount: amount,
      costSnapshot: cogs,
      profit: amount - cogs,
      itemsSummary: (s.items || []).map((it) => `${it.name} ×${it.qty || 1}`).join('، '),
    });
  }

  let shekekSalesTotal = 0;
  let shekekCogs = 0;
  let shekekInvoicesCount = 0;
  let shekekCollections = 0;

  for (const p of products) {
    const d = p.date || (p.createdAt ? p.createdAt.split('T')[0] : '');
    if (!inRange(d)) continue;

    const price = Number(p.price) || 0;
    if (price > 0) {
      const snapUnitCost = Number(p.costPrice) || 0;
      const snapTotalCost = p.costTotal !== undefined && p.costTotal !== null
        ? (Number(p.costTotal) || 0)
        : snapUnitCost * (Number(p.qty) || 1);

      shekekSalesTotal += price;
      shekekCogs += snapTotalCost;
      shekekInvoicesCount++;

      if (p.isArchived) {
        archivedInvoicesCount++;
        archivedSalesTotal += price;
      } else {
        activeInvoicesCount++;
      }

      profitInvoices.push({
        source: p.isArchived ? 'شكك (مؤرشف)' : 'فاتورة شكك',
        isArchived: Boolean(p.isArchived),
        ref: `SHK-${p.id}`,
        customerName: customerMap[Number(p.customerId)] || `عميل #${p.customerId}`,
        paymentLabel: 'آجل / شكك',
        date: d,
        saleAmount: price,
        costSnapshot: snapTotalCost,
        profit: price - snapTotalCost,
        itemsSummary: p.name || '-',
      });
    } else if (price < 0) {
      shekekCollections += Math.abs(price);
    }
  }

  profitInvoices.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  const totalSales = directSalesTotal + shekekSalesTotal;
  const totalCogs = directSalesCogs + shekekCogs;
  const grossProfit = totalSales - totalCogs;

  // 3. المصروفات اليومية والإيرادات الإضافية (التحويلات الداخلية مستبعدة تماماً)
  let totalExpenses = 0;
  let otherRevenues = 0;
  const expenseRows = [];
  const expenseByCategory = {};

  for (const f of financialEntries) {
    const d = f.date || (f.createdAt ? f.createdAt.split('T')[0] : '');
    if (!inRange(d)) continue;
    const amt = Number(f.amount) || 0;
    if (f.entryType === 'revenue') {
      otherRevenues += amt;
    } else {
      totalExpenses += amt;
      const cat = String(f.category || 'مصروفات يومية').trim() || 'مصروفات يومية';
      expenseByCategory[cat] = (expenseByCategory[cat] || 0) + amt;
      expenseRows.push({
        ...f,
        date: d,
        treasuryId: normalizeTreasuryId(f.treasuryId || 'cash'),
      });
    }
  }

  expenseRows.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  // إحصاء التحويلات الداخلية للتأكيد فقط (محايدة ولا تدخل في الربح أو المصروف)
  let internalTransfersCount = 0;
  let internalTransfersVolume = 0;
  for (const tr of (treasurySummary.allTransactions || treasurySummary.transactions || [])) {
    const d = String(tr.date || '').split('T')[0];
    if (!inRange(d)) continue;
    if (tr.type === 'transfer_out') {
      internalTransfersCount++;
      internalTransfersVolume += Number(tr.amount) || 0;
    }
  }

  const netProfit = grossProfit - totalExpenses;
  const netProfitIncludingOtherRev = grossProfit + otherRevenues - totalExpenses;

  return {
    dateFrom,
    dateTo,
    balanceSheet: {
      inventoryCostValue,
      inventorySellValue,
      inventoryItemsCount: inventory.length,
      inventoryTotalPieces,
      treasuryBalances,
      totalLiquidity,
      marketReceivables,
      activeDebtorsCount,
      supplierDebt,
      totalStoreCapital,
      netCapitalAfterSuppliers: totalStoreCapital - supplierDebt,
    },
    profitAndLoss: {
      totalSales,
      directSalesTotal,
      cashOnlySalesTotal,
      vodafoneSalesTotal,
      instapaySalesTotal,
      shekekSalesTotal,
      shekekCollections,
      totalCogs,
      grossProfit,
      grossMarginPct: totalSales > 0 ? Math.round((grossProfit / totalSales) * 1000) / 10 : 0,
      totalExpenses,
      otherRevenues,
      netProfit,
      netProfitIncludingOtherRev,
      netMarginPct: totalSales > 0 ? Math.round((netProfit / totalSales) * 1000) / 10 : 0,
      activeInvoicesCount,
      archivedInvoicesCount,
      archivedSalesTotal,
      totalInvoicesCount: activeInvoicesCount + archivedInvoicesCount,
      shekekInvoicesCount,
      internalTransfersCount,
      internalTransfersVolume,
    },
    expenseRows,
    expenseByCategory,
    profitInvoices,
  };
}

// --------------------------------------------------------------------------
// النسخ الاحتياطي والاستعادة الكاملة (Backup & Restore v2)
// --------------------------------------------------------------------------

const ALL_BACKUP_STORES = [
  'customers',
  'products',
  'orders',
  'warehouses',
  'inventory',
  'transfers',
  'suppliers',
  'purchases',
  'cashSales',
  'financialEntries',
  'settings',
  'treasuryTransactions',
  'archiveBatches',
];

async function exportDatabase() {
  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALL_BACKUP_STORES, 'readonly');
    const result = {
      appName: 'TruckPartsShekekProDB',
      version: DB_VERSION,
      exportedAt: new Date().toISOString(),
    };

    ALL_BACKUP_STORES.forEach((storeName) => {
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => {
        result[storeName] = req.result || [];
      };
    });

    tx.oncomplete = () => resolve(result);
    tx.onerror = (e) => reject(e.target.error);
  });
}

async function importDatabase(data) {
  if (!data || !Array.isArray(data.customers)) {
    throw new Error('ملف النسخة الاحتياطية غير صالح أو تالف.');
  }

  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALL_BACKUP_STORES, 'readwrite');

    ALL_BACKUP_STORES.forEach((storeName) => {
      const store = tx.objectStore(storeName);
      store.clear();

      const rows = Array.isArray(data[storeName]) ? data[storeName] : [];
      for (const row of rows) {
        if (storeName === 'customers') {
          store.put({
            ...row,
            id: Number(row.id),
            name: (row.name || '').trim(),
            vehicle: (row.vehicle || '').trim(),
            phone: (row.phone || '').trim(),
            createdAt: row.createdAt || new Date().toISOString(),
          });
        } else if (storeName === 'products') {
          store.put({
            ...row,
            id: Number(row.id),
            customerId: Number(row.customerId),
            name: (row.name || '').trim(),
            price: Number(row.price) || 0,
            date: row.date || (row.createdAt ? row.createdAt.split('T')[0] : getLocalTodayDate()),
            createdAt: row.createdAt || new Date().toISOString(),
          });
        } else {
          store.put(row);
        }
      }
    });

    tx.oncomplete = async () => {
      await ensureDefaultSetup();
      resolve(true);
    };
    tx.onerror = (e) => reject(e.target.error);
  });
}

async function clearAllDatabase() {
  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(ALL_BACKUP_STORES, 'readwrite');
    ALL_BACKUP_STORES.forEach((s) => tx.objectStore(s).clear());
    tx.oncomplete = async () => {
      await ensureDefaultSetup();
      resolve(true);
    };
    tx.onerror = (e) => reject(e.target.error);
  });
}

/**
 * ضمان وجود المخازن الافتراضية وإعدادات الـ PIN حتى لو تمت الترقية من قاعدة بيانات قديمة
 */
async function ensureDefaultSetup() {
  const warehouses = await getAllWarehouses();
  if (warehouses.length === 0) {
    await addWarehouse({ name: 'المحل الرئيسي', location: 'الواجهة الرئيسية', isDefault: true });
    await addWarehouse({ name: 'المخزن', location: 'المخزن الخلفي', isDefault: false });
  }

  const mPin = await getSetting('managerPin', null);
  if (!mPin) await setSetting('managerPin', '1234');
  const cPin = await getSetting('cashierPin', null);
  if (!cPin) await setSetting('cashierPin', '1111');
  const lockEnabled = await getSetting('lockEnabled', null);
  if (lockEnabled === null) await setSetting('lockEnabled', true);
  const alertLimit = await getSetting('supplierDebtAlertLimit', null);
  if (alertLimit === null) await setSetting('supplierDebtAlertLimit', 10000);
  const prodAlertLimit = await getSetting('productLowStockLimit', null);
  if (prodAlertLimit === null) await setSetting('productLowStockLimit', 3);

  const savedCats = await getSetting('productCategories', null);
  if (!Array.isArray(savedCats) || savedCats.length === 0) {
    const existingInv = await getAllInventory();
    const merged = [...DEFAULT_PRODUCT_CATEGORIES];
    const seen = new Set(merged);
    for (const inv of existingInv) {
      const cat = String(inv.category || '').trim();
      if (cat && !seen.has(cat)) {
        seen.add(cat);
        merged.push(cat);
      }
    }
    await setSetting('productCategories', merged);
  }
}

/**
 * تعبئة بيانات نموذجية شاملة عند أول تشغيل
 */
async function seedInitialDemoData() {
  await ensureDefaultSetup();

  const customers = await getAllCustomers();
  if (customers.length > 0) return false;

  const warehouses = await getAllWarehouses();
  const mainWhId = warehouses[0] ? warehouses[0].id : 1;
  const subWhId = warehouses[1] ? warehouses[1].id : mainWhId;

  // 1. أصناف المخزون الافتراضية (بدون باركود)
  const demoInventory = [
    { name: 'طقم ريش سوست شاسيه تريلا أمامي', category: 'الحدادة', unit: 'طقم', costPrice: 2800, sellPrice: 3600, minStock: 3, stockByWarehouse: { [mainWhId]: 1, [subWhId]: 1 } },
    { name: 'مسمار ميزان وشيال حدادة مرسيدس أكتروس', category: 'الحدادة', unit: 'قطعة', costPrice: 650, sellPrice: 900, minStock: 4, stockByWarehouse: { [mainWhId]: 2, [subWhId]: 0 } },
    { name: 'طقم تيل فرامل مرسيدس اكتروس أمامي ألماني', category: 'فرامل', unit: 'طقم', costPrice: 3200, sellPrice: 4200, minStock: 3, stockByWarehouse: { [mainWhId]: 6, [subWhId]: 10 } },
    { name: 'ديسك واسطوانة دبرياج اكتروس زاش Sachs', category: 'دبرياج وفتيس', unit: 'طقم', costPrice: 7400, sellPrice: 9500, minStock: 2, stockByWarehouse: { [mainWhId]: 3, [subWhId]: 5 } },
    { name: 'فلتر جاز وفلتر زيت هيفي ديوتي مان فيلتر', category: 'فلاتر وزيوت', unit: 'طقم', costPrice: 1300, sellPrice: 1800, minStock: 5, stockByWarehouse: { [mainWhId]: 14, [subWhId]: 20 } },
    { name: 'بلف هواء رئيسي وابكو WABCO 4 مخارج', category: 'هواء وباكم', unit: 'قطعة', costPrice: 5100, sellPrice: 6800, minStock: 2, stockByWarehouse: { [mainWhId]: 4, [subWhId]: 4 } },
    { name: 'طلمبة مياه تبريد محرك D13 فولفو', category: 'تبريد ومحرك', unit: 'قطعة', costPrice: 3700, sellPrice: 4900, minStock: 2, stockByWarehouse: { [mainWhId]: 2, [subWhId]: 6 } },
    { name: 'دينامو شحن 28 فولت 100 أمبير إيفيكو', category: 'كهرباء', unit: 'قطعة', costPrice: 4900, sellPrice: 6500, minStock: 2, stockByWarehouse: { [mainWhId]: 3, [subWhId]: 3 } },
    { name: 'مساعدين كابينة سكانيا هوائي', category: 'عفشة وشاسيه', unit: 'زوج', costPrice: 4100, sellPrice: 5600, minStock: 2, stockByWarehouse: { [mainWhId]: 5, [subWhId]: 4 } },
    { name: 'جركن زيت موتور ديزل 20W50 شل ريمولا', category: 'فلاتر وزيوت', unit: 'جركن', costPrice: 1650, sellPrice: 2150, minStock: 6, stockByWarehouse: { [mainWhId]: 12, [subWhId]: 18 } },
  ];

  const createdInv = [];
  for (const item of demoInventory) {
    createdInv.push(await addInventoryItem(item));
  }

  // تواريخ للشهر الحالي والشهر السابق لإظهار مقارنة الأداء مباشرة
  const now = new Date();
  const curMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 15);
  const prevMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

  // 2. العملاء وحسابات الشكك (بالتكلفة لعمل حاسبة الأرباح بدقة)
  const demoData = [
    {
      customer: {
        name: 'محمد الصعيدي - شركة النور للنقل الثقيل',
        vehicle: 'مرسيدس اكتروس MP4 تريلا 1845',
        phone: '01014589231',
        createdAt: `${prevMonth}-01T10:00:00.000Z`,
      },
      products: [
        { name: 'طقم تيل فرامل مرسيدس اكتروس أمامي ألماني', price: 4200, costPrice: 3200, costTotal: 3200, qty: 1, date: `${prevMonth}-12` },
        { name: 'ديسك واسطوانة دبرياج اكتروس زاش Sachs', price: 9500, costPrice: 7400, costTotal: 7400, qty: 1, date: `${prevMonth}-12` },
        { name: 'فلتر جاز وفلتر زيت هيفي ديوتي مان فيلتر', price: 1800, costPrice: 1300, costTotal: 1300, qty: 1, date: `${curMonth}-05` },
        { name: 'بلف هواء رئيسي وابكو WABCO 4 مخارج', price: 6800, costPrice: 5100, costTotal: 5100, qty: 1, date: `${curMonth}-10` },
        { name: 'سداد دفعة نقدية تحت الحساب', price: -5000, date: `${curMonth}-12`, type: 'payment' },
      ],
    },
    {
      customer: {
        name: 'أسطى إبراهيم حسنين - مقطورة مصر',
        vehicle: 'مان TGS قلاب 41.400',
        phone: '01228945612',
        createdAt: `${prevMonth}-05T11:30:00.000Z`,
      },
      products: [
        { name: 'طلمبة حقن ديزل بوش شاحنات مان', price: 14500, costPrice: 11200, costTotal: 11200, qty: 1, date: `${curMonth}-04` },
        { name: 'طقم رشاشات جاز بوش أصلي', price: 7200, costPrice: 5400, costTotal: 5400, qty: 1, date: `${curMonth}-08` },
      ],
    },
    {
      customer: {
        name: 'محمود عبد الرازق - مقاولات الفرسان',
        vehicle: 'سكانيا R500 كساحة نقل ثقيل',
        phone: '01157896321',
        createdAt: `${prevMonth}-10T09:15:00.000Z`,
      },
      products: [
        { name: 'زوج مساعدين كابينة سكانيا هوائي', price: 5600, costPrice: 4100, costTotal: 4100, qty: 1, date: `${prevMonth}-18` },
        { name: 'قربة هواء شاسيه تريلا جود يير', price: 3400, costPrice: 2500, costTotal: 2500, qty: 1, date: `${curMonth}-07` },
      ],
    },
    {
      customer: {
        name: 'الحاج فتحي الجمل - أسطول الصقر',
        vehicle: 'فولفو FH16 براد جامبو',
        phone: '01009876543',
        createdAt: `${curMonth}-02T14:20:00.000Z`,
      },
      products: [
        { name: 'ريداتير مياه نحاس فولفو FH تبريد فائق', price: 12800, costPrice: 9800, costTotal: 9800, qty: 1, date: `${curMonth}-09` },
        { name: 'طلمبة مياه تبريد محرك D13 فولفو', price: 4900, costPrice: 3700, costTotal: 3700, qty: 1, date: `${curMonth}-11` },
      ],
    },
  ];

  for (const item of demoData) {
    const cust = await addCustomer(item.customer);
    for (const prod of item.products) {
      await addProduct({
        customerId: cust.id,
        ...prod,
      });
    }
  }

  // 3. مورد وفاتورة شراء نموذجية
  const sup1 = await addSupplier({
    name: 'شركة التوفيق لاستيراد قطع غيار النقل الثقيل',
    company: 'التوفيق جروب - العاشر من رمضان',
    phone: '01099887766',
    notes: 'مورد رئيسي لقطع مرسيدس ومان',
  });
  await addSupplier({
    name: 'مؤسسة الدلتا للفلاتر والزيوت',
    company: 'الدلتا للتوزيع',
    phone: '01122334455',
    notes: 'زيوت شل وفلاتر مان',
  });

  // 3b. أرصدة افتتاحية مبدئية للخزائن (لا تؤثر على تقارير الأرباح والمبيعات)
  await addTreasuryTransaction({
    treasuryId: 'cash',
    direction: 'in',
    type: 'opening_in',
    amount: 25000,
    date: `${prevMonth}-01`,
    title: 'رصيد افتتاحي للخزنة الرئيسية (كاش)',
    notes: 'عهدة افتتاحية لنشاط المحل',
  });
  await addTreasuryTransaction({
    treasuryId: 'vodafone_cash',
    direction: 'in',
    type: 'opening_in',
    amount: 4500,
    date: `${prevMonth}-01`,
    title: 'رصيد افتتاحي لمحفظة فودافون كاش',
    notes: 'رصيد بدء التشغيل بالمحفظة',
  });
  await addTreasuryTransaction({
    treasuryId: 'instapay',
    direction: 'in',
    type: 'opening_in',
    amount: 6000,
    date: `${prevMonth}-01`,
    title: 'رصيد افتتاحي لحساب إنستا باي',
    notes: 'رصيد بدء التشغيل بالحساب',
  });

  await addPurchaseInvoice({
    supplierId: sup1.id,
    supplierName: sup1.name,
    warehouseId: subWhId,
    warehouseName: warehouses[1] ? warehouses[1].name : 'المخزن',
    date: `${curMonth}-03`,
    invoiceNumber: 'PUR-1001',
    items: [
      { inventoryId: createdInv[0].id, name: createdInv[0].name, qty: 4, unitCost: 3200, unitSell: 4200 },
      { inventoryId: createdInv[3].id, name: createdInv[3].name, qty: 2, unitCost: 5100, unitSell: 6800 },
    ],
    paidAmount: 15000,
    treasuryId: 'cash',
    notes: 'توريد بضاعة للمخزن',
  });

  // 4. مبيعات فورية (كاش / فودافون كاش / إنستا باي) ومصروفات وإيرادات نموذجية
  await addCashSale({
    invoiceNumber: 'SLS-2001',
    customerName: 'عميل نقدي - طريق السويس',
    warehouseId: mainWhId,
    warehouseName: warehouses[0] ? warehouses[0].name : 'المحل الرئيسي',
    date: `${curMonth}-06`,
    paymentMethod: 'vodafone_cash',
    items: [
      { inventoryId: createdInv[2].id, name: createdInv[2].name, qty: 2, unitPrice: 1800, costPrice: 1300 },
      { inventoryId: createdInv[7].id, name: createdInv[7].name, qty: 2, unitPrice: 2150, costPrice: 1650 },
    ],
    notes: 'تحصيل فودافون كاش من المحل الرئيسي',
  });

  await addCashSale({
    invoiceNumber: 'SLS-2002',
    customerName: 'شركة النقل السريع - إنستا باي',
    warehouseId: mainWhId,
    warehouseName: warehouses[0] ? warehouses[0].name : 'المحل الرئيسي',
    date: `${curMonth}-10`,
    paymentMethod: 'instapay',
    items: [
      { inventoryId: createdInv[6].id, name: createdInv[6].name, qty: 1, unitPrice: 4900, costPrice: 3700 },
    ],
    notes: 'تحويل فوري عبر إنستا باي',
  });

  await addCashSale({
    invoiceNumber: 'SLS-1988',
    customerName: 'عميل نقدي - ورشة السلام',
    warehouseId: mainWhId,
    warehouseName: warehouses[0] ? warehouses[0].name : 'المحل الرئيسي',
    date: `${prevMonth}-19`,
    paymentMethod: 'cash',
    items: [
      { inventoryId: createdInv[0].id, name: createdInv[0].name, qty: 2, unitPrice: 4200, costPrice: 3200 },
    ],
    notes: 'مبيعات الشهر السابق نقدي',
  });

  await transferBetweenTreasuries({
    fromTreasuryId: 'vodafone_cash',
    toTreasuryId: 'cash',
    amount: 3000,
    date: `${curMonth}-11`,
    notes: 'سحب سيولة من محفظة فودافون كاش وإيداعها بالخزنة الرئيسية',
  });

  await addFinancialEntry({
    entryType: 'expense',
    title: 'إيجار المحل والمخزن',
    amount: 4500,
    category: 'إيجارات',
    treasuryId: 'cash',
    date: `${curMonth}-01`,
    notes: 'إيجار شهري',
  });
  await addFinancialEntry({
    entryType: 'expense',
    title: 'كهرباء ونثريات وتشغيل',
    amount: 1200,
    category: 'فواتير وتشغيل',
    treasuryId: 'cash',
    date: `${curMonth}-08`,
    notes: '',
  });
  await addFinancialEntry({
    entryType: 'expense',
    title: 'إيجار ومصروفات الشهر السابق',
    amount: 5200,
    category: 'إيجارات',
    treasuryId: 'cash',
    date: `${prevMonth}-02`,
    notes: '',
  });
  await addFinancialEntry({
    entryType: 'revenue',
    title: 'عمولة تركيب وتوصيل قطع غيار',
    amount: 1600,
    category: 'خدمات وعمولات',
    treasuryId: 'cash',
    date: `${curMonth}-11`,
    notes: '',
  });
  await addFinancialEntry({
    entryType: 'revenue',
    title: 'بيع خردة وقطع مستبدلة',
    amount: 950,
    category: 'إيرادات متنوعة',
    treasuryId: 'cash',
    date: `${prevMonth}-21`,
    notes: '',
  });

  return true;
}
