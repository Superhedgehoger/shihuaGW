import PizZip from 'pizzip';
import { buildDocxFromScratch } from '../../src/core/templateInjector';
import { QSH_TEMPLATE } from '../../src/constants/defaultTemplates';
import type { DocumentStructure } from '../../src/types/document';

/** Build a synthetic Word file with a blank paragraph and direct/style font mismatches. */
export async function createDocxInputFixture(): Promise<Buffer> {
  const structure: DocumentStructure = {
    docType: '通知',
    title: '关于DOCX回归的通知。',
    salutation: '各虚拟单位：',
    body: [
      { id: 'heading', type: 'h1', text: '三、演练安排' },
      { id: 'body', type: 'body', text: '请使用🧪合成资料完成复核。' },
    ],
    signoff: { organization: '示例测试办公室', date: '2026年12月1日' },
    cc: ['虚拟档案组'],
  };
  const blob = buildDocxFromScratch(structure, QSH_TEMPLATE);
  const zip = new PizZip(await blob.arrayBuffer());
  let xml = zip.file('word/document.xml')?.asText() ?? '';

  xml = xml.replace(
    /(<w:p>[\s\S]*?<w:t xml:space="preserve">关于DOCX回归的通知。<\/w:t>[\s\S]*?<\/w:p>)/,
    '$1<w:p><w:pPr><w:rPr/></w:pPr></w:p>'
  );
  xml = xml.replace(/<w:p>[\s\S]*?<\/w:p>/g, paragraph => {
    if (paragraph.includes('关于DOCX回归的通知。')) {
      return paragraph
        .replaceAll('w:ascii="Times New Roman"', 'w:ascii="Arial"')
        .replaceAll('w:hAnsi="Times New Roman"', 'w:hAnsi="Arial"')
        .replaceAll('w:eastAsia="方正小标宋简体"', 'w:eastAsia="宋体"');
    }
    if (paragraph.includes('三、演练安排')) {
      return paragraph.replaceAll('w:eastAsia="黑体"', 'w:eastAsia="仿宋"');
    }
    if (paragraph.includes('请使用🧪合成资料完成复核。')) {
      return paragraph
        .replace('<w:pPr>', '<w:pPr><w:pStyle w:val="SyntheticBody"/>')
        .replace(/<w:rFonts[^>]*\/>/g, '');
    }
    return paragraph;
  });
  zip.file('word/document.xml', xml);

  const stylesXml = zip.file('word/styles.xml')?.asText() ?? '';
  zip.file('word/styles.xml', stylesXml.replace(
    '</w:styles>',
    '<w:style w:type="paragraph" w:styleId="SyntheticBody"><w:name w:val="Synthetic Body"/><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="宋体"/></w:rPr></w:style></w:styles>'
  ));
  return zip.generate({ type: 'nodebuffer', compression: 'DEFLATE' });
}
