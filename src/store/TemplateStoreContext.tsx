import { createContext, useContext, type ReactNode } from 'react';
import { useTemplateStoreState, type TemplateStoreApi } from './useTemplateStore';

const TemplateStoreContext = createContext<TemplateStoreApi | null>(null);

export function TemplateStoreProvider({ children }: { children: ReactNode }) {
  const templateStore = useTemplateStoreState();
  return (
    <TemplateStoreContext.Provider value={templateStore}>
      {templateStore.storageError && (
        <div role="alert" style={{ padding: 'var(--space-sm) var(--space-md)', color: 'var(--color-error)', background: 'var(--color-bg-card)' }}>
          {templateStore.storageError}
        </div>
      )}
      {children}
    </TemplateStoreContext.Provider>
  );
}

export function useTemplateStore(): TemplateStoreApi {
  const templateStore = useContext(TemplateStoreContext);
  if (!templateStore) {
    throw new Error('useTemplateStore must be used inside TemplateStoreProvider');
  }
  return templateStore;
}
