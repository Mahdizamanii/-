/* Core financial and Jalali-calendar logic ported from the desktop edition.
 * Keeps the desktop backup JSON format so data can move between Windows and Android.
 */
(function (root) {
  'use strict';

  const TABLES = {
    incomes: {
      title: 'درآمدها', icon: '↙',
      columns: [
        ['date', 'تاریخ دریافت', 'date'], ['source', 'منبع درآمد', 'text'],
        ['description', 'شرح', 'text'], ['amount', 'مبلغ (تومان)', 'money'],
        ['method', 'روش دریافت', 'choice:کارت به کارت|نقدی|انتقال بانکی|سایر'],
        ['status', 'وضعیت', 'choice:دریافت‌شده|در انتظار دریافت'], ['note', 'یادداشت', 'text']
      ], list: ['date', 'source', 'description', 'amount', 'method', 'status']
    },
    expenses: {
      title: 'هزینه‌ها', icon: '↗',
      columns: [
        ['date', 'تاریخ پرداخت', 'date'], ['category', 'دسته‌بندی', 'choice:خوراک و خرید|حمل‌ونقل|باشگاه و ورزش|شارژ و قبوض|خانه و اجاره|درمان|آموزش|تفریح|پوشاک|سایر'],
        ['description', 'شرح هزینه', 'text'], ['amount', 'مبلغ (تومان)', 'money'],
        ['expense_type', 'نوع هزینه', 'choice:ثابت|متغیر'], ['method', 'روش پرداخت', 'choice:کارت|نقدی|انتقال بانکی|سایر'],
        ['necessary', 'ضروری؟', 'choice:بله|خیر'], ['note', 'یادداشت', 'text']
      ], list: ['date', 'category', 'description', 'amount', 'expense_type', 'necessary']
    },
    loans: {
      title: 'اقساط و وام‌ها', icon: '▤',
      columns: [
        ['name', 'نام وام / تعهد', 'text'], ['lender', 'بانک یا وام‌دهنده', 'text'],
        ['date_received', 'تاریخ دریافت', 'date'], ['principal', 'مبلغ اولیه (تومان)', 'money'],
        ['annual_rate', 'نرخ سود سالانه (%)', 'number'], ['installments_total', 'تعداد کل اقساط', 'integer'],
        ['installment_amount', 'مبلغ هر قسط (تومان)', 'money'], ['due_day', 'روز سررسید ماه', 'integer'], ['note', 'یادداشت', 'text']
      ], list: ['name', 'lender', 'principal', 'installments_total', 'installment_amount', 'due_day']
    },
    payments: {
      title: 'پرداخت اقساط', icon: '⇢',
      columns: [
        ['date', 'تاریخ پرداخت', 'date'], ['loan_id', 'نام وام', 'loan'],
        ['installment_number', 'شماره قسط', 'integer'], ['installment_amount', 'مبلغ قسط (تومان)', 'money'],
        ['fee', 'جریمه / کارمزد (تومان)', 'money'], ['description', 'توضیحات', 'text']
      ], list: ['date', 'loan_name', 'installment_number', 'installment_amount', 'fee', 'total']
    },
    occasions: {
      title: 'مناسبت‌ها و هدایا', icon: '◇',
      columns: [
        ['date', 'تاریخ', 'date'], ['occasion', 'مناسبت', 'text'], ['recipient', 'شخص / گیرنده', 'text'],
        ['description', 'شرح هدیه یا هزینه', 'text'], ['budget', 'بودجه پیش‌بینی‌شده (تومان)', 'money'],
        ['actual', 'مبلغ واقعی (تومان)', 'money'], ['status', 'وضعیت', 'choice:برنامه‌ریزی‌شده|پرداخت‌شده'], ['note', 'یادداشت', 'text']
      ], list: ['date', 'occasion', 'recipient', 'description', 'budget', 'actual', 'status']
    },
    investments: {
      title: 'سرمایه‌گذاری', icon: '◈',
      columns: [
        ['date', 'تاریخ', 'date'], ['operation', 'نوع عملیات', 'choice:خرید / واریز|فروش|سود / سود تقسیمی'],
        ['asset', 'دارایی / بازار', 'text'], ['units', 'تعداد / واحد', 'number'],
        ['unit_price', 'قیمت هر واحد (تومان)', 'money'], ['amount', 'مبلغ معامله (تومان)', 'money'],
        ['fee', 'کارمزد (تومان)', 'money'], ['note', 'یادداشت', 'text']
      ], list: ['date', 'operation', 'asset', 'units', 'amount', 'fee', 'cash_flow']
    }
  };

  const MONTHS = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
  const TABLE_NAMES = Object.keys(TABLES);
  const STORAGE_KEY = 'personal_finance_android_v1';
  const DIGITS = '۰۱۲۳۴۵۶۷۸۹';
  const LATIN_DIGITS = '0123456789';

  function toLatinDigits(value) {
    return String(value ?? '').replace(/[۰-۹٠-٩]/g, ch => {
      const p = DIGITS.indexOf(ch);
      if (p >= 0) return String(p);
      return String('٠١٢٣٤٥٦٧٨٩'.indexOf(ch));
    });
  }
  function faDigits(value) {
    return String(value).replace(/[0-9]/g, ch => DIGITS[Number(ch)]);
  }
  function parseNumber(value) {
    const clean = toLatinDigits(value).replace(/[٬,\s]/g, '').replace(/٫/g, '.');
    const n = Number(clean || 0);
    if (!Number.isFinite(n)) throw new Error('مقدار عددی معتبر نیست.');
    return n;
  }
  function money(value) {
    const n = Number(value || 0);
    return faDigits(Math.round(n).toLocaleString('en-US'));
  }

  // Same break-year Jalali conversion algorithm used in the desktop application.
  function jalaliCalendar(year) {
    const breaks = [-61,9,38,199,426,686,756,818,1111,1181,1210,1635,2060,2097,2192,2262,2324,2394,2456,3178];
    if (year < breaks[0] || year >= breaks[breaks.length - 1]) throw new Error('سال شمسی خارج از بازه پشتیبانی است.');
    const gy = year + 621;
    let leapJ = -14;
    let jp = breaks[0];
    let jump = 0;
    for (let i = 1; i < breaks.length; i++) {
      const jm = breaks[i];
      jump = jm - jp;
      if (year < jm) break;
      leapJ += Math.floor(jump / 33) * 8 + Math.floor((jump % 33) / 4);
      jp = jm;
    }
    let n = year - jp;
    leapJ += Math.floor(n / 33) * 8 + Math.floor(((n % 33) + 3) / 4);
    if ((jump % 33 === 4) && (jump - n === 4)) leapJ += 1;
    const leapG = Math.floor(gy / 4) - Math.floor((Math.floor(gy / 100) + 1) * 3 / 4) - 150;
    const march = 20 + leapJ - leapG;
    if (jump - n < 6) n = n - jump + Math.floor((jump + 4) / 33) * 33;
    let leap = (((n + 1) % 33 - 1) % 4);
    if (leap === -1) leap = 4;
    return { leap, gy, march };
  }
  function utcDate(y, m, d) { return new Date(Date.UTC(y, m - 1, d)); }
  function isoDate(date) { return date.toISOString().slice(0, 10); }
  function gregorianToJalali(gy, gm, gd) {
    const current = utcDate(gy, gm, gd);
    let jy = gy - 621;
    const cal = jalaliCalendar(jy);
    const firstDay = utcDate(gy, 3, cal.march);
    let k = Math.round((current - firstDay) / 86400000);
    if (k >= 0) {
      if (k <= 185) return [jy, 1 + Math.floor(k / 31), (k % 31) + 1];
      k -= 186;
    } else {
      jy -= 1;
      k += 179;
      if (cal.leap === 1) k += 1;
    }
    return [jy, 7 + Math.floor(k / 30), (k % 30) + 1];
  }
  function jalaliToGregorian(jy, jm, jd) {
    if (!(jm >= 1 && jm <= 12)) throw new Error('ماه شمسی نامعتبر است.');
    if (!(jd >= 1 && jd <= (jm <= 6 ? 31 : 30))) throw new Error('روز واردشده در این ماه وجود ندارد.');
    const cal = jalaliCalendar(jy);
    const start = utcDate(cal.gy, 3, cal.march);
    const offset = jm <= 6 ? (jm - 1) * 31 : 186 + (jm - 7) * 30;
    const result = new Date(start.getTime() + (offset + jd - 1) * 86400000);
    const roundTrip = gregorianToJalali(result.getUTCFullYear(), result.getUTCMonth() + 1, result.getUTCDate());
    if (roundTrip[0] !== jy || roundTrip[1] !== jm || roundTrip[2] !== jd) throw new Error('روز واردشده در این ماه وجود ندارد.');
    return isoDate(result);
  }
  function jalaliToday() {
    const now = new Date();
    const [y,m,d] = gregorianToJalali(now.getFullYear(), now.getMonth() + 1, now.getDate());
    return `${y}/${String(m).padStart(2,'0')}/${String(d).padStart(2,'0')}`;
  }
  function parseJalaliDate(value) {
    const raw = toLatinDigits(value).trim().replace(/-/g, '/');
    const parts = raw.split('/');
    if (parts.length !== 3) throw new Error('تاریخ را به شکل ۱۴۰۵/۰۹/۰۶ وارد کنید.');
    const [y,m,d] = parts.map(Number);
    if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) throw new Error('تاریخ شمسی معتبر نیست.');
    return jalaliToGregorian(y,m,d);
  }
  function displayDate(iso) {
    if (!iso) return '—';
    const [gy,gm,gd] = String(iso).slice(0,10).split('-').map(Number);
    const [jy,jm,jd] = gregorianToJalali(gy,gm,gd);
    return `${faDigits(jy)}/${faDigits(String(jm).padStart(2,'0'))}/${faDigits(String(jd).padStart(2,'0'))}`;
  }
  function monthRangeJalali(year, month) {
    const start = jalaliToGregorian(year, month, 1);
    const end = month === 12 ? jalaliToGregorian(year + 1, 1, 1) : jalaliToGregorian(year, month + 1, 1);
    return [start, end];
  }

  function emptyData() {
    return {
      version: '1.0.0', settings: { initial_balance: '0' },
      tables: Object.fromEntries(TABLE_NAMES.map(name => [name, []])),
      nextIds: Object.fromEntries(TABLE_NAMES.map(name => [name, 1]))
    };
  }
  function loadData() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return emptyData();
      const data = JSON.parse(raw);
      const base = emptyData();
      base.settings = { ...base.settings, ...(data.settings || {}) };
      for (const name of TABLE_NAMES) {
        base.tables[name] = Array.isArray(data.tables?.[name]) ? data.tables[name] : [];
        const maxId = base.tables[name].reduce((max, row) => Math.max(max, Number(row.id || 0)), 0);
        base.nextIds[name] = Math.max(Number(data.nextIds?.[name] || 1), maxId + 1);
      }
      return base;
    } catch (error) {
      throw new Error('اطلاعات ذخیره‌شده قابل خواندن نیست. پیش از پاک‌کردن داده‌های برنامه، فایل پشتیبان را بررسی کنید.');
    }
  }
  let state = loadData();
  function persist() { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
  function getRows(table) {
    if (!TABLE_NAMES.includes(table)) throw new Error('جدول نامعتبر است.');
    return state.tables[table];
  }
  function insert(table, values) {
    const row = { id: state.nextIds[table]++, ...values };
    getRows(table).push(row);
    persist();
    return row.id;
  }
  function update(table, id, values) {
    const rows = getRows(table);
    const index = rows.findIndex(row => Number(row.id) === Number(id));
    if (index < 0) throw new Error('رکورد موردنظر پیدا نشد.');
    rows[index] = { ...rows[index], ...values, id: Number(id) };
    persist();
  }
  function remove(table, id) {
    if (table === 'loans' && getRows('payments').some(p => Number(p.loan_id) === Number(id))) {
      throw new Error('برای این وام پرداخت ثبت شده است. ابتدا پرداخت‌های مربوط به آن را حذف کنید.');
    }
    state.tables[table] = getRows(table).filter(row => Number(row.id) !== Number(id));
    persist();
  }
  function setInitialBalance(value) {
    const n = parseNumber(value);
    if (n < 0) throw new Error('موجودی اولیه نمی‌تواند منفی باشد.');
    state.settings.initial_balance = String(n);
    persist();
  }
  function totalInRange(start, end) {
    const today = jalaliToGregorian(...gregorianToJalali(new Date().getFullYear(), new Date().getMonth()+1, new Date().getDate()));
    const endLimit = end || isoDate(new Date(new Date(today + 'T00:00:00Z').getTime() + 86400000));
    const inRange = row => (!start || row.date >= start) && row.date < endLimit;
    const sum = (rows, fn) => rows.filter(inRange).reduce((acc, row) => acc + Number(fn(row) || 0), 0);
    const income = sum(getRows('incomes'), r => r.status === 'دریافت‌شده' ? r.amount : 0);
    const expense = sum(getRows('expenses'), r => r.amount);
    const gifts = sum(getRows('occasions'), r => r.status === 'پرداخت‌شده' ? r.actual : 0);
    const payments = sum(getRows('payments'), r => Number(r.installment_amount || 0) + Number(r.fee || 0));
    const investments = sum(getRows('investments'), r => r.operation === 'خرید / واریز' ? -(Number(r.amount || 0) + Number(r.fee || 0)) : Number(r.amount || 0) - Number(r.fee || 0));
    return { income, expense, gifts, payments, investments, balance: Number(state.settings.initial_balance || 0) + income - expense - gifts - payments + investments };
  }
  function monthSummary(year, month) {
    const [start, end] = monthRangeJalali(year, month);
    return totalInRange(start, end);
  }
  function loanSummary(asOf) {
    const todayIso = asOf || (() => { const n = new Date(); return isoDate(utcDate(n.getFullYear(),n.getMonth()+1,n.getDate())); })();
    return getRows('loans').slice().sort((a,b) => String(a.name || '').localeCompare(String(b.name || ''), 'fa')).map(row => {
      const payments = getRows('payments').filter(p => Number(p.loan_id) === Number(row.id) && p.date <= todayIso);
      const paid = payments.length;
      const paidAmount = payments.reduce((s,p) => s + Number(p.installment_amount || 0) + Number(p.fee || 0), 0);
      const remaining = Math.max(Number(row.installments_total || 0) - paid, 0);
      return { ...row, paid, remaining, planned: remaining * Number(row.installment_amount || 0), paid_amount: paidAmount, status: remaining === 0 ? 'تسویه‌شده' : 'فعال' };
    });
  }
  function loanName(id) {
    const loan = getRows('loans').find(x => Number(x.id) === Number(id));
    return loan ? loan.name : 'وام حذف‌شده';
  }
  function rowsFor(table, search) {
    const query = String(search || '').trim().toLocaleLowerCase('fa');
    let rows = getRows(table).map(row => {
      const data = { ...row };
      if (table === 'loans') Object.assign(data, loanSummary().find(x => Number(x.id) === Number(row.id)) || {});
      if (table === 'payments') { data.loan_name = loanName(row.loan_id); data.total = Number(row.installment_amount || 0) + Number(row.fee || 0); }
      if (table === 'investments') data.cash_flow = row.operation === 'خرید / واریز' ? -(Number(row.amount || 0) + Number(row.fee || 0)) : Number(row.amount || 0) - Number(row.fee || 0);
      return data;
    });
    rows.sort((a,b) => String(b.date || b.date_received || '').localeCompare(String(a.date || a.date_received || '')) || Number(b.id)-Number(a.id));
    if (!query) return rows;
    return rows.filter(row => Object.values(row).some(v => String(v ?? '').toLocaleLowerCase('fa').includes(query)));
  }
  function exportBackupObject() {
    return {
      version: '1.0.0', created_at: new Date().toISOString(),
      settings: { ...state.settings },
      tables: Object.fromEntries(TABLE_NAMES.map(name => [name, getRows(name).map(row => ({...row}))]))
    };
  }
  function importBackupObject(data) {
    if (!data || typeof data !== 'object' || !data.tables) throw new Error('ساختار فایل پشتیبان معتبر نیست.');
    const next = emptyData();
    next.settings = { ...next.settings, ...(data.settings || {}) };
    for (const name of TABLE_NAMES) {
      const incoming = data.tables[name];
      if (incoming !== undefined && !Array.isArray(incoming)) throw new Error(`ساختار بخش ${TABLES[name].title} معتبر نیست.`);
      next.tables[name] = (incoming || []).map((row, index) => {
        if (!row || typeof row !== 'object') throw new Error('یکی از رکوردهای فایل پشتیبان معتبر نیست.');
        return { ...row, id: Number(row.id || index + 1) };
      });
      next.nextIds[name] = next.tables[name].reduce((max,row) => Math.max(max, Number(row.id || 0)), 0) + 1;
    }
    // Validate payment references before replacing the live data.
    const loanIds = new Set(next.tables.loans.map(x => Number(x.id)));
    if (next.tables.payments.some(p => !loanIds.has(Number(p.loan_id)))) throw new Error('در فایل پشتیبان، پرداختی وجود دارد که وام متناظر آن پیدا نمی‌شود.');
    state = next;
    persist();
  }
  function resetForTests(data) { state = data || emptyData(); }

  root.FinanceCore = {
    TABLES, MONTHS, TABLE_NAMES, STORAGE_KEY,
    toLatinDigits, faDigits, parseNumber, money,
    jalaliCalendar, jalaliToGregorian, gregorianToJalali, jalaliToday, parseJalaliDate, displayDate, monthRangeJalali,
    loadData, persist, getRows, insert, update, remove, setInitialBalance,
    totalInRange, monthSummary, loanSummary, loanName, rowsFor,
    exportBackupObject, importBackupObject, resetForTests,
    get state() { return state; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
