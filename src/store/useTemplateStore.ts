import { useState, useEffect, useCallback, useRef } from 'react';
import type { TemplateConfig, TemplateStore } from '../types/template';
import { DEFAULT_TEMPLATE_ID } from '../constants/defaultTemplates';
import { readLegacyTemplates } from '../core/templateMigration';
import { createEmptyTemplateStore, loadTemplateStore, updateTemplateStore } from '../core/templateStorage';

type StoreUpdate = (current: TemplateStore) => TemplateStore;

function generateId(): string {
  return 'tmpl_' + Math.random().toString(36).slice(2, 11) + '_' + Date.now().toString(36);
}

export function useTemplateStoreState() {
  const [store, setStore] = useState<TemplateStore>(createEmptyTemplateStore);
  const [storageError, setStorageError] = useState<string | null>(null);
  const hydratedRef = useRef(false);
  const pendingUpdatesRef = useRef<StoreUpdate[]>([]);
  const revisionRef = useRef(0);
  const savingRef = useRef(false);
  const loadPromiseRef = useRef<Promise<TemplateStore> | null>(null);

  const flushUpdates = useCallback(async () => {
    if (!hydratedRef.current || savingRef.current) return;
    savingRef.current = true;
    try {
      while (pendingUpdatesRef.current.length > 0) {
        const updates = pendingUpdatesRef.current.splice(0);
        const revision = revisionRef.current;
        try {
          const saved = await updateTemplateStore(current => updates.reduce((next, update) => update(next), current));
          if (revisionRef.current === revision) setStore(saved);
          setStorageError(null);
        } catch (error) {
          pendingUpdatesRef.current.unshift(...updates);
          setStorageError('模板保存失败，本次修改尚未持久化。' + (error instanceof Error ? error.message : String(error)));
          break;
        }
      }
    } finally {
      savingRef.current = false;
    }
  }, []);

  const updateStore = useCallback((update: StoreUpdate) => {
    revisionRef.current++;
    pendingUpdatesRef.current.push(update);
    setStore(update);
    void flushUpdates();
  }, [flushUpdates]);

  useEffect(() => {
    let cancelled = false;
    loadPromiseRef.current ??= loadTemplateStore(generateId);
    void loadPromiseRef.current.then(loaded => {
      if (cancelled) return;
      hydratedRef.current = true;
      const pending = [...pendingUpdatesRef.current];
      setStore(pending.reduce((next, update) => update(next), loaded));
      void flushUpdates();
    }).catch(error => {
      if (cancelled) return;
      hydratedRef.current = true;
      setStorageError('模板读取失败。' + (error instanceof Error ? error.message : String(error)));
    });
    return () => { cancelled = true; };
  }, [flushUpdates]);

  /** 获取所有模板（内置 + 用户自定义），按内置优先排列 */
  const getAllTemplates = useCallback((): TemplateConfig[] => {
    const builtinList = Object.values(store.builtin);
    const userList = Object.values(store.user).sort(
      (a, b) => (a.createdAt ?? '').localeCompare(b.createdAt ?? '')
    );
    return [...builtinList, ...userList];
  }, [store]);

  /** 根据 ID 获取模板 */
  const getTemplateById = useCallback(
    (id: string): TemplateConfig | undefined => {
      return store.builtin[id] ?? store.user[id];
    },
    [store]
  );

  /** 获取当前激活的模板 */
  const getActiveTemplate = useCallback((): TemplateConfig => {
    return (
      getTemplateById(store.activeTemplateId) ??
      store.builtin[DEFAULT_TEMPLATE_ID]
    );
  }, [store, getTemplateById]);

  /** 设置当前激活的模板 */
  const setActiveTemplate = useCallback((id: string) => {
    updateStore(prev => ({ ...prev, activeTemplateId: id }));
  }, [updateStore]);

  /**
   * 新建自定义模板（从空白或克隆已有模板）
   * @param basedOnId - 克隆来源模板ID，不传则从内置 Q/SH 克隆
   * @param name - 新模板名称
   */
  const createTemplate = useCallback(
    (name: string, basedOnId?: string): TemplateConfig => {
      const base = basedOnId
        ? (getTemplateById(basedOnId) ?? store.builtin[DEFAULT_TEMPLATE_ID])
        : store.builtin[DEFAULT_TEMPLATE_ID];
      const now = new Date().toISOString();
      const newTemplate: TemplateConfig = {
        ...base,
        id: generateId(),
        name,
        description: `基于「${base.name}」创建`,
        isBuiltin: false,
        createdAt: now,
        updatedAt: now,
      };
      updateStore(prev => ({
        ...prev,
        user: { ...prev.user, [newTemplate.id]: newTemplate },
      }));
      return newTemplate;
    },
    [store, getTemplateById, updateStore]
  );

  /**
   * 更新用户自定义模板
   * 内置模板不可修改，调用时会静默忽略
   */
  const updateTemplate = useCallback(
    (id: string, patch: Partial<Omit<TemplateConfig, 'id' | 'isBuiltin'>>) => {
      updateStore(prev => {
        if (!prev.user[id]) return prev; // 内置模板不允许修改
        const updated: TemplateConfig = {
          ...prev.user[id],
          ...patch,
          id,
          isBuiltin: false,
          updatedAt: new Date().toISOString(),
        };
        return { ...prev, user: { ...prev.user, [id]: updated } };
      });
    },
    [updateStore]
  );

  /**
   * 删除用户自定义模板
   * 若被删除的是当前激活模板，自动切换回默认
   */
  const deleteTemplate = useCallback((id: string) => {
    updateStore(prev => {
      if (prev.builtin[id]) return prev; // 内置模板不可删除
      const { [id]: _removed, ...remainingUser } = prev.user;
      const newActiveId = prev.activeTemplateId === id
        ? DEFAULT_TEMPLATE_ID
        : prev.activeTemplateId;
      return { ...prev, user: remainingUser, activeTemplateId: newActiveId };
    });
  }, [updateStore]);

  /**
   * 将当前所有用户模板导出为 JSON 字符串
   */
  const exportUserTemplates = useCallback((): string => {
    return JSON.stringify({ version: 1, user: store.user }, null, 2);
  }, [store]);

  /**
   * 从 JSON 字符串导入用户模板（合并，不覆盖同名）
   */
  const importUserTemplates = useCallback((json: string): { imported: number; errors: string[] } => {
    const errors: string[] = [];
    let imported = 0;
    try {
      const parsed = JSON.parse(json) as { version?: number; user?: Record<string, TemplateConfig> };
      const legacyTemplates = readLegacyTemplates(parsed);
      const candidates: Array<[string, TemplateConfig]> = parsed.user && typeof parsed.user === 'object'
        ? Object.entries(parsed.user)
        : legacyTemplates.map((template, index) => {
            const key = `legacy_${index}`;
            return [key, { ...template, id: key }];
          });
      if (candidates.length === 0) {
        return { imported: 0, errors: ['JSON 格式不正确，未找到可导入的新版或旧版模板'] };
      }
      const newUser: Record<string, TemplateConfig> = {};
      for (const [key, tmpl] of candidates) {
        // 简单校验必填字段
        if (!tmpl.name || !tmpl.styles || !tmpl.page) {
          errors.push(`模板 "${key}" 缺少必填字段，已跳过`);
          continue;
        }
        // 生成新ID避免冲突
        const newId = generateId();
        newUser[newId] = { ...tmpl, id: newId, isBuiltin: false };
        imported++;
      }
      updateStore(prev => ({ ...prev, user: { ...prev.user, ...newUser } }));
    } catch {
      return { imported: 0, errors: ['JSON 解析失败，请检查文件格式'] };
    }
    return { imported, errors };
  }, [updateStore]);

  return {
    store,
    storageError,
    getAllTemplates,
    getTemplateById,
    getActiveTemplate,
    setActiveTemplate,
    createTemplate,
    updateTemplate,
    deleteTemplate,
    exportUserTemplates,
    importUserTemplates,
  };
}

export type TemplateStoreApi = ReturnType<typeof useTemplateStoreState>;
