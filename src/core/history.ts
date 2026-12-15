import { DocType, MetadataForm } from '../types/document';
import { getBrowserValue, removeBrowserValue, updateBrowserValue } from './browserStorage';

const HISTORY_KEY = 'shihua_doc_history';
const MAX_HISTORY = 20;

export interface HistoryItem {
  id: string;
  title: string;
  inputText: string;
  docType: DocType;
  templateId: string;
  metadata: MetadataForm;
  timestamp: string;
}

function parseHistory(raw: string | null): HistoryItem[] {
  if (raw === null) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('本地历史记录格式损坏，已保留原始数据');
  }
  if (!Array.isArray(parsed) || parsed.some(item =>
    !item || typeof item.id !== 'string' || typeof item.title !== 'string' ||
    typeof item.inputText !== 'string' || typeof item.docType !== 'string' ||
    typeof item.templateId !== 'string' || typeof item.timestamp !== 'string' ||
    !item.metadata || typeof item.metadata !== 'object'
  )) {
    throw new Error('本地历史记录结构无效，已保留原始数据');
  }
  return parsed as HistoryItem[];
}

export async function addToHistory(doc: {
  title?: string;
  inputText: string;
  docType: DocType;
  templateId: string;
  metadata: MetadataForm;
}): Promise<HistoryItem | undefined> {
  if (!doc.inputText?.trim()) return undefined;
  
  const title = doc.title || doc.inputText.substring(0, 30) + '...';
  
  const newItem: HistoryItem = {
    id: Date.now().toString(36) + Math.random().toString(36).substring(2),
    title,
    inputText: doc.inputText,
    docType: doc.docType,
    templateId: doc.templateId,
    metadata: doc.metadata,
    timestamp: new Date().toISOString(),
  };
  
  await updateBrowserValue(HISTORY_KEY, raw => {
    const history = parseHistory(raw).filter(item => item.inputText !== doc.inputText);
    history.unshift(newItem);
    if (history.length > MAX_HISTORY) history.length = MAX_HISTORY;
    return JSON.stringify(history);
  });
  return newItem;
}

export async function getHistory(): Promise<HistoryItem[]> {
  return parseHistory(await getBrowserValue(HISTORY_KEY));
}

export async function clearHistory(): Promise<void> {
  await removeBrowserValue(HISTORY_KEY);
}

export async function deleteHistoryItem(id: string): Promise<HistoryItem[]> {
  let updated: HistoryItem[] = [];
  await updateBrowserValue(HISTORY_KEY, raw => {
    updated = parseHistory(raw).filter(item => item.id !== id);
    return JSON.stringify(updated);
  });
  return updated;
}

export async function getHistoryItem(id: string): Promise<HistoryItem | undefined> {
  const history = await getHistory();
  return history.find(item => item.id === id);
}

export function formatTimestamp(timestamp: string): string {
  const date = new Date(timestamp);
  const now = new Date();
  const diff = now.getTime() - date.getTime();
  
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
  if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
  if (diff < 604800000) return `${Math.floor(diff / 86400000)} 天前`;
  
  return date.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric' });
}
