(function () {
  'use strict';
  const C = window.FinanceCore;
  const $ = id => document.getElementById(id);
  const TITLES = {
    dashboard: ['داشبورد مالی', 'نمای کلی درآمد، هزینه‌ها و وضعیت نقدینگی شما'],
    incomes: ['درآمدها', 'ثبت، جست‌وجو و مدیریت درآمدهای ماهانه'],
    expenses: ['هزینه‌ها', 'مدیریت مخارج ثابت، متغیر و روزمره'],
    loans: ['اقساط و وام‌ها', 'مدیریت بدهی‌ها و اقساط باقی‌مانده'],
    payments: ['پرداخت اقساط', 'ثبت پرداخت واقعی اقساط و کارمزدها'],
    occasions: ['مناسبت‌ها و هدایا', 'برنامه‌ریزی و ثبت هزینه مناسبت‌ها'],
    investments: ['سرمایه‌گذاری', 'ثبت خرید، فروش و سود سرمایه‌گذاری'],
    monthly: ['گزارش ماهانه', 'گزارش درآمد، هزینه و جریان نقدی بر اساس ماه شمسی'],
    settings: ['تنظیمات و پشتیبان‌گیری', 'مدیریت موجودی اولیه و نگهداری امن اطلاعات']
  };
  let currentView = 'dashboard';
  let searchQuery = '';
  let toastTimer = null;

  const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const money = C.money;
  const fa = C.faDigits;
  const dateParts = () => C.toLatinDigits(C.jalaliToday()).split('/').map(Number);
  const formatValue = (key, value) => {
    if (key === 'date' || key === 'date_received') return C.displayDate(value);
    if (['amount','principal','installment_amount','actual','budget','planned','paid_amount','fee','total','cash_flow','unit_price'].includes(key)) return money(value);
    if (['installments_total','installment_number','remaining','paid','due_day'].includes(key)) return fa(value ?? 0);
    if (key === 'loan_id') return escapeHtml(C.loanName(value));
    if (value === null || value === undefined || value === '') return '—';
    return escapeHtml(value);
  };

  function showToast(message, isError) {
    const el = $('toast');
    el.textContent = message;
    el.className = 'toast show' + (isError ? ' error' : '');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = 'toast'; }, 2600);
  }
  function setHeader(key) {
    const details = TITLES[key] || TITLES.dashboard;
    $('pageTitle').textContent = details[0];
    $('pageSubtitle').textContent = details[1];
    $('headerDate').textContent = C.jalaliToday().replace(/[0-9]/g, d => fa(d));
  }
  function navigate(key) {
    if (!TITLES[key]) return;
    currentView = key;
    searchQuery = '';
    $('moreHost').innerHTML = '';
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.toggle('active', btn.dataset.nav === key || (btn.dataset.nav === 'more' && !['dashboard','incomes','expenses','loans'].includes(key))));
    setHeader(key);
    renderView();
    window.scrollTo({top: 0, behavior: 'smooth'});
  }
  function emptyState(title) {
    return `<div class="empty"><div class="empty-icon">◇</div>${escapeHtml(title)}<br><span class="muted">برای شروع، مورد جدید ثبت کن.</span></div>`;
  }

  function renderDashboard() {
    const [year, month] = dateParts();
    const all = C.totalInRange();
    const monthly = C.monthSummary(year, month);
    const loans = C.loanSummary();
    const planned = loans.reduce((sum, row) => sum + Number(row.planned || 0), 0);
    const cards = [
      ['مانده نقدی فعلی', `${money(all.balance)} تومان`, 'بر اساس تراکنش‌های ثبت‌شده', 'var(--primary-soft)', 'var(--primary)'],
      ['درآمد دریافت‌شده این ماه', `${money(monthly.income)} تومان`, 'فقط دریافتی‌های قطعی', 'var(--green-soft)', 'var(--green)'],
      ['هزینه‌های این ماه', `${money(monthly.expense + monthly.gifts)} تومان`, 'هزینه‌ها به‌علاوه هدایا', 'var(--red-soft)', 'var(--red)'],
      ['مانده اقساط برنامه‌ریزی‌شده', `${money(planned)} تومان`, 'اقساط باقی‌مانده وام‌ها', 'var(--amber-soft)', 'var(--amber)']
    ];
    const metrics = cards.map(([label,value,caption,tint,color]) => `<div class="card metric" style="--tint:${tint}"><div class="metric-label">${label}</div><div class="metric-value" style="color:${color}">${value}</div><div class="metric-caption">${caption}</div></div>`).join('');
    const flow = [
      ['درآمد کل تا امروز', all.income, 'text-green'],
      ['هزینه‌های عمومی', -all.expense, 'text-red'],
      ['مناسبت‌ها و هدایا', -all.gifts, 'text-red'],
      ['پرداخت اقساط', -all.payments, 'text-red'],
      ['جریان نقدی سرمایه‌گذاری', all.investments, 'text-blue']
    ].map(([label,value,cls]) => `<div class="flow-row"><span class="flow-label">${label}</span><strong class="flow-value ${cls}">${money(value)} تومان</strong></div>`).join('');

    const [start,end] = C.monthRangeJalali(year, month);
    const categoryTotals = {};
    C.getRows('expenses').filter(row => row.date >= start && row.date < end).forEach(row => {
      const category = row.category || 'بدون دسته';
      categoryTotals[category] = (categoryTotals[category] || 0) + Number(row.amount || 0);
    });
    const categories = Object.entries(categoryTotals).sort((a,b) => b[1]-a[1]).slice(0,7);
    const max = Math.max(1, ...categories.map(x => x[1]));
    const chart = categories.length ? categories.map(([name,value]) => `<div class="bar-row"><span>${escapeHtml(name)}</span><div class="bar-track"><div class="bar-fill" style="width:${Math.max(2,value/max*100)}%"></div></div><span class="bar-amount">${money(value)}</span></div>`).join('') : `<div class="empty">هنوز هزینه‌ای برای این ماه ثبت نشده است.</div>`;

    $('mainContent').innerHTML = `
      <div class="grid">${metrics}</div>
      <section class="card section-card"><div class="section-title"><h2>خلاصه جریان نقدی</h2><small>از ابتدای ثبت اطلاعات تا امروز</small></div>${flow}<p class="field-hint" style="line-height:2;margin:12px 0 0">مانده نقدی از موجودی اولیه، درآمدهای دریافت‌شده، هزینه‌ها، هدایا و پرداخت اقساط محاسبه می‌شود. خرید سرمایه‌گذاری خروج وجه و فروش یا سود، ورود وجه محسوب می‌شود.</p></section>
      <section class="card section-card"><div class="section-title"><h2>ترکیب مخارج ماه جاری</h2><small>${C.MONTHS[month-1]} ${fa(year)}</small></div>${chart}</section>
      <div class="footer-note">اطلاعات به‌صورت محلی روی همین گوشی ذخیره می‌شود.</div>`;
  }

  function getRowTitle(table, row) {
    switch (table) {
      case 'incomes': return row.source || row.description || 'درآمد بدون عنوان';
      case 'expenses': return row.description || row.category || 'هزینه';
      case 'loans': return row.name || 'وام';
      case 'payments': return row.loan_name || C.loanName(row.loan_id);
      case 'occasions': return row.occasion || row.description || 'مناسبت';
      case 'investments': return row.asset || 'سرمایه‌گذاری';
      default: return 'رکورد';
    }
  }
  function getRowAmount(table,row) {
    if (table === 'incomes') return `${money(row.amount)} تومان`;
    if (table === 'expenses') return `${money(row.amount)} تومان`;
    if (table === 'loans') return `${money(row.planned)} تومان مانده اقساط`;
    if (table === 'payments') return `${money(row.total)} تومان`;
    if (table === 'occasions') return `${money(row.actual || row.budget)} تومان`;
    if (table === 'investments') return `${money(row.amount)} تومان`;
    return '';
  }
  function getRowDate(table,row) {
    return C.displayDate(row.date || row.date_received);
  }
  function getRowSub(table,row) {
    const parts = [];
    if (table === 'incomes') parts.push(row.description, row.method);
    if (table === 'expenses') parts.push(row.category, row.expense_type, row.method);
    if (table === 'loans') parts.push(row.lender, `${fa(row.paid || 0)} قسط پرداخت‌شده از ${fa(row.installments_total || 0)}`);
    if (table === 'payments') parts.push(`قسط شماره ${fa(row.installment_number || '—')}`, row.description);
    if (table === 'occasions') parts.push(row.recipient, row.description);
    if (table === 'investments') parts.push(row.operation, row.units ? `${fa(row.units)} واحد` : '');
    return parts.filter(Boolean).map(escapeHtml).join(' • ');
  }
  function getTags(table,row) {
    const tags = [];
    if (table === 'incomes') tags.push([row.status, row.status === 'دریافت‌شده' ? 'green' : 'amber']);
    if (table === 'expenses') tags.push([row.necessary === 'بله' ? 'ضروری' : 'غیرضروری', row.necessary === 'بله' ? 'green' : 'amber'], [row.expense_type, '']);
    if (table === 'loans') tags.push([row.status, row.status === 'تسویه‌شده' ? 'green' : 'amber'], [`${fa(row.remaining)} قسط باقی‌مانده`, '']);
    if (table === 'occasions') tags.push([row.status, row.status === 'پرداخت‌شده' ? 'green' : 'amber']);
    if (table === 'investments') tags.push([row.operation, '']);
    return tags.map(([label,cls]) => `<span class="tag ${cls}">${escapeHtml(label || '—')}</span>`).join('');
  }
  function renderTable(table) {
    const config = C.TABLES[table];
    const rows = C.rowsFor(table, searchQuery);
    const cards = rows.map(row => {
      const title = escapeHtml(getRowTitle(table,row));
      const amount = escapeHtml(getRowAmount(table,row));
      const sub = getRowSub(table,row);
      const tags = getTags(table,row);
      const progress = table === 'loans' ? `<div class="loan-progress"><span style="width:${row.installments_total ? Math.min(100, row.paid/row.installments_total*100) : 0}%"></span></div>` : '';
      return `<article class="card record">
        <div class="record-top"><div class="record-title">${title}</div><div class="record-date">${escapeHtml(getRowDate(table,row))}</div></div>
        ${sub ? `<div class="record-sub">${sub}</div>` : ''}
        <div class="record-amount">${amount}</div>${tags ? `<div class="record-tags">${tags}</div>` : ''}${progress}
        <div class="record-actions"><button class="btn btn-soft" data-action="edit" data-table="${table}" data-id="${row.id}">ویرایش</button><button class="btn btn-danger" data-action="delete" data-table="${table}" data-id="${row.id}">حذف</button></div>
      </article>`;
    }).join('');
    $('mainContent').innerHTML = `
      <div class="toolbar"><input class="search" id="searchInput" type="search" placeholder="جست‌وجو در ${config.title} ..." value="${escapeHtml(searchQuery)}"><button class="btn btn-primary" data-action="add" data-table="${table}">＋ ثبت</button></div>
      <div class="record-list">${cards || emptyState(rows.length ? '' : (searchQuery ? 'موردی مطابق جست‌وجو پیدا نشد.' : `هنوز موردی در بخش ${config.title} ثبت نشده است.`))}</div>
      <div class="footer-note">برای ویرایش یا حذف هر مورد از دکمه‌های همان کارت استفاده کن.</div>`;
    $('searchInput').addEventListener('input', event => { searchQuery = event.target.value; renderTable(table); const el=$('searchInput'); el.focus(); el.setSelectionRange(searchQuery.length,searchQuery.length); });
  }

  function renderMonthly() {
    const [year] = dateParts();
    let totals = {income:0,expense:0,gifts:0,payments:0,investments:0,net:0};
    const rows = C.MONTHS.map((name,index) => {
      const v = C.monthSummary(year,index+1);
      const net = v.income - v.expense - v.gifts - v.payments + v.investments;
      Object.keys(v).filter(k => k !== 'balance').forEach(k => totals[k] += v[k]);
      totals.net += net;
      return `<article class="card report-row"><div class="report-head"><span>${name}</span><span class="${net >= 0 ? 'text-green' : 'text-red'}">${net < 0 ? '−' : '+'}${money(Math.abs(net))} تومان</span></div><div class="report-grid">
        <div class="report-cell"><small>درآمد</small><strong class="text-green">${money(v.income)}</strong></div>
        <div class="report-cell"><small>هزینه‌های عمومی</small><strong class="text-red">${money(v.expense)}</strong></div>
        <div class="report-cell"><small>هدایا</small><strong>${money(v.gifts)}</strong></div>
        <div class="report-cell"><small>پرداخت اقساط</small><strong>${money(v.payments)}</strong></div>
        <div class="report-cell" style="grid-column:1/-1"><small>جریان نقدی سرمایه‌گذاری</small><strong>${money(v.investments)}</strong></div>
      </div></article>`;
    }).join('');
    $('mainContent').innerHTML = `<section class="card section-card" style="margin-top:0;margin-bottom:12px"><div class="section-title"><h2>گزارش سال ${fa(year)}</h2><small>واحد: تومان</small></div><div class="report-grid">
      <div class="report-cell"><small>جمع درآمد</small><strong class="text-green">${money(totals.income)}</strong></div><div class="report-cell"><small>جمع هزینه عمومی</small><strong class="text-red">${money(totals.expense)}</strong></div>
      <div class="report-cell"><small>جمع هدایا</small><strong>${money(totals.gifts)}</strong></div><div class="report-cell"><small>جمع اقساط</small><strong>${money(totals.payments)}</strong></div>
      <div class="report-cell"><small>جریان سرمایه‌گذاری</small><strong>${money(totals.investments)}</strong></div><div class="report-cell"><small>تغییر خالص نقد</small><strong class="${totals.net>=0?'text-green':'text-red'}">${money(totals.net)}</strong></div>
    </div></section>${rows}<p class="field-hint" style="line-height:2">تغییر خالص نقد = درآمد − هزینه‌ها − هدایا − اقساط + جریان نقدی سرمایه‌گذاری</p>`;
  }

  function renderSettings() {
    $('mainContent').innerHTML = `
      <section class="card settings-card"><h2>موجودی اولیه</h2><p>موجودی نقد و حساب‌های بانکی در ابتدای دوره ثبت اطلاعات را وارد کن. این مبلغ پایه محاسبه مانده فعلی است.</p>
        <div class="field"><label for="initialBalance">موجودی اولیه (تومان)</label><input id="initialBalance" inputmode="decimal" type="text" value="${escapeHtml(C.state.settings.initial_balance || '0')}"></div>
        <button class="btn btn-primary btn-block" id="saveInitial">ذخیره موجودی اولیه</button>
      </section>
      <section class="card settings-card"><h2>پشتیبان‌گیری و بازیابی</h2><p>فایل پشتیبان شامل همه درآمدها، هزینه‌ها، وام‌ها، پرداخت‌ها، مناسبت‌ها، سرمایه‌گذاری‌ها و موجودی اولیه است. قالب فایل با نسخه ویندوزی سازگار است.</p>
        <button class="btn btn-primary btn-block" id="exportBackup">⬇ تهیه فایل پشتیبان</button>
        <button class="btn btn-outline btn-block" id="importBackup" style="margin-top:9px">⬆ بازیابی فایل پشتیبان</button>
        <p style="margin-top:12px">توجه: بازیابی، اطلاعات فعلی گوشی را با اطلاعات فایل پشتیبان جایگزین می‌کند.</p>
      </section>
      <section class="card settings-card"><h2>ذخیره‌سازی اطلاعات</h2><p>اطلاعات به‌صورت آفلاین و در حافظه داخلی برنامه روی همین گوشی نگهداری می‌شوند. با بستن برنامه یا خاموش‌کردن گوشی پاک نمی‌شوند. حذف داده‌های برنامه یا حذف کامل آن می‌تواند اطلاعات را پاک کند؛ بنابراین نسخه پشتیبان تهیه کن.</p><p>برای انتقال داده بین نسخه ویندوز و اندروید، از یک نسخه پشتیبان JSON استفاده کن. همگام‌سازی خودکار بین دو دستگاه انجام نمی‌شود.</p></section>
      <div class="footer-note">مدیریت حسابداری شخصی • نسخه اندروید ۱.۰.۰</div>`;
    $('saveInitial').addEventListener('click', () => {
      try { C.setInitialBalance($('initialBalance').value); showToast('موجودی اولیه ذخیره شد.'); }
      catch (error) { showToast(error.message, true); }
    });
    $('exportBackup').addEventListener('click', exportBackup);
    $('importBackup').addEventListener('click', importBackup);
  }

  function renderView() {
    if (currentView === 'dashboard') return renderDashboard();
    if (currentView === 'monthly') return renderMonthly();
    if (currentView === 'settings') return renderSettings();
    return renderTable(currentView);
  }

  function renderMoreMenu() {
    const items = [
      ['payments','پرداخت اقساط','⇢'],['occasions','مناسبت‌ها و هدایا','◇'],['investments','سرمایه‌گذاری','◈'],
      ['monthly','گزارش ماهانه','▤'],['settings','تنظیمات و پشتیبان‌گیری','⚙']
    ];
    $('moreHost').innerHTML = `<div class="more-backdrop" id="moreBackdrop"><div class="more-menu"><div class="section-title"><h2>بخش‌های دیگر برنامه</h2><button class="btn btn-outline" id="closeMore">بستن</button></div><div class="more-grid">${items.map(([key,label,icon])=>`<button class="more-item" data-more="${key}"><span>${icon}</span>${label}</button>`).join('')}</div></div></div>`;
    $('moreBackdrop').addEventListener('click', e => { if (e.target.id === 'moreBackdrop') $('moreHost').innerHTML=''; });
    $('closeMore').addEventListener('click', () => $('moreHost').innerHTML='');
    document.querySelectorAll('[data-more]').forEach(btn => btn.addEventListener('click', () => navigate(btn.dataset.more)));
  }

  function fieldHTML(table, field, existing) {
    const [key,label,kind] = field;
    let value = existing?.[key] ?? '';
    if ((key === 'date' || key === 'date_received') && !value && (key === 'date' || !existing)) value = C.jalaliToday();
    else if (key === 'date' || key === 'date_received') value = value ? C.displayDate(value) : '';
    if (kind.startsWith('choice:')) {
      const options = kind.slice(7).split('|');
      return `<div class="field"><label for="field_${key}">${label}</label><select id="field_${key}">${options.map(option => `<option value="${escapeHtml(option)}" ${String(value)===option?'selected':''}>${escapeHtml(option)}</option>`).join('')}</select></div>`;
    }
    if (kind === 'loan') {
      const loans = C.getRows('loans');
      return `<div class="field"><label for="field_${key}">${label}</label><select id="field_${key}"><option value="">انتخاب وام</option>${loans.map(loan => `<option value="${loan.id}" ${Number(value)===Number(loan.id)?'selected':''}>${escapeHtml(loan.name)}${loan.lender?' - '+escapeHtml(loan.lender):''}</option>`).join('')}</select></div>`;
    }
    const isNumeric = ['money','number','integer'].includes(kind);
    const inputType = 'text';
    const inputMode = isNumeric ? ' inputmode="decimal"' : '';
    const hint = (key === 'date' || key === 'date_received') ? '<div class="field-hint">نمونه: ۱۴۰۵/۰۹/۰۶</div>' : '';
    return `<div class="field"><label for="field_${key}">${label}</label><input id="field_${key}" type="${inputType}"${inputMode} value="${escapeHtml(value)}" autocomplete="off">${hint}</div>`;
  }

  function openForm(table, record) {
    const config = C.TABLES[table];
    if (!config) return;
    if (table === 'payments' && C.getRows('loans').length === 0) { showToast('ابتدا در بخش اقساط و وام‌ها یک وام ثبت کن.', true); return; }
    const fields = config.columns.map(field => fieldHTML(table, field, record)).join('');
    $('modalHost').innerHTML = `<div class="modal-backdrop" id="formBackdrop"><form class="modal" id="recordForm"><div class="modal-handle"></div><h2 class="modal-title">${record ? 'ویرایش ' : 'ثبت '} ${config.title}</h2><div class="modal-sub">همه مبالغ به تومان هستند؛ تاریخ‌ها را شمسی وارد کن.</div>${fields}<div class="modal-actions"><button type="button" class="btn btn-outline" id="cancelForm">انصراف</button><button type="submit" class="btn btn-primary">ذخیره اطلاعات</button></div></form></div>`;
    $('formBackdrop').addEventListener('click', event => { if (event.target.id === 'formBackdrop') closeModal(); });
    $('cancelForm').addEventListener('click', closeModal);
    $('recordForm').addEventListener('submit', event => {
      event.preventDefault();
      try {
        const values = {};
        for (const [key,label,kind] of config.columns) {
          const raw = $('field_' + key)?.value ?? '';
          if (kind === 'date') {
            if (!raw.trim()) throw new Error(`فیلد «${label}» را وارد کن.`);
            values[key] = C.parseJalaliDate(raw);
          }
          else if (kind === 'loan') values[key] = raw ? Number(raw) : null;
          else if (['money','number','integer'].includes(kind)) {
            const numericValue = raw.trim() ? C.parseNumber(raw) : 0;
            if (numericValue < 0) throw new Error(`مقدار «${label}» نمی‌تواند منفی باشد.`);
            values[key] = kind === 'integer' ? Math.trunc(numericValue) : numericValue;
          }
          else values[key] = raw.trim();
        }
        validateRecord(table, values);
        if (record) C.update(table, record.id, values); else C.insert(table, values);
        closeModal();
        showToast(record ? 'اطلاعات ویرایش شد.' : 'اطلاعات با موفقیت ثبت شد.');
        renderView();
      } catch (error) { showToast(error.message || 'ثبت اطلاعات ناموفق بود.', true); }
    });
  }
  function validateRecord(table, v) {
    if (table === 'loans' && !v.name) throw new Error('نام وام یا تعهد را وارد کن.');
    if (table === 'incomes' && v.amount <= 0) throw new Error('مبلغ درآمد باید بیشتر از صفر باشد.');
    if (table === 'expenses' && v.amount <= 0) throw new Error('مبلغ هزینه باید بیشتر از صفر باشد.');
    if (table === 'payments' && (!v.loan_id || v.installment_amount + v.fee <= 0)) throw new Error('وام و مبلغ پرداخت را مشخص کن.');
    if (table === 'occasions' && v.status === 'پرداخت‌شده' && v.actual <= 0) throw new Error('برای مناسبت پرداخت‌شده، مبلغ واقعی را وارد کن.');
    if (table === 'investments' && v.amount <= 0) throw new Error('مبلغ معامله باید بیشتر از صفر باشد.');
  }
  function closeModal() { $('modalHost').innerHTML = ''; }

  function handleMainClick(event) {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const action = button.dataset.action;
    const table = button.dataset.table;
    const id = Number(button.dataset.id);
    if (action === 'add') openForm(table, null);
    if (action === 'edit') {
      const record = C.getRows(table).find(row => Number(row.id) === id);
      if (record) openForm(table, record);
    }
    if (action === 'delete') {
      if (!confirm('این رکورد حذف شود؟ این کار قابل بازگشت نیست.')) return;
      try { C.remove(table,id); showToast('رکورد حذف شد.'); renderView(); }
      catch (error) { showToast(error.message,true); }
    }
  }

  function exportBackup() {
    const backup = JSON.stringify(C.exportBackupObject(), null, 2);
    if (window.AndroidBridge && typeof window.AndroidBridge.exportBackup === 'function') {
      window.AndroidBridge.exportBackup(backup);
      return;
    }
    const blob = new Blob([backup], {type:'application/json;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'پشتیبان_حسابداری_شخصی.json'; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function importBackup() {
    if (window.AndroidBridge && typeof window.AndroidBridge.importBackup === 'function') {
      window.AndroidBridge.importBackup();
      return;
    }
    const input = document.createElement('input'); input.type='file'; input.accept='.json,application/json';
    input.onchange = () => { const file=input.files?.[0]; if (!file) return; const reader=new FileReader(); reader.onload=()=>window.receiveBackup(String(reader.result)); reader.readAsText(file,'UTF-8'); };
    input.click();
  }
  window.receiveBackup = function (jsonText) {
    try {
      const data = typeof jsonText === 'string' ? JSON.parse(jsonText) : jsonText;
      if (!confirm('بازیابی، اطلاعات فعلی برنامه را با محتوای فایل پشتیبان جایگزین می‌کند. ادامه می‌دهی؟')) return;
      C.importBackupObject(data);
      showToast('اطلاعات با موفقیت بازیابی شد.');
      navigate('dashboard');
    } catch (error) { showToast(error.message || 'بازیابی فایل ناموفق بود.', true); }
  };

  window.closeModalOrGoHome = function () {
    if ($('modalHost').innerHTML) { closeModal(); return true; }
    if ($('moreHost').innerHTML) { $('moreHost').innerHTML=''; return true; }
    if (currentView !== 'dashboard') { navigate('dashboard'); return true; }
    return false;
  };

  document.querySelectorAll('.nav-btn').forEach(btn => btn.addEventListener('click', () => {
    const key = btn.dataset.nav;
    if (key === 'more') renderMoreMenu(); else navigate(key);
  }));
  $('mainContent').addEventListener('click', handleMainClick);
  setHeader('dashboard');
  renderView();
})();
