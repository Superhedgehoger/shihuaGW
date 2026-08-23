import type { DocumentStructure, DocType, ValidationResult } from '../types/document';
import type { FontMapItem } from './fontExtractor';
import { normalizeDate, normalizeText } from './preprocessor';
import { parseDocument } from './ruleParser';
import { applyVbaFormatting } from './vbaFormatter';
import { validateStructure } from './validator';

export const CORE_API_VERSION = '1.0.0';

export interface CoreProcessOptions {
  docType: DocType;
  rulesPreset?: 'qsh' | 'gb' | 'none';
  importedFonts?: FontMapItem[];
}

export interface CoreProcessResult {
  apiVersion: string;
  rulesPreset: 'qsh' | 'gb' | 'none';
  normalizedText: string;
  structure: DocumentStructure;
  validation: ValidationResult[];
}

/**
 * Stable, UI-independent entrypoint shared by alternate shihuaGW carriers.
 * It deliberately excludes localStorage, browser downloads, React state and
 * Word packaging so callers can reuse the deterministic document semantics.
 */
export function processDocumentCore(
  rawText: string,
  options: CoreProcessOptions,
): CoreProcessResult {
  const rulesPreset = options.rulesPreset ?? 'qsh';
  const normalizedText = normalizeText(rawText);
  const parsed = parseDocument(
    normalizedText,
    options.docType,
    options.importedFonts,
    rulesPreset,
  );
  const structure = applyVbaFormatting(parsed);
  const validation = validateStructure(structure, null, rulesPreset);

  return {
    apiVersion: CORE_API_VERSION,
    rulesPreset,
    normalizedText,
    structure,
    validation,
  };
}

export { normalizeDate, normalizeText } from './preprocessor';
export { parseDocument } from './ruleParser';
export { applyVbaFormatting } from './vbaFormatter';
export { validateStructure } from './validator';
export { getExpectedFont, getStrictDocTypes, loadRules } from './rulesEngine';
export type { DocumentStructure, DocType, ValidationResult } from '../types/document';
export type { TemplateConfig } from '../types/template';
