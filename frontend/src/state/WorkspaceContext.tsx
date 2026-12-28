import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type PropsWithChildren } from "react";

export type ToastKind = "success" | "error";
type RefreshHandler = () => Promise<void>;

type WorkspaceContextValue = {
  dark: boolean;
  toast: (message: string, kind?: ToastKind) => void;
  registerRefresh: (handler: RefreshHandler) => () => void;
  refresh: () => Promise<void>;
  refreshing: boolean;
  lastSynced: Date | null;
  reauthRequired: boolean;
  markSynced: () => void;
  toastMessage: { message: string; kind: ToastKind } | null;
};

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);
export function WorkspaceProvider({ children }: PropsWithChildren) {
  const [toastMessage, setToastMessage] = useState<WorkspaceContextValue["toastMessage"]>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [reauthRequired, setReauthRequired] = useState(false);
  useEffect(() => {
    const flag = () => setReauthRequired(true);
    window.addEventListener("google-reauth-required", flag);
    return () => window.removeEventListener("google-reauth-required", flag);
  }, []);
  const [lastSynced, setLastSynced] = useState<Date | null>(null);
  const markSynced = useCallback(() => setLastSynced(new Date()), []);
  const refreshHandler = useRef<RefreshHandler | null>(null);
  useEffect(() => {
    if (!toastMessage) return;
    const timer = window.setTimeout(() => setToastMessage(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toastMessage]);

  const toast = useCallback((message: string, kind: ToastKind = "success") => setToastMessage({ message, kind }), []);
  const registerRefresh = useCallback((handler: RefreshHandler) => {
    refreshHandler.current = handler;
    return () => {
      if (refreshHandler.current === handler) refreshHandler.current = null;
    };
  }, []);
  const refresh = useCallback(async () => {
    if (!refreshHandler.current || refreshing) return;
    setRefreshing(true);
    try {
      await refreshHandler.current();
      setLastSynced(new Date());
      toast("Data updated.", "success");
    } catch (error) {
      toast(error instanceof Error ? `Unable to refresh data. ${error.message}` : "Unable to refresh data. Previous data is still displayed.", "error");
    } finally {
      setRefreshing(false);
    }
  }, [refreshing, toast]);

  const value = useMemo(() => ({
    dark: false, toast, registerRefresh, refresh, refreshing, lastSynced, reauthRequired, markSynced, toastMessage,
  }), [toast, registerRefresh, refresh, refreshing, lastSynced, reauthRequired, markSynced, toastMessage]);
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const value = useContext(WorkspaceContext);
  if (!value) throw new Error("useWorkspace must be used within WorkspaceProvider");
  return value;
}

export function useRegisterRefresh(handler: RefreshHandler, dependencies: unknown[] = []) {
  const { registerRefresh } = useWorkspace();
  useEffect(() => registerRefresh(handler), [registerRefresh, ...dependencies]);
}
