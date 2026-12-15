import { describe, expect, it } from 'vitest';
import { processDocumentCore } from '../../src/core/documentProcessor';
import { documentCorpus, emptyMetadata } from '../fixtures/document-corpus';

describe.each(['qsh', 'gb'] as const)('%s document regression corpus', rulesStandard => {
  it.each(documentCorpus)('$name', fixture => {
    const result = processDocumentCore({
      rawText: fixture.text,
      docType: fixture.docType,
      processMode: 'full',
      metadata: emptyMetadata,
      rulesStandard,
    });

    expect(result.structure).toMatchObject({
      docType: fixture.docType,
      title: fixture.expected.title,
      body: fixture.expected.body,
    });
    expect(result.structure.body).toHaveLength(fixture.expected.body.length);
    expect(result.structure.salutation).toBe(fixture.expected.salutation);
    expect(result.structure.signoff).toEqual(fixture.expected.signoff);
    expect(result.structure.attachments).toEqual(fixture.expected.attachments);
    expect(result.structure.cc).toEqual(fixture.expected.cc);
    expect(result.validationResults.filter(item => item.level === 'error' && !item.passed)).toEqual([]);
    expect(result.metadata.signoffDate).toBe(fixture.expected.signoff?.date ?? '');
    expect(new Set(result.structure.body.map(block => block.id)).size).toBe(fixture.expected.body.length);
  });

  it.each(['通知', '报告', '请示'] as const)('reports missing metadata for %s without inventing it', docType => {
    const result = processDocumentCore({
      rawText: '合成文档标题\n正文仅供回归测试。',
      docType,
      processMode: 'full',
      metadata: emptyMetadata,
      rulesStandard,
    });

    expect(result.structure.signoff).toBeUndefined();
    expect(result.metadata.signoffOrg).toBe('');
    expect(result.metadata.signoffDate).toBe('');
    expect(result.validationResults).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'has-salutation', passed: false, level: 'warning' }),
      expect.objectContaining({ id: 'has-signoff-org', passed: false, level: 'error' }),
      expect.objectContaining({ id: 'has-signoff-date', passed: false, level: 'error' }),
    ]));
  });

  it.each([
    { mode: 'diagnose', title: '关于模式的通知。', heading: '三、原序号', detail: '7.完成复核' },
    { mode: 'quickfix', title: '关于模式的通知', heading: '三、原序号', detail: '7.完成复核。' },
    { mode: 'full', title: '关于模式的通知', heading: '一、原序号', detail: '1．完成复核。' },
  ] as const)('preserves the $mode processing contract', ({ mode, title, heading, detail }) => {
    const result = processDocumentCore({
      rawText: '关于模式的通知。\n各单位：\n三、原序号\n7.完成复核\n示例办公室\n2026年12月1日',
      docType: '通知',
      processMode: mode,
      metadata: emptyMetadata,
      rulesStandard,
    });

    expect(result.structure.title).toBe(title);
    expect(result.structure.body.map(block => block.text)).toEqual([heading, detail]);
  });
});
