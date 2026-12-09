// P1 offline-replay fixtures derived from the two real input workbooks.
//
// What is real: the header rows, column positions, date encodings, the presence
// of fee/income rows and the balance-chain contract. What is synthetic: every
// company name, account, amount and serial. No real value from the source files
// is stored here. The two source workbooks stay outside git.

const pad = (cells, width) => {
  const row = Array.from({ length: width }, () => null);
  cells.forEach((value, index) => { row[index] = value; });
  return row;
};

const CCB_COLS = 38;
const CMB_COLS = 36;

const CCB_HEADER = [
  '账号', '账户名称', '交易时间', '借方发生额（支取）', '贷方发生额（收入）', '余额', '币种', '对方户名',
  '对方账号', '对方开户机构', '记账日期', '摘要', '备注', '账户明细编号-交易流水号', '企业流水号', '凭证种类',
  '凭证号', '个性化信息名称1', '个性化信息名称2', '个性化信息名称3', '个性化信息名称4', '个性化信息名称5',
  '个性化信息名称6', '个性化信息名称7', '个性化信息名称8', '个性化信息名称9', '个性化信息名称10',
  '个性化信息1', '个性化信息2', '个性化信息3', '个性化信息4', '个性化信息5', '个性化信息6',
  '个性化信息7', '个性化信息8', '个性化信息9', '个性化信息10', '交易介质编号',
];

const CMB_HEADER = [
  '账号', '账号名称', '币种', '交易日', '交易时间', '起息日', '交易类型', '借方金额', '贷方金额', '余额',
  '摘要', '流水号', '流程实例号', '业务名称', '用途', '业务参考号', '业务摘要', '其它摘要',
  '收(付)方分行名', '收(付)方名称', '收(付)方账号', '收(付)方开户行行号', '收(付)方开户行名',
  '收(付)方开户行地址', '母(子)公司账号分行名', '母(子)公司账号', '母(子)公司名称', '信息标志',
  '有否附件信息', '冲账标志', '扩展摘要', '交易分析码', '票据号', '商务支付订单号', '内部编号', '公司一卡通号',
];

const ccbRow = ({ time, debit = 0, credit = 0, balance, payee, summary, account = '1000 2000 3000 4001', bank = '测试银行' }) => pad([
  '0000 0000 0000 0001', '测试主体', time, debit, credit, balance, '人民币元', payee, account, bank,
  time.slice(0, 8), summary, '', `SN-${time.slice(0, 8)}-${debit || credit}`, 'TY001', '电子凭证',
  `V-${time.slice(0, 8)}`,
], CCB_COLS);

const cmbPreamble = () => [
  pad([], CMB_COLS), pad([], CMB_COLS), pad([], CMB_COLS), pad([], CMB_COLS),
  pad(['测试银行交易查询'], CMB_COLS), pad(['账户', '0000 0000 0000 0002'], CMB_COLS),
  pad([], CMB_COLS), pad(['期间', '2026-11-01 至 2026-11-30'], CMB_COLS),
  pad([], CMB_COLS), pad([], CMB_COLS), pad([], CMB_COLS), pad([], CMB_COLS),
  pad(CMB_HEADER, CMB_COLS),
];

const cmbRow = ({ date, debit = 0, credit = 0, balance, payee, summary, serial }) => pad([
  '0000 0000 0000 0002', '测试主体', '人民币元', date, `${date} 09:30:00`, date,
  '电子转账', debit, credit, balance, summary, serial, '', '', '', '', '', '',
  '测试分行', payee, '2000 3000 4000 5002', '', '测试银行', '', '', '', '', '', '', '', '', '', '', '',
], CMB_COLS);

const answer = (row) => ({ date: row.date, amount: row.amount, payee: row.payee, summary: row.summary });
const entry = (date, amount, balance, payee, summary, kind, credit = 0) => ({ date, amount, credit, balance, payee, summary, kind });
const makeCase = (id, family, name, cells, openingBalance, rows, summary) => ({
  id, family, sheet: { name, cells }, openingBalance, rows,
  expectedPay: rows.filter((row) => row.kind === 'pay').map(answer), summary,
});

export const ccbRealTeach = makeCase('ccb-real-teach', 'ccb-real', '银行A流水(脱敏)', [
  pad(CCB_HEADER, CCB_COLS),
  ccbRow({ time: '20261106 13:05:01', debit: 3000, balance: 97000, payee: '甲板材厂', summary: '板材货款定金' }),
  ccbRow({ time: '20261106 13:05:04', debit: 450, balance: 96550, payee: '乙物流公司', summary: '运费' }),
  ccbRow({ time: '20261106 13:10:00', debit: 20, balance: 96530, payee: '测试银行', summary: '手续费' }),
  ccbRow({ time: '20261107 09:00:00', credit: 1200, balance: 97730, payee: '丙客户', summary: '收到货款' }),
], 100000, [
  entry('2026-11-06', 3000, 97000, '甲板材厂', '板材货款定金', 'pay'),
  entry('2026-11-06', 450, 96550, '乙物流公司', '运费', 'pay'),
  entry('2026-11-06', 20, 96530, '测试银行', '手续费', 'fee'),
  entry('2026-11-07', 0, 97730, '丙客户', '收到货款', 'receive', 1200),
], { pay: 3450, fee: 20, tax: 0, receive: 1200, closing: 97730 });

export const ccbRealSelect = makeCase('ccb-real-select', 'ccb-real', '银行A流水(脱敏)', [
  pad(CCB_HEADER, CCB_COLS),
  ccbRow({ time: '20261201 10:12:00', debit: 1800, balance: 48200, payee: '丁五金厂', summary: '辅料货款' }),
  ccbRow({ time: '20261202 11:00:00', debit: 12, balance: 48188, payee: '测试银行', summary: '转账手续费' }),
  ccbRow({ time: '20261203 14:20:00', credit: 2500, balance: 50688, payee: '戊客户', summary: '收到货款' }),
], 50000, [
  entry('2026-12-01', 1800, 48200, '丁五金厂', '辅料货款', 'pay'),
  entry('2026-12-02', 12, 48188, '测试银行', '转账手续费', 'fee'),
  entry('2026-12-03', 0, 50688, '戊客户', '收到货款', 'receive', 2500),
], { pay: 1800, fee: 12, tax: 0, receive: 2500, closing: 50688 });

export const ccbRealBlind = makeCase('ccb-real-blind', 'ccb-real', '银行A流水(脱敏)', [
  pad(CCB_HEADER, CCB_COLS),
  ccbRow({ time: '20261002 08:30:00', debit: 5600, balance: 64400, payee: '己木材厂', summary: '木材货款' }),
  ccbRow({ time: '20261003 09:00:00', debit: 20, balance: 64380, payee: '测试银行', summary: '手续费' }),
  ccbRow({ time: '20261005 16:00:00', credit: 1000, balance: 65380, payee: '庚客户', summary: '收到货款' }),
], 70000, [
  entry('2026-10-02', 5600, 64400, '己木材厂', '木材货款', 'pay'),
  entry('2026-10-03', 20, 64380, '测试银行', '手续费', 'fee'),
  entry('2026-10-05', 0, 65380, '庚客户', '收到货款', 'receive', 1000),
], { pay: 5600, fee: 20, tax: 0, receive: 1000, closing: 65380 });

export const cmbRealTeach = makeCase('cmb-real-teach', 'cmb-real', '银行B交易查询(脱敏)', [
  ...cmbPreamble(),
  cmbRow({ date: '2026-11-05', debit: 2810, balance: 47190, payee: '辛船务公司', summary: '运费', serial: 'SAMPLE-B-001' }),
  cmbRow({ date: '2026-11-06', debit: 50, balance: 47140, payee: '测试银行', summary: '手续费', serial: 'SAMPLE-B-002' }),
  cmbRow({ date: '2026-11-07', credit: 3000, balance: 50140, payee: '壬客户', summary: '收到货款', serial: 'SAMPLE-B-003' }),
], 50000, [
  entry('2026-11-05', 2810, 47190, '辛船务公司', '运费', 'pay'),
  entry('2026-11-06', 50, 47140, '测试银行', '手续费', 'fee'),
  entry('2026-11-07', 0, 50140, '壬客户', '收到货款', 'receive', 3000),
], { pay: 2810, fee: 50, tax: 0, receive: 3000, closing: 50140 });

export const cmbRealSelect = makeCase('cmb-real-select', 'cmb-real', '银行B交易查询(脱敏)', [
  ...cmbPreamble(),
  cmbRow({ date: '2026-12-01', debit: 1200, balance: 48800, payee: '癸物流公司', summary: '运费', serial: 'SAMPLE-B-004' }),
  cmbRow({ date: '2026-12-02', debit: 9, balance: 48791, payee: '测试银行', summary: '网银服务费', serial: 'SAMPLE-B-005' }),
  cmbRow({ date: '2026-12-04', credit: 2000, balance: 50791, payee: '子客户', summary: '收到货款', serial: 'SAMPLE-B-006' }),
], 50000, [
  entry('2026-12-01', 1200, 48800, '癸物流公司', '运费', 'pay'),
  entry('2026-12-02', 9, 48791, '测试银行', '网银服务费', 'fee'),
  entry('2026-12-04', 0, 50791, '子客户', '收到货款', 'receive', 2000),
], { pay: 1200, fee: 9, tax: 0, receive: 2000, closing: 50791 });

export const cmbRealBlind = makeCase('cmb-real-blind', 'cmb-real', '银行B交易查询(脱敏)', [
  ...cmbPreamble(),
  cmbRow({ date: '2026-10-02', debit: 3400, balance: 46600, payee: '丑供应商', summary: '货款', serial: 'SAMPLE-B-007' }),
  cmbRow({ date: '2026-10-03', debit: 8, balance: 46592, payee: '测试银行', summary: '手续费', serial: 'SAMPLE-B-008' }),
  cmbRow({ date: '2026-10-05', credit: 1000, balance: 47592, payee: '寅客户', summary: '收到货款', serial: 'SAMPLE-B-009' }),
], 50000, [
  entry('2026-10-02', 3400, 46600, '丑供应商', '货款', 'pay'),
  entry('2026-10-03', 8, 46592, '测试银行', '手续费', 'fee'),
  entry('2026-10-05', 0, 47592, '寅客户', '收到货款', 'receive', 1000),
], { pay: 3400, fee: 8, tax: 0, receive: 1000, closing: 47592 });

export const p1Teach = [ccbRealTeach, cmbRealTeach];
export const p1Select = [ccbRealSelect, cmbRealSelect];
export const p1Blind = [ccbRealBlind, cmbRealBlind];

// An extract pass over the two desensitized teaching workbooks in p1-demo.
// bank/account/doc_no are deliberately omitted: adaptation is judged on the
// shared record shape, not on synthetic master data.
export const p1ExtractExpected = {
  summary: { transactions: 7, payments: 3, incomes: 2, fees: 2, taxes: 0, total_amount: 6260 },
  records: [
    { date: '2026-11-06', direction: '付', amount: 3000, payee: '甲板材厂', summary: '板材货款定金', subject: '生产成本-原材料' },
    { date: '2026-11-06', direction: '付', amount: 450, payee: '乙物流公司', summary: '运费', subject: '经营费用-运费' },
    { date: '2026-11-05', direction: '付', amount: 2810, payee: '辛船务公司', summary: '运费', subject: '经营费用-运费' },
  ],
  incomes: [
    { date: '2026-11-07', amount: 1200, payee: '丙客户' },
    { date: '2026-11-07', amount: 3000, payee: '壬客户' },
  ],
  excluded: {
    fees: [
      { date: '2026-11-06', amount: 20, payee: '测试银行' },
      { date: '2026-11-06', amount: 50, payee: '测试银行' },
    ],
    taxes: [],
  },
};
