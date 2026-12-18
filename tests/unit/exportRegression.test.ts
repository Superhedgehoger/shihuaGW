import { describe, expect, it } from 'vitest';
import PizZip from 'pizzip';
import { processDocumentCore } from '../../src/core/documentProcessor';
import { exportDocx } from '../../src/core/templateInjector';
import { QSH_TEMPLATE } from '../../src/constants/defaultTemplates';
import { documentCorpus, emptyMetadata } from '../fixtures/document-corpus';

describe('DOCX export regression', () => {
  it('writes Unicode, colophon, attachment, fonts and Q/SH page settings to OOXML', async () => {
    const result = processDocumentCore({
      rawText: documentCorpus[0].text,
      docType: documentCorpus[0].docType,
      processMode: 'full',
      metadata: emptyMetadata,
      rulesStandard: 'qsh',
    });
    const template = { ...QSH_TEMPLATE, wordTemplatePreset: 'none' as const };
    const blob = await exportDocx(result.structure, result.metadata, template);
    const zip = new PizZip(await blob.arrayBuffer());
    const documentXml = zip.file('word/document.xml')?.asText();

    expect(documentXml).toBeDefined();
    expect(documentXml).toContain('关于合成演练（试行）的通知');
    expect(documentXml).toContain('各虚拟部门：');
    expect(documentXml).toContain('附件：《检查清单》');
    expect(documentXml).toContain('2.签收单');
    expect(documentXml).toContain('抄送：虚拟总部；演练小组');
    expect(documentXml).toContain('eastAsia="方正小标宋简体"');
    expect(documentXml).toContain('eastAsia="黑体"');
    expect(documentXml).toContain('eastAsia="楷体"');
    expect(documentXml).toContain('eastAsia="仿宋"');
    expect(documentXml).toContain('<w:sz w:val="44"/>');
    expect(documentXml).toContain('<w:spacing w:line="560" w:lineRule="exact"/>');
    expect(documentXml).toMatch(/<w:pgMar(?=[^>]*w:left="1588")(?=[^>]*w:right="1475")[^>]*\/>/);
  });

  it('escapes XML metacharacters and preserves non-BMP Unicode', async () => {
    const result = processDocumentCore({
      rawText: documentCorpus[3].text,
      docType: '其他',
      processMode: 'full',
      metadata: emptyMetadata,
      rulesStandard: 'gb',
    });
    const blob = await exportDocx(result.structure, result.metadata, {
      ...QSH_TEMPLATE,
      wordTemplatePreset: 'none',
    });
    const zip = new PizZip(await blob.arrayBuffer());
    const documentXml = zip.file('word/document.xml')?.asText() ?? '';

    expect(documentXml).toContain('自由记录𠮷与🧪');
    expect(documentXml).toContain('接口 A&amp;B &lt;sample&gt; 返回 é，编号Ω。');
    expect(documentXml).not.toContain('接口 A&B <sample>');
  });
});
