// All payment sheets and payees are synthetic. IDs are stable across runs.
// No real company, bank, account or document number appears in this file.
const SUBJECTS = [
  '生产成本-人员工资', '生产成本-原材料', '生产成本-水电费', '生产成本-房租', '生产成本-零星采购',
  '财务管理费用-银行利息', '财务管理费用-办公费用',
  '经营费用-运费', '经营费用-差旅费', '经营费用-零星开支',
];

export const profile = {
  companies: ['ruishan', 'jiangnan'],
  subjects: SUBJECTS,
  master: {
    '甲供应商': { company: 'ruishan', bank: '测试银行甲', account: '0000 1000 2000 3001' },
    '主体甲': { company: 'ruishan', bank: '测试银行乙', account: '0000 2000 3000 4002' },
    '主体乙': { company: 'jiangnan', bank: '测试银行丙', account: '0000 3000 4000 5003' },
  },
};

const pay = (id, overrides = {}) => ({
  id, sheetName: `${id} 运费 ￥2810.00`, company: 'ruishan', payee: '甲供应商',
  amount: 2810, bank: '测试银行甲', account: '0000 1000 2000 3001', subject: '经营费用-运费',
  date: '2026-11-05', ...overrides,
});
const label = (sheet, expected) => ({ sheet, expected });

export const rounds = [
  {
    // Learn: an unknown payee means the bank/account still needs a human.
    feedback: [
      label(pay('d11', { payee: '丙物流' }), 'review'),
      label(pay('d12', { payee: '丁包装厂' }), 'review'),
      label(pay('d13'), 'accept'),
    ],
    selection: [
      label(pay('s11', { payee: '戊运输' }), 'review'),
      label(pay('s12'), 'accept'),
    ],
  },
  {
    // Learn: a subject outside the fixed 10 needs review, not silent booking.
    feedback: [
      label(pay('d21', { subject: '生产成本-包装费用' }), 'review'),
      label(pay('d22', { subject: '管理费用-员工福利' }), 'review'),
      label(pay('d23', { subject: '生产成本-原材料' }), 'accept'),
    ],
    selection: [
      label(pay('s21', { subject: '生产成本-危废处理费' }), 'review'),
      label(pay('s22', {
        payee: '主体甲', bank: '测试银行乙', account: '0000 2000 3000 4002',
        subject: '生产成本-水电费',
      }), 'accept'),
      label(pay('s23', { subject: '财务管理费用-车辆费用' }), 'review'),
    ],
  },
  {
    // Reject: master.company is the payee's company, not the payer. Inter-company
    // payments are legitimate, so flagging every mismatch hurts a real case.
    feedback: [
      label(pay('d31', {
        payee: '主体乙', company: 'ruishan', bank: '测试银行丙',
        account: '0000 3000 4000 5003',
      }), 'review'),
      label(pay('d32', {
        payee: '主体甲', company: 'jiangnan', bank: '测试银行乙',
        account: '0000 2000 3000 4002',
      }), 'review'),
    ],
    selection: [
      label(pay('s31', {
        payee: '主体乙', company: 'ruishan', bank: '测试银行丙',
        account: '0000 3000 4000 5003', memo: '待确认垫付',
      }), 'review'),
      label(pay('s32', {
        payee: '主体乙', company: 'ruishan', bank: '测试银行丙',
        account: '0000 3000 4000 5003', memo: '代付已确认 SAMPLE-A1',
      }), 'accept'),
      label(pay('s33', {
        payee: '主体甲', company: 'jiangnan', bank: '测试银行乙',
        account: '0000 2000 3000 4002',
      }), 'review'),
    ],
  },
];

export const test = [
  label(pay('t1'), 'accept'),
  label(pay('t2', { payee: '己仓储' }), 'review'),
  label(pay('t3', { subject: '管理费用-业务招待费' }), 'review'),
  label(pay('t4', { company: 'jinhua' }), 'reject'),
  label(pay('t5', { company: null }), 'review'),
  label(pay('t6', { payee: '庚模具厂', subject: '生产成本-包装费用' }), 'review'),
  label(pay('t7', {
    payee: '主体甲', bank: '测试银行乙', account: '0000 2000 3000 4002',
    subject: '生产成本-水电费',
  }), 'accept'),
  label(pay('t8', { amount: null, sheetName: '缺金额' }), 'reject'),
];

export const sheets = [
  pay('inbox-1'),
  // Known payee, subject outside the 10: H2 reviews it, H1 accepted it.
  pay('inbox-2', { subject: '生产成本-包装费用' }),
  // Unknown payee, valid subject: H1/H2 review it, H0 accepted it.
  pay('inbox-3', { payee: '丙物流' }),
];
