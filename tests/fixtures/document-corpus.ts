import type { BlockType, DocType, MetadataForm } from '../../src/types/document';

// Synthetic documents only. Names, units and contact details are invented.
export const emptyMetadata: MetadataForm = {
  fileNumber: '', salutation: '', signoffOrg: '', signoffDate: '', cc: '',
  meetingNumber: '', drafter: '', dept: '', phone: '', deptReviewer: '',
  officeReviewer: '', approver: '',
};

interface DocumentFixture {
  name: string;
  docType: DocType;
  text: string;
  expected: {
    title: string;
    body: { type: BlockType; text: string }[];
    salutation?: string;
    signoff?: { organization: string; date: string };
    attachments?: string[];
    cc?: string[];
  };
}

export const documentCorpus: DocumentFixture[] = [
  {
    name: '通知及五级标题、附件和抄送',
    docType: '通知',
    text: [
      ' 关于 合成演练(试行)的通知。 ',
      '各虚拟部门:',
      '三、 演练安排',
      '(二)职责分工',
      '７、 检查记录',
      '(9)完成复核',
      '③保留带圈序号',
      '请于周五完成演练,提交记录。',
      '五、结果反馈',
      '（六）反馈渠道',
      '8.通过系统v2',
      '（8）保留问号？',
      '附件：《检查清单》',
      '2.签收单',
      '抄送：虚拟总部；演练小组',
      '示例演练办公室',
      '2026-08-03',
    ].join('\r\n'),
    expected: {
      title: '关于合成演练（试行）的通知',
      salutation: '各虚拟部门：',
      body: [
        { type: 'h1', text: '一、演练安排' },
        { type: 'h2', text: '（一）职责分工' },
        { type: 'h3', text: '1．检查记录。' },
        { type: 'h4', text: '（1）完成复核。' },
        { type: 'h5', text: '③保留带圈序号' },
        { type: 'body', text: '请于周五完成演练，提交记录。' },
        { type: 'h1', text: '二、结果反馈' },
        { type: 'h2', text: '（一）反馈渠道' },
        { type: 'h3', text: '1．通过系统v2' },
        { type: 'h4', text: '（1）保留问号？' },
        { type: 'attachment', text: '附件：《检查清单》' },
        { type: 'attachment', text: '2.签收单' },
      ],
      signoff: { organization: '示例演练办公室', date: '2026年8月3日' },
      attachments: ['检查清单', '签收单'],
      cc: ['虚拟总部', '演练小组'],
    },
  },
  {
    name: '报告及无主送机关',
    docType: '报告',
    text: [
      '合成项目阶段进展报告',
      '二、完成情况',
      '（三）样例数据',
      '2.记录已复核。',
      '本报告包含示例数据，不对应实际业务。',
      '示例项目组',
      '2026年09月06日',
    ].join('\n\n'),
    expected: {
      title: '合成项目阶段进展报告',
      body: [
        { type: 'h1', text: '一、完成情况' },
        { type: 'h2', text: '（一）样例数据' },
        { type: 'h3', text: '1．记录已复核。' },
        { type: 'body', text: '本报告包含示例数据，不对应实际业务。' },
      ],
      signoff: { organization: '示例项目组', date: '2026年9月6日' },
    },
  },
  {
    name: '请示及抄报、单个附件',
    docType: '请示',
    text: [
      '关于开展模拟培训的请示！',
      '示例管理中心：',
      '四、培训建议',
      '建议使用合成案例开展培训。',
      '附件:培训安排',
      '示例培训组',
      '2026.10.02',
      '抄报:虚拟协调组',
    ].join('\n'),
    expected: {
      title: '关于开展模拟培训的请示',
      salutation: '示例管理中心：',
      body: [
        { type: 'h1', text: '一、培训建议' },
        { type: 'body', text: '建议使用合成案例开展培训。' },
        { type: 'attachment', text: '附件：培训安排' },
      ],
      signoff: { organization: '示例培训组', date: '2026年10月2日' },
      attachments: ['培训安排'],
      cc: ['虚拟协调组'],
    },
  },
  {
    name: '其他类型保留扁平内容与 Unicode',
    docType: '其他',
    text: [
      '自由记录𠮷与🧪',
      '三、混合内容',
      '接口 A&B <sample> 返回 e\u0301，编号Ω。',
      '示例记录人',
      '2026年11月1日',
    ].join('\n'),
    expected: {
      title: '',
      body: [
        { type: 'body', text: '自由记录𠮷与🧪' },
        { type: 'h1', text: '一、混合内容' },
        { type: 'body', text: '接口 A&B <sample> 返回 e\u0301，编号Ω。' },
        { type: 'body', text: '示例记录人' },
        { type: 'body', text: '2026年11月1日' },
      ],
    },
  },
];
