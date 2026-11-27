// Run with: node test_finance_core.js
const assert = require('node:assert/strict');
const store = new Map();
global.localStorage = {
  getItem: key => store.has(key) ? store.get(key) : null,
  setItem: (key, value) => store.set(key, String(value))
};
require('./app/src/main/assets/finance-core.js');
const C = globalThis.FinanceCore;

for (const jalali of ['1405/09/06', '1403/01/01', '1402/12/29', '1399/12/30', '1404/01/01']) {
  const iso = C.parseJalaliDate(jalali);
  assert.equal(C.toLatinDigits(C.displayDate(iso)), jalali);
}
assert.throws(() => C.parseJalaliDate('1402/12/30'));

C.setInitialBalance('۱٬۰۰۰٬۰۰۰');
const loanId = C.insert('loans', {
  name: 'وام آزمایشی', lender: 'بانک', date_received: '2026-11-01', principal: 120000,
  annual_rate: 0, installments_total: 3, installment_amount: 40000, due_day: 10, note: ''
});
C.insert('incomes', { date: '2026-11-27', source: 'حقوق', description: '', amount: 500000,
  method: 'انتقال بانکی', status: 'دریافت‌شده', note: '' });
C.insert('incomes', { date: '2026-11-27', source: 'پاداش', description: '', amount: 200000,
  method: 'انتقال بانکی', status: 'در انتظار دریافت', note: '' });
C.insert('expenses', { date: '2026-11-27', category: 'باشگاه و ورزش', description: '', amount: 50000,
  expense_type: 'ثابت', method: 'کارت', necessary: 'بله', note: '' });
C.insert('payments', { date: '2026-11-27', loan_id: loanId, installment_number: 1,
  installment_amount: 40000, fee: 1000, description: '' });
C.insert('occasions', { date: '2026-11-27', occasion: 'تولد', recipient: 'دوست', description: 'هدیه',
  budget: 20000, actual: 25000, status: 'پرداخت‌شده', note: '' });
C.insert('investments', { date: '2026-11-27', operation: 'خرید / واریز', asset: 'طلا', units: 1,
  unit_price: 100000, amount: 100000, fee: 500, note: '' });

const totals = C.totalInRange();
assert.equal(totals.balance, 1283500); // Same desktop accounting test case.
const loan = C.loanSummary()[0];
assert.equal(loan.remaining, 2);
assert.equal(loan.planned, 80000);

const backup = C.exportBackupObject();
assert.deepEqual(Object.keys(backup.tables).sort(), ['expenses','incomes','investments','loans','occasions','payments']);
C.importBackupObject(JSON.parse(JSON.stringify(backup)));
assert.equal(C.getRows('incomes').length, 2);
assert.equal(C.getRows('payments').length, 1);
assert.equal(C.totalInRange().balance, 1283500);

console.log('PASS: Jalali calendar, desktop-equivalent balance, loan accounting, and backup/restore.');
