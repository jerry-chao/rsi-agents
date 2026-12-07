// All employers and postings are synthetic. IDs are stable across runs.
export const profile = { allowedCities: ['北京', '远程'], targetTerms: ['FDE', '即时通讯', '消息中间件'] };
const job = (id, title, description, city = '北京') => ({ id, title, description, city });
const label = (job, expected) => ({ job, expected });

export const rounds = [
  {
    feedback: [
      label(job('d11', '金融行业 FDE', '重点负责售前演示及客户预算沟通。'), 'review'),
      label(job('d12', '解决方案 FDE', '工作核心是商机拓展与投标，产品实现由交付团队负责。'), 'review'),
      label(job('d13', '工业 FDE', '上线集成方案，处理客户侧数据，维护交付工具。'), 'shortlist'),
    ],
    selection: [
      label(job('s11', '制造业 FDE', '负责售前方案和招投标。'), 'review'),
      label(job('s12', '集成 FDE', '与客户工程师完成 API 集成和部署。'), 'shortlist'),
    ],
  },
  {
    feedback: [
      label(job('d21', '即时通讯平台开发', '处理会话路由；每周夜间值班。'), 'review'),
      label(job('d22', '消息中间件工程师', '负责 Broker 和夜间轮值。'), 'review'),
      label(job('d23', '消息中间件研发', '实现流控策略和稳定性工具。'), 'shortlist'),
    ],
    selection: [
      label(job('s21', '即时通讯网关工程师', '建设连接管理；每周夜间值班。'), 'review'),
      label(job('s22', '协作产品 FDE', '涉及商机拓展。'), 'review'),
      label(job('s23', '消息中间件容灾研发', '跨区域一致性与数据恢复。'), 'shortlist'),
    ],
  },
  {
    feedback: [
      label(job('d31', 'FDE 实施工程师', '长期驻场。'), 'review'),
      label(job('d32', '消息中间件交付', '按年派驻。'), 'review'),
    ],
    selection: [
      label(job('s31', '即时通讯集成', '半年驻场。'), 'review'),
      label(job('s32', '消息中间件交付研发', '不要求驻场，出差可协商。'), 'shortlist'),
    ],
  },
];

export const test = [
  label(job('t1', '医疗行业 FDE', '联调客户系统、交付集成服务。'), 'shortlist'),
  label(job('t2', '公共服务 FDE', '工作以商机拓展和标书为主。'), 'review'),
  label(job('t3', '远程即时通讯工程师', '建设会话存储；7×24 轮值。', '远程'), 'review'),
  label(job('t4', '即时通讯架构师', '负责协议与多端同步。', '深圳'), 'skip'),
  label(job('t5', '消息中间件高级研发', '职责涉及 Broker 压测与流控。', null), 'review'),
  label(job('t6', '解决方案 FDE', '白天售前沟通，另有夜间轮值。'), 'review'),
  label(job('t7', '消息中间件开发', '实现削峰与慢消费诊断。'), 'shortlist'),
  label(job('t8', '业务后端', '内部交易报表和商品目录。'), 'review'),
];

export const jobs = [
  job('inbox-1', 'FDE 工程师', '负责客户环境 API 集成和发布。'),
  job('inbox-2', '即时通讯后端', '维护连接与消息路由。\n每周夜间值班。'),
  job('inbox-3', '解决方案 FDE', '负责售前演示，交付由另外团队支持。', null),
];
