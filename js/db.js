/**
 * ==========================================================================
 * TruckPartsDB - محرك قاعدة البيانات المحلي IndexedDB (الإصدار الاحترافي v2)
 * إدارة حسابات الشكك، المخازن المتعددة، الموردين وفواتير الشراء،
 * المبيعات، المصروفات والإيرادات، وصلاحيات المستخدمين بدون إنترنت
 * ==========================================================================
 */

const DB_NAME = 'TruckPartsDB';
const DB_VERSION = 2;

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
    const tx = db.transaction(['customers', 'products', 'orders'], 'readwrite');
    const customerStore = tx.objectStore('customers');
    const productStore = tx.objectStore('products');
    const orderStore = tx.objectStore('orders');

    customerStore.delete(id);

    const productIndex = productStore.index('customerId');
    const prodCursorReq = productIndex.openCursor(IDBKeyRange.only(id));
    prodCursorReq.onsuccess = (e) => {
      const cursor = e.target.result;
      if (cursor) {
        cursor.delete();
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

  return new Promise((resolve, reject) => {
    const stores = (inventoryId && warehouseId && price >= 0) ? ['products', 'inventory'] : ['products'];
    const tx = db.transaction(stores, 'readwrite');
    const store = tx.objectStore('products');

    const newProduct = {
      customerId,
      name,
      price,
      qty,
      unitPrice,
      costPrice,
      costTotal,
      inventoryId,
      warehouseId,
      type: product.type || (price < 0 ? 'payment' : 'item'),
      date,
      createdAt,
    };

    const request = store.add(newProduct);
    let insertedId = null;
    request.onsuccess = () => {
      insertedId = request.result;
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
    const tx = db.transaction(['products'], 'readwrite');
    const store = tx.objectStore('products');
    const getReq = store.get(id);

    getReq.onsuccess = () => {
      const existing = getReq.result;
      if (!existing) {
        reject(new Error('الصنف غير موجود'));
        return;
      }

      const updated = {
        ...existing,
        name: (productData.name !== undefined ? productData.name : existing.name).trim(),
        price: productData.price !== undefined ? (Number(productData.price) || 0) : existing.price,
        date: productData.date || existing.date,
        type: productData.type || existing.type || 'item',
        costPrice: productData.costPrice !== undefined ? (Number(productData.costPrice) || 0) : (existing.costPrice || 0),
        costTotal: productData.costTotal !== undefined ? (Number(productData.costTotal) || 0) : (existing.costTotal || 0),
        notes: productData.notes !== undefined ? productData.notes : existing.notes,
        updatedAt: new Date().toISOString(),
      };

      const putReq = store.put(updated);
      putReq.onsuccess = () => resolve(updated);
      putReq.onerror = (e) => reject(e.target.error);
    };
    getReq.onerror = (e) => reject(e.target.error);
  });
}

async function deleteProduct(productId) {
  return deleteFromStore('products', productId);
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

  const db = await openDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['inventory'], 'readwrite');
    const invStore = tx.objectStore('inventory');
    const now = new Date().toISOString();

    for (const item of list) {
      const qty = Number(item.qty) || 0;
      const req = invStore.get(Number(item.inventoryId));
      req.onsuccess = () => {
        const inv = req.result;
        if (inv) {
          const stockMap = { ...(inv.stockByWarehouse || {}) };
          const current = Number(stockMap[whId]) || 0;
          stockMap[whId] = Math.max(0, current - qty);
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

/**
 * تسجيل فاتورة شراء جديدة وزيادة كميات الأصناف في المخزن المحدد تلقائياً
 */
async function addPurchaseInvoice(invoice) {
  const db = await openDatabase();
  const supplierId = Number(invoice.supplierId);
  const warehouseId = Number(invoice.warehouseId);
  const items = Array.isArray(invoice.items) ? invoice.items : [];
  const totalAmount = items.reduce((sum, it) => sum + ((Number(it.qty) || 0) * (Number(it.unitCost) || 0)), 0);
  const paidAmount = Math.max(0, Number(invoice.paidAmount) || 0);
  const remainingAmount = Math.max(0, totalAmount - paidAmount);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(['purchases', 'inventory'], 'readwrite');
    const purStore = tx.objectStore('purchases');
    const invStore = tx.objectStore('inventory');

    const record = {
      type: 'invoice',
      invoiceNumber: (invoice.invoiceNumber || `PUR-${Date.now().toString().slice(-6)}`).trim(),
      supplierId,
      supplierName: (invoice.supplierName || '').trim(),
      warehouseId,
      warehouseName: (invoice.warehouseName || '').trim(),
      date: invoice.date || getLocalTodayDate(),
      items,
      totalAmount,
      paidAmount,
      remainingAmount,
      notes: (invoice.notes || '').trim(),
      createdAt: new Date().toISOString(),
    };

    const purReq = purStore.add(record);
    let createdId = null;
    purReq.onsuccess = () => {
      createdId = purReq.result;
    };

    // زيادة الكمية في المخزن المحدد وتحديث سعر التكلفة لكل صنف
    for (const item of items) {
      const qty = Number(item.qty) || 0;
      const unitCost = Number(item.unitCost) || 0;
      const unitSell = Number(item.unitSell) || 0;
      if (qty <= 0) continue;

      if (item.inventoryId) {
        const invReq = invStore.get(Number(item.inventoryId));
        invReq.onsuccess = () => {
          const inv = invReq.result;
          if (inv) {
            const stockMap = { ...(inv.stockByWarehouse || {}) };
            stockMap[warehouseId] = (Number(stockMap[warehouseId]) || 0) + qty;
            invStore.put({
              ...inv,
              costPrice: unitCost > 0 ? unitCost : inv.costPrice,
              sellPrice: unitSell > 0 ? unitSell : inv.sellPrice,
              stockByWarehouse: stockMap,
              updatedAt: new Date().toISOString(),
            });
          }
        };
      } else if (item.name) {
        // إنشاء الصنف تلقائياً في المخزون إذا كان جديداً
        const stockMap = {};
        stockMap[warehouseId] = qty;
        invStore.add({
          name: item.name.trim(),
          category: (item.category || 'الحدادة').trim(),
          unit: 'قطعة',
          costPrice: unitCost,
          sellPrice: unitSell > 0 ? unitSell : Math.round(unitCost * 1.25),
          minStock: 2,
          stockByWarehouse: stockMap,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        });
      }
    }

    tx.oncomplete = () => resolve({ id: createdId, ...record });
    tx.onerror = (e) => reject(e.target.error);
  });
}

/**
 * تسجيل دفعة سداد لمورد (تُخصم من إجمالي المتبقي للمورد)
 */
async function addSupplierPayment({ supplierId, supplierName, amount, date, notes }) {
  const paid = Math.abs(Number(amount) || 0);
  if (paid <= 0) throw new Error('يرجى إدخال مبلغ سداد صحيح');
  return addToStore('purchases', {
    type: 'payment',
    invoiceNumber: `PAY-${Date.now().toString().slice(-6)}`,
    supplierId: Number(supplierId),
    supplierName: (supplierName || '').trim(),
    date: date || getLocalTodayDate(),
    items: [],
    totalAmount: 0,
    paidAmount: paid,
    remainingAmount: -paid,
    notes: (notes || 'سداد دفعة للمورد').trim(),
    createdAt: new Date().toISOString(),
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

  return new Promise((resolve, reject) => {
    const tx = db.transaction(['purchases', 'inventory'], 'readwrite');
    const purStore = tx.objectStore('purchases');
    const invStore = tx.objectStore('inventory');

    const record = {
      type: 'sale_to_supplier',
      invoiceNumber: (sale.invoiceNumber || `SUP-SLS-${Date.now().toString().slice(-5)}`).trim(),
      supplierId,
      supplierName: (sale.supplierName || '').trim(),
      warehouseId,
      warehouseName: (sale.warehouseName || '').trim(),
      date: sale.date || getLocalTodayDate(),
      items,
      totalAmount,
      paidAmount,
      remainingAmount: -creditDeduction,
      notes: (sale.notes || 'بيع / مرتجع بضاعة للمورد').trim(),
      createdAt: new Date().toISOString(),
    };

    const purReq = purStore.add(record);
    let createdId = null;
    purReq.onsuccess = () => {
      createdId = purReq.result;
    };

    // خصم الكمية المباعة/المرتجعة للمورد من المخزن المحدد
    for (const item of items) {
      const qty = Number(item.qty) || 0;
      if (item.inventoryId && warehouseId && qty > 0) {
        const invReq = invStore.get(Number(item.inventoryId));
        invReq.onsuccess = () => {
          const inv = invReq.result;
          if (inv) {
            const stockMap = { ...(inv.stockByWarehouse || {}) };
            const current = Number(stockMap[warehouseId]) || 0;
            stockMap[warehouseId] = Math.max(0, current - qty);
            invStore.put({
              ...inv,
              stockByWarehouse: stockMap,
              updatedAt: new Date().toISOString(),
            });
          }
        };
      }
    }

    tx.oncomplete = () => resolve({ id: createdId, ...record });
    tx.onerror = (e) => reject(e.target.error);
  });
}

async function deletePurchaseRecord(id) {
  return deleteFromStore('purchases', id);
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
// المبيعات النقدية المباشرة (Cash Sales)
// --------------------------------------------------------------------------

async function getAllCashSales() {
  const list = await getAllFromStore('cashSales');
  return list.sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
}

async function addCashSale(sale) {
  const db = await openDatabase();
  const items = Array.isArray(sale.items) ? sale.items : [];
  const totalAmount = items.reduce((sum, it) => sum + ((Number(it.qty) || 1) * (Number(it.unitPrice) || 0)), 0);
  const totalCost = items.reduce((sum, it) => sum + ((Number(it.qty) || 1) * (Number(it.costPrice) || 0)), 0);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(['cashSales', 'inventory'], 'readwrite');
    const saleStore = tx.objectStore('cashSales');
    const invStore = tx.objectStore('inventory');

    const record = {
      invoiceNumber: (sale.invoiceNumber || `SLS-${Date.now().toString().slice(-6)}`).trim(),
      customerName: (sale.customerName || 'عميل نقدي').trim(),
      warehouseId: sale.warehouseId ? Number(sale.warehouseId) : null,
      warehouseName: (sale.warehouseName || '').trim(),
      date: sale.date || getLocalTodayDate(),
      items,
      totalAmount,
      totalCost,
      notes: (sale.notes || '').trim(),
      createdAt: new Date().toISOString(),
    };

    const req = saleStore.add(record);
    let createdId = null;
    req.onsuccess = () => {
      createdId = req.result;
    };

    // خصم الكميات من المخزن المحدد
    for (const item of items) {
      const qty = Number(item.qty) || 1;
      const whId = item.warehouseId || sale.warehouseId;
      if (item.inventoryId && whId && qty > 0) {
        const invReq = invStore.get(Number(item.inventoryId));
        invReq.onsuccess = () => {
          const inv = invReq.result;
          if (inv) {
            const stockMap = { ...(inv.stockByWarehouse || {}) };
            const current = Number(stockMap[whId]) || 0;
            stockMap[whId] = Math.max(0, current - qty);
            invStore.put({ ...inv, stockByWarehouse: stockMap, updatedAt: new Date().toISOString() });
          }
        };
      }
    }

    tx.oncomplete = () => resolve({ id: createdId, ...record });
    tx.onerror = (e) => reject(e.target.error);
  });
}

async function deleteCashSale(id) {
  return deleteFromStore('cashSales', id);
}

// --------------------------------------------------------------------------
// المصروفات اليومية والإيرادات الأخرى (Expenses & Other Revenues)
// --------------------------------------------------------------------------

async function getAllFinancialEntries() {
  const list = await getAllFromStore('financialEntries');
  return list.sort((a, b) => (b.date || b.createdAt || '').localeCompare(a.date || a.createdAt || ''));
}

async function addFinancialEntry({ entryType, title, amount, category, date, notes }) {
  return addToStore('financialEntries', {
    entryType: entryType === 'revenue' ? 'revenue' : 'expense',
    title: (title || '').trim(),
    amount: Math.abs(Number(amount) || 0),
    category: (category || (entryType === 'revenue' ? 'إيرادات أخرى' : 'مصروفات يومية')).trim(),
    date: date || getLocalTodayDate(),
    notes: (notes || '').trim(),
    createdAt: new Date().toISOString(),
  });
}

async function deleteFinancialEntry(id) {
  return deleteFromStore('financialEntries', id);
}

// --------------------------------------------------------------------------
// إحصائيات وحسابات النظام والأرباح (Calculations, Dashboard & Profit Reports)
// --------------------------------------------------------------------------

async function getCustomerTotalDebt(customerId) {
  const products = await getProductsByCustomer(customerId);
  return products.reduce((sum, p) => sum + (Number(p.price) || 0), 0);
}

async function getDashboardStats() {
  const [customers, products, cashSales, inventory, warehouses, purchases] = await Promise.all([
    getAllCustomers(),
    getAllProducts(),
    getAllCashSales(),
    getAllInventory(),
    getAllWarehouses(),
    getAllPurchases(),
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
    cashSalesTotal += Number(s.totalAmount) || 0;
    cashSalesCost += Number(s.totalCost) || 0;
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
      shekekSalesCost += Number(p.costTotal) || 0;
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

  await addToStore('purchases', {
    type: 'invoice',
    invoiceNumber: 'PUR-1001',
    supplierId: sup1.id,
    supplierName: sup1.name,
    warehouseId: subWhId,
    warehouseName: warehouses[1] ? warehouses[1].name : 'المخزن',
    date: `${curMonth}-03`,
    items: [
      { inventoryId: createdInv[0].id, name: createdInv[0].name, qty: 4, unitCost: 3200, unitSell: 4200 },
      { inventoryId: createdInv[3].id, name: createdInv[3].name, qty: 2, unitCost: 5100, unitSell: 6800 },
    ],
    totalAmount: 23000,
    paidAmount: 15000,
    remainingAmount: 8000,
    notes: 'توريد بضاعة للمخزن',
    createdAt: new Date().toISOString(),
  });

  // 4. مبيعات نقدية ومصروفات وإيرادات نموذجية
  await addToStore('cashSales', {
    invoiceNumber: 'SLS-2001',
    customerName: 'عميل نقدي - طريق السويس',
    warehouseId: mainWhId,
    warehouseName: warehouses[0] ? warehouses[0].name : 'المحل الرئيسي',
    date: `${curMonth}-06`,
    items: [
      { inventoryId: createdInv[2].id, name: createdInv[2].name, qty: 2, unitPrice: 1800, costPrice: 1300 },
      { inventoryId: createdInv[7].id, name: createdInv[7].name, qty: 2, unitPrice: 2150, costPrice: 1650 },
    ],
    totalAmount: 7900,
    totalCost: 5900,
    notes: 'بيع نقدي من المحل الرئيسي',
    createdAt: new Date().toISOString(),
  });

  await addToStore('cashSales', {
    invoiceNumber: 'SLS-1988',
    customerName: 'عميل نقدي - ورشة السلام',
    warehouseId: mainWhId,
    warehouseName: warehouses[0] ? warehouses[0].name : 'المحل الرئيسي',
    date: `${prevMonth}-19`,
    items: [
      { inventoryId: createdInv[0].id, name: createdInv[0].name, qty: 2, unitPrice: 4200, costPrice: 3200 },
    ],
    totalAmount: 8400,
    totalCost: 6400,
    notes: 'مبيعات الشهر السابق',
    createdAt: new Date().toISOString(),
  });

  await addFinancialEntry({
    entryType: 'expense',
    title: 'إيجار المحل والمخزن',
    amount: 4500,
    category: 'إيجارات',
    date: `${curMonth}-01`,
    notes: 'إيجار شهري',
  });
  await addFinancialEntry({
    entryType: 'expense',
    title: 'كهرباء ونثريات وتشغيل',
    amount: 1200,
    category: 'فواتير وتشغيل',
    date: `${curMonth}-08`,
    notes: '',
  });
  await addFinancialEntry({
    entryType: 'expense',
    title: 'إيجار ومصروفات الشهر السابق',
    amount: 5200,
    category: 'إيجارات',
    date: `${prevMonth}-02`,
    notes: '',
  });
  await addFinancialEntry({
    entryType: 'revenue',
    title: 'عمولة تركيب وتوصيل قطع غيار',
    amount: 1600,
    category: 'خدمات وعمولات',
    date: `${curMonth}-11`,
    notes: '',
  });
  await addFinancialEntry({
    entryType: 'revenue',
    title: 'بيع خردة وقطع مستبدلة',
    amount: 950,
    category: 'إيرادات متنوعة',
    date: `${prevMonth}-21`,
    notes: '',
  });

  return true;
}
