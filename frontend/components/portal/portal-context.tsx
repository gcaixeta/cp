"use client";

import { createContext, useContext, useEffect, useState } from "react";
import type { PortalApi, PortalSummary } from "@/lib/api";

interface PortalContextValue {
  api: PortalApi;
  /** Path the screens live under, such as "/cliente" */
  basePath: string;
  summary: PortalData<PortalSummary>;
}

export const PortalContext = createContext<PortalContextValue | null>(null);

export function usePortal(): PortalContextValue {
  const value = useContext(PortalContext);
  if (!value) throw new Error("usePortal must be used inside PortalShell");
  return value;
}

export interface PortalData<T> {
  data?: T;
  error?: unknown;
  reload: () => void;
}

/**
 * Loads data and refreshes it when the person comes back to the tab, since phones keep pages open for days.
 * `load` must be stable (useCallback): a new function means a new question, and the previous answer is dropped.
 */
export function usePortalData<T>(load: () => Promise<T>): PortalData<T> {
  const [result, setResult] = useState<{ load: () => Promise<T>; data?: T; error?: unknown }>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    load().then(
      (data) => current && setResult({ load, data }),
      // A failed refresh keeps what is already on the screen
      (error) =>
        current &&
        setResult((prev) => (prev?.load === load && prev.data !== undefined ? prev : { load, error }))
    );
    return () => {
      current = false;
    };
  }, [load, attempt]);

  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === "visible") setAttempt((n) => n + 1);
    };
    document.addEventListener("visibilitychange", refresh);
    return () => document.removeEventListener("visibilitychange", refresh);
  }, []);

  const answer = result?.load === load ? result : undefined;
  return {
    data: answer?.data,
    error: answer?.error,
    reload: () => {
      setResult(undefined);
      setAttempt((n) => n + 1);
    },
  };
}
