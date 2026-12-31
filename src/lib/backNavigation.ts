import { useEffect, useRef } from 'react';
import type { MainRoute } from '../types/levelup';

export const ROUTE_LABELS: Record<MainRoute, string> = {
  home: 'Home',
  tasks: 'Tasks',
  planning: 'Plan',
  discipline: 'Discipline',
  wellbeing: 'Wellbeing',
  wakeup: 'Wake-Up Missions',
  scans: 'Body & Outfit Scans',
  ai: 'LEVEL UP AI',
  stats: 'Stats',
  settings: 'Settings',
};

/**
 * Deduplicated tab history push:
 * - Never pushes consecutive duplicate entries
 * - Collapses A -> B -> A cycles cleanly instead of creating circular loops
 * - Supports replacing the current entry (e.g. Active Session -> Summary) so Back
 *   returns to the screen before the session rather than back into a finished form.
 */
export function pushTabHistory<T extends string>(
  stack: T[],
  next: T,
  options?: { replaceCurrent?: boolean; maxLength?: number }
): T[] {
  const maxLen = options?.maxLength ?? 12;
  const base =
    options?.replaceCurrent && stack.length > 0 ? stack.slice(0, -1) : stack;

  const last = base[base.length - 1];
  if (last === next) return base.length > 0 ? base : [next];

  // Collapse simple A -> B -> A loop back to [..., A]
  if (base.length >= 2 && base[base.length - 2] === next) {
    return base.slice(0, -1);
  }

  const nextStack = [...base, next];
  return nextStack.length > maxLen ? nextStack.slice(nextStack.length - maxLen) : nextStack;
}

export function popTabHistory<T extends string>(
  stack: T[]
): { target: T; nextStack: T[] } | null {
  if (stack.length <= 1) return null;
  const nextStack = stack.slice(0, -1);
  return {
    target: nextStack[nextStack.length - 1],
    nextStack,
  };
}

export function pushRouteHistory(stack: MainRoute[], next: MainRoute): MainRoute[] {
  const cleanBase: MainRoute[] = stack.length > 0 ? stack : ['home'];
  const last = cleanBase[cleanBase.length - 1];
  if (last === next) return cleanBase;
  if (cleanBase.length >= 2 && cleanBase[cleanBase.length - 2] === next) {
    return cleanBase.slice(0, -1);
  }
  const appended = [...cleanBase, next];
  return appended.length > 16 ? appended.slice(appended.length - 16) : appended;
}

// ============================================================================
// Prioritized Back Interceptor Registry
// Enables Android hardware/gesture back and browser popstate to unwind the
// exact top-most active modal, detail view, editor, summary, or workspace tab.
// ============================================================================
interface BackInterceptorEntry {
  id: number;
  priority: number;
  handler: () => boolean;
}

let nextInterceptorId = 1;
const interceptors: BackInterceptorEntry[] = [];
const navListeners = new Set<() => void>();

function notifyNavListeners() {
  for (const listener of navListeners) {
    try {
      listener();
    } catch {
      // Ignore listener errors
    }
  }
}

export function subscribeBackNavigation(listener: () => void): () => void {
  navListeners.add(listener);
  return () => {
    navListeners.delete(listener);
  };
}

export function registerBackInterceptor(
  priority: number,
  handler: () => boolean
): () => void {
  const id = nextInterceptorId++;
  interceptors.push({ id, priority, handler });
  interceptors.sort((a, b) => b.priority - a.priority || b.id - a.id);
  notifyNavListeners();
  return () => {
    const idx = interceptors.findIndex((item) => item.id === id);
    if (idx >= 0) {
      interceptors.splice(idx, 1);
      notifyNavListeners();
    }
  };
}

export function dispatchBackInterceptor(minPriority = 0): boolean {
  // Iterate over a shallow snapshot in priority order (highest priority first)
  const snapshot = [...interceptors];
  for (const entry of snapshot) {
    if (entry.priority < minPriority) continue;
    try {
      if (entry.handler()) return true;
    } catch {
      // Never let a single UI interceptor break app back navigation
    }
  }
  return false;
}

export function hasActiveBackInterceptor(minPriority = 0): boolean {
  return interceptors.some((entry) => entry.priority >= minPriority);
}

/**
 * React hook for components to participate in Android/browser context-aware back
 * using latest state via ref without tearing down listeners on every render.
 */
export function useBackInterceptor(
  enabled: boolean,
  priority: number,
  handler: () => boolean
): void {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    if (!enabled) return;
    return registerBackInterceptor(priority, () => handlerRef.current());
  }, [enabled, priority]);
}
