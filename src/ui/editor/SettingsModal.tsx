import { useState, useEffect, useRef } from 'react';
import { getSettings, setSetting, AppSettings, exportConfig, importConfig } from '../../core/configManager';
import type { ThemePreference } from '../../core/theme';
import type { TemplateConfig } from '../../types/template';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** 用于配置导出的用户自定义模板 */
  userTemplates?: Record<string, TemplateConfig>;
  /**
   * 导入配置文件后回调，返回实际导入结果（模板导入数量和错误列表）
   */
  onImportTemplates?: (templates: Record<string, TemplateConfig>) => { imported: number; errors: string[] };
}

export default function SettingsModal({ isOpen, onClose, userTemplates = {}, onImportTemplates }: SettingsModalProps) {
  const [settings, setLocalSettings] = useState<AppSettings>({});
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [settingsStatus, setSettingsStatus] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setLocalSettings(getSettings());
      setImportStatus(null);
      setSettingsStatus(null);
    }
  }, [isOpen]);

  const handleChange = (key: string, value: any) => {
    try {
      setSetting(key, value);
      setLocalSettings({ ...settings, [key]: value });
      setSettingsStatus('设置已保存');
    } catch (err) {
      setSettingsStatus('设置保存失败：' + (err instanceof Error ? err.message : String(err)));
    }
  };

  const handleExportConfig = () => {
    exportConfig(userTemplates, {
      includeTemplates: true,
      includeMetadata: true,
      includeSettings: true,
    });
  };

  const handleImportConfig = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const result = await importConfig(file, {
        importTemplates: true,
        importMetadata: true,
        importSettings: true,
      });
      // 同步导入的设置到本地状态
      setLocalSettings(getSettings());

      // 将导入的模板交给父组件并得到实际导入结果
      let actualTemplateCount = 0;
      let templateErrors: string[] = [];
      if (result.templates && onImportTemplates) {
        const mergeResult = onImportTemplates(result.templates);
        // NOTE: onImportTemplates 现在返回实际合并结果，而非配置文件记录的模板数
        if (mergeResult) {
          actualTemplateCount = mergeResult.imported;
          templateErrors = mergeResult.errors;
        }
      }

      const parts: string[] = [];
      if (result.templates) parts.push(`模板 ${actualTemplateCount} 个`);
      if (result.metadata > 0) parts.push(`元数据 ${result.metadata} 条`);
      if (result.settings > 0) parts.push(`设置项 ${result.settings} 项`);

      let statusMsg = `✔️ 导入成功：${parts.join('、')}`;
      if (templateErrors.length > 0) {
        statusMsg += `\n⚠️ 跳过 ${templateErrors.length} 个无效模板：${templateErrors.join('；')}`;
      }
      setImportStatus(statusMsg);
      setSettingsStatus(null);
    } catch (err: any) {
      setImportStatus(`❌ 导入失败：${err.message}`);
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  if (!isOpen) return null;

  const isAutoSave = settings.autoSave !== false;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-container animate-fade-in"
        style={{ width: '100%', maxWidth: '480px', padding: 'var(--space-xl)' }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-xl)' }}>
          <h2 className="modal-title" style={{ fontSize: 'var(--text-xl)', fontWeight: 700 }}>系统设置</h2>
          <button onClick={onClose} className="modal-close-btn" title="关闭">
            <svg style={{ width: '20px', height: '20px' }} fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        {/* 常规设置 */}
        <div className="settings-group">
          <h3 className="settings-group-title">常规设置</h3>

          {/* AutoSave Row */}
          <button
            type="button"
            className="setting-row setting-toggle"
            onClick={() => handleChange('autoSave', !isAutoSave)}
            aria-pressed={isAutoSave}
          >
            <div className="setting-info">
              <div className="setting-title">自动保存历史记录</div>
              <div className="setting-desc">每次处理文档后，自动留存至历史记录</div>
            </div>
            {/* Switch UI */}
            <div
              style={{
                width: '46px',
                height: '24px',
                borderRadius: '12px',
                backgroundColor: isAutoSave ? 'var(--color-primary)' : 'var(--color-border-strong)',
                position: 'relative',
                transition: 'background-color var(--transition-base)',
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  width: '18px',
                  height: '18px',
                  borderRadius: '50%',
                  backgroundColor: '#ffffff',
                  position: 'absolute',
                  top: '3px',
                  left: isAutoSave ? '25px' : '3px',
                  transition: 'left var(--transition-base)',
                  boxShadow: 'var(--shadow-sm)',
                }}
              />
            </div>
          </button>

          {/* Theme Row */}
          <div className="setting-row" style={{ cursor: 'default' }}>
            <div className="setting-info">
              <div className="setting-title">界面主题</div>
              <div className="setting-desc">选择浅色、深色或跟随系统外观</div>
            </div>
            <select
              id="settings-theme"
              aria-label="界面主题"
              value={settings.theme || 'system'}
              onChange={(e) => handleChange('theme', e.target.value as ThemePreference)}
              className="input"
              style={{ width: '120px', padding: '5px 10px', fontSize: 'var(--text-sm)' }}
            >
              <option value="system">跟随系统</option>
              <option value="light">浅色模式</option>
              <option value="dark">深色模式</option>
            </select>
          </div>
          {settingsStatus && (
            <div role={settingsStatus.startsWith('设置保存失败') ? 'alert' : 'status'} aria-live={settingsStatus.startsWith('设置保存失败') ? 'assertive' : 'polite'} style={{ fontSize: 'var(--text-xs)', color: settingsStatus.startsWith('设置保存失败') ? 'var(--color-error)' : 'var(--color-text-muted)' }}>
              {settingsStatus}
            </div>
          )}
        </div>

        {/* 配置管理 */}
        <div className="settings-group" style={{ marginTop: 'var(--space-lg)' }}>
          <h3 className="settings-group-title">配置管理</h3>
          <div style={{ fontSize: 'var(--text-xs)', color: 'var(--color-text-muted)', marginBottom: 'var(--space-md)' }}>
            完整配置包含：自定义模板、最近元数据、系统设置，可跨设备迁移。
          </div>

          {/* 导出/导入按钮 */}
          <div style={{ display: 'flex', gap: 'var(--space-sm)' }}>
            <button
              className="btn btn-ghost"
              style={{ flex: 1 }}
              onClick={handleExportConfig}
              title="将自定义模板、常用元数据、系统设置打包为 JSON 文件导出"
            >
              📤 导出全部配置
            </button>
            <button
              className="btn btn-ghost"
              style={{ flex: 1 }}
              onClick={() => fileInputRef.current?.click()}
              title="导入之前导出的配置 JSON 文件（模板合并，设置覆盖）"
            >
              📥 导入配置文件
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json"
              style={{ display: 'none' }}
              onChange={handleImportConfig}
            />
          </div>

          {/* 导入状态提示 */}
          {importStatus && (
            <div role={importStatus.startsWith('❌') ? 'alert' : 'status'} aria-live={importStatus.startsWith('❌') ? 'assertive' : 'polite'} style={{
              marginTop: 'var(--space-sm)',
              fontSize: 'var(--text-xs)',
              padding: '6px 10px',
              borderRadius: 'var(--radius-sm)',
              background: importStatus.startsWith('✔️') ? 'var(--color-success-light, rgba(40,167,69,0.1))' : 'var(--color-error-light)',
              color: importStatus.startsWith('✔️') ? 'var(--color-success, #28a745)' : 'var(--color-error)',
            }}>
              {importStatus}
            </div>
          )}
        </div>

        {/* Footer */}
        <div style={{ marginTop: 'var(--space-2xl)', paddingTop: 'var(--space-lg)', borderTop: '1px solid var(--color-border)', display: 'flex', justifyContent: 'flex-end' }}>
          <button onClick={onClose} className="btn btn-primary" style={{ padding: '8px var(--space-xl)' }}>
            完成
          </button>
        </div>
      </div>
    </div>
  );
}
