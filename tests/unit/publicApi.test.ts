import { describe, expect, it } from 'vitest';
import { CORE_API_VERSION, processDocumentCore } from '../../src/core/publicApi';

describe('public core contract', () => {
  it('normalizes and formats a document without React or browser state', () => {
    const result = processDocumentCore(
      [
        ' 关于开展检查工作的通知。 ',
        '各部门:',
        '三、 总体要求',
        '(二) 工作安排',
        '9、具体措施',
        '中国石化测试单位',
        '2026-08-23',
      ].join('\n'),
      { docType: '通知', rulesPreset: 'qsh' },
    );

    expect(result.apiVersion).toBe(CORE_API_VERSION);
    expect(result.structure.title).toBe('关于开展检查工作的通知');
    expect(result.structure.salutation).toBe('各部门：');
    expect(result.structure.body.map(block => block.text)).toEqual([
      '一、总体要求',
      '（一）工作安排',
      '1．具体措施。',
    ]);
    expect(result.structure.signoff?.date).toBe('2026年8月23日');
    expect(result.validation.every(item => item.passed)).toBe(true);
  });
});
