import type { TemplateConfig, TemplateStore } from '../types/template';
import { BUILTIN_TEMPLATES, DEFAULT_TEMPLATE_ID } from '../constants/defaultTemplates';
import { getBrowserValue, updateBrowserValue } from './browserStorage';
import { mergeLegacyTemplates } from './templateMigration';

const STORAGE_KEY = 'shihua_template_store';
const LEGACY_STORAGE_KEY = 'customTemplates';
const LEGACY_MIGRATION_KEY = 'shihua_legacy_templates_migrated_v1';

export function createEmptyTemplateStore(): TemplateStore {
  return { builtin: BUILTIN_TEMPLATES, user: {}, activeTemplateId: DEFAULT_TEMPLATE_ID };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function parseTemplateStore(raw: string | null): TemplateStore {
  if (raw === null) return createEmptyTemplateStore();
  let saved: unknown;
  try {
    saved = JSON.parse(raw);
  } catch {
    throw new Error('本地模板数据格式损坏，已保留原始数据');
  }
  if (!isRecord(saved) || (saved.user !== undefined && !isRecord(saved.user)) ||
      (saved.activeTemplateId !== undefined && typeof saved.activeTemplateId !== 'string')) {
    throw new Error('本地模板数据结构无效，已保留原始数据');
  }
  const user = saved.user ?? {};
  if (!isRecord(user) || Object.values(user).some(template =>
    !isRecord(template) || typeof template.id !== 'string' || typeof template.name !== 'string' ||
    !isRecord(template.styles) || !isRecord(template.page)
  )) {
    throw new Error('本地模板数据结构无效，已保留原始数据');
  }
  return {
    builtin: BUILTIN_TEMPLATES,
    user: user as Record<string, TemplateConfig>,
    activeTemplateId: typeof saved.activeTemplateId === 'string' ? saved.activeTemplateId : DEFAULT_TEMPLATE_ID,
  };
}

/** Apply mutations to the latest durable store instead of replacing a stale UI snapshot. */
export async function updateTemplateStore(update: (store: TemplateStore) => TemplateStore): Promise<TemplateStore> {
  const raw = await updateBrowserValue(STORAGE_KEY, current => {
    const next = update(parseTemplateStore(current));
    return JSON.stringify({ user: next.user, activeTemplateId: next.activeTemplateId });
  });
  return parseTemplateStore(raw);
}

export async function loadTemplateStore(createId: () => string): Promise<TemplateStore> {
  const loaded = parseTemplateStore(await getBrowserValue(STORAGE_KEY));
  let legacyRaw: string | null = null;
  try {
    if (localStorage.getItem(LEGACY_MIGRATION_KEY) !== '1') {
      legacyRaw = localStorage.getItem(LEGACY_STORAGE_KEY);
    }
  } catch {
    return loaded;
  }
  if (legacyRaw === null) return loaded;

  let legacy: unknown;
  try {
    legacy = JSON.parse(legacyRaw);
  } catch {
    throw new Error('旧版模板数据格式损坏，已保留原始数据');
  }
  const migrated = await updateTemplateStore(current => ({
    ...current,
    user: mergeLegacyTemplates(current.user, legacy, createId).user,
  }));
  try {
    localStorage.setItem(LEGACY_MIGRATION_KEY, '1');
  } catch {
    // Repeated migration deduplicates template names, and the legacy source stays intact.
  }
  return migrated;
}
