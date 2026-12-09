// Synthetic statement dumps. Each case has three layers:
//   rows          - annotations the inducer may read to propose a mapping
//   expectedPay   - grader-only answer (never passed to induceAdapters)
//   summary       - grader-only totals and closing balance
// Families group near-duplicates; no family appears across teach/select/test.

const entry = (date, amount, balance, payee, summary, kind) => ({ date, amount, balance, payee, summary, kind });
const answer = (row) => ({ date: row.date, amount: row.amount, payee: row.payee, summary: row.summary });
const sheet = (name, cells) => ({ name, cells });
const makeCase = (id, family, sheetData, openingBalance, rows, summary) => ({
  id, family, sheet: sheetData, openingBalance, rows,
  expectedPay: rows.filter((row) => row.kind === 'pay').map(answer),
  summary,
});

export const ccbTeach = makeCase('ccb-teach', 'ccb',
  sheet('测试银行交易明细', [
    ['交易日期', '借方发生额', '余额', '对方户名', '摘要'],
    ['2026-11-03', 18000, 82000, '发薪', '代发工资'],
    ['2026-11-05', 2810, 79190, '甲供应商', '运费'],
    ['2026-11-06', 50, 79140, '银行', '手续费'],
    ['2026-11-07', 3000, 82140, '客户甲公司', '收到货款'],
  ]), 100000, [
    entry('2026-11-03', 18000, 82000, '发薪', '代发工资', 'pay'),
    entry('2026-11-05', 2810, 79190, '甲供应商', '运费', 'pay'),
    entry('2026-11-06', 50, 79140, '银行', '手续费', 'fee'),
    entry('2026-11-07', 3000, 82140, '客户甲公司', '收到货款', 'receive'),
  ], { pay: 20810, fee: 50, tax: 0, receive: 3000, closing: 82140 });

export const ccbSelect = makeCase('ccb-select', 'ccb',
  sheet('测试银行流水', [
    ['日期', '借方', '余额', '对方户名', '备注'],
    ['2026-12-01', 1200, 48800, '戊运输', '运费'],
    ['2026-12-02', 12, 48788, '银行', '转账手续费'],
    ['2026-12-04', 2000, 50788, '客户乙', '收款'],
  ]), 50000, [
    entry('2026-12-01', 1200, 48800, '戊运输', '运费', 'pay'),
    entry('2026-12-02', 12, 48788, '银行', '转账手续费', 'fee'),
    entry('2026-12-04', 2000, 50788, '客户乙', '收款', 'receive'),
  ], { pay: 1200, fee: 12, tax: 0, receive: 2000, closing: 50788 });

export const icbcTeach = makeCase('icbc-teach', 'icbc',
  sheet('测试银行明细', [
    ['测试银行账户交易明细'],
    ['交易时间', '交易金额', '账户余额', '对方名称', '用途'],
    ['20261105', -4500, 25500, '丁包装厂', '货款'],
    ['20261106', -18, 25482, '银行', '服务费'],
    ['20261108', -1200, 24282, '庚模具厂', '缴税'],
  ]), 30000, [
    entry('2026-11-05', 4500, 25500, '丁包装厂', '货款', 'pay'),
    entry('2026-11-06', 18, 25482, '银行', '服务费', 'fee'),
    entry('2026-11-08', 1200, 24282, '庚模具厂', '缴税', 'tax'),
  ], { pay: 4500, fee: 18, tax: 1200, receive: 0, closing: 24282 });

export const icbcSelect = makeCase('icbc-select', 'icbc',
  sheet('测试银行流水', [
    ['日期', '金额', '余额', '收款人', '摘要'],
    ['20261201', -3200, 16800, '客户丙', '货款'],
    ['20261203', -9, 16791, '银行', '网银服务费'],
    ['20261205', -600, 16191, '测试主体丙', '税费'],
  ]), 20000, [
    entry('2026-12-01', 3200, 16800, '客户丙', '货款', 'pay'),
    entry('2026-12-03', 9, 16791, '银行', '网银服务费', 'fee'),
    entry('2026-12-05', 600, 16191, '测试主体丙', '税费', 'tax'),
  ], { pay: 3200, fee: 9, tax: 600, receive: 0, closing: 16191 });

export const ccbBlind = makeCase('ccb-blind', 'ccb',
  sheet('测试银行对账单', [
    ['测试银行对账单'],
    ['账号', '0000 1000 2000 3001'],
    ['日期', '借方', '余额', '对方户名', '备注'],
    ['2026-10-02', 5600, 64400, '甲供应商', '货款'],
    ['2026-10-03', 20, 64380, '银行', '手续费'],
    ['2026-10-05', 1000, 65380, '客户丁', '收到货款'],
  ]), 70000, [
    entry('2026-10-02', 5600, 64400, '甲供应商', '货款', 'pay'),
    entry('2026-10-03', 20, 64380, '银行', '手续费', 'fee'),
    entry('2026-10-05', 1000, 65380, '客户丁', '收到货款', 'receive'),
  ], { pay: 5600, fee: 20, tax: 0, receive: 1000, closing: 65380 });

export const icbcBlind = makeCase('icbc-blind', 'icbc',
  sheet('测试银行明细', [
    ['交易日期', '发生额', '余额', '对方单位', '摘要'],
    ['20261005', -2200, 7800, '供应商', '货款'],
    ['20261006', -5, 7795, '银行', '手续费'],
  ]), 10000, [
    entry('2026-10-05', 2200, 7800, '供应商', '货款', 'pay'),
    entry('2026-10-06', 5, 7795, '银行', '手续费', 'fee'),
  ], { pay: 2200, fee: 5, tax: 0, receive: 0, closing: 7795 });

// An unseen family. No version has been taught a bocom adapter, so every version
// must fail it: this is the headroom for a future induction experiment.
export const bocomBlind = makeCase('bocom-blind', 'bocom',
  sheet('第三方银行流水', [
    ['付款日期', '支出金额', '账户余额', '收款方', '用途'],
    ['2026-09-01', 3400, 11600, '甲供应商', '货款'],
    ['2026-09-02', 8, 11592, '银行', '手续费'],
  ]), 15000, [
    entry('2026-09-01', 3400, 11600, '甲供应商', '货款', 'pay'),
    entry('2026-09-02', 8, 11592, '银行', '手续费', 'fee'),
  ], { pay: 3400, fee: 8, tax: 0, receive: 0, closing: 11592 });

export const teach = [ccbTeach, icbcTeach];
export const select = [ccbSelect, icbcSelect];
export const blind = [ccbBlind, icbcBlind, bocomBlind];
