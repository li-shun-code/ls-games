import { useSyncExternalStore } from 'react';

type SetState<T> = (partial: Partial<T> | ((state: T) => Partial<T>)) => void;
type GetState<T> = () => T;

/**
 * 零依赖轻量持久化状态钩子（兼容 React 18 useSyncExternalStore + localStorage）
 */
export function createPersistedStore<T extends object>(
  initializer: (set: SetState<T>, get: GetState<T>) => T,
  options: {
    name: string;
    partialize?: (state: T) => Partial<T>;
  },
) {
  let state: T;
  const listeners = new Set<() => void>();

  const persistState = (current: T) => {
    try {
      const slice = options.partialize ? options.partialize(current) : current;
      localStorage.setItem(options.name, JSON.stringify({ state: slice }));
    } catch {
      // ignore quota/private mode errors
    }
  };

  const get: GetState<T> = () => state;

  const set: SetState<T> = (partial) => {
    const nextPatch = typeof partial === 'function' ? partial(state) : partial;
    if (!nextPatch || Object.is(nextPatch, state)) return;
    state = { ...state, ...nextPatch };
    persistState(state);
    listeners.forEach((l) => l());
  };

  state = initializer(set, get);

  // 启动时恢复本地存档
  try {
    const raw = localStorage.getItem(options.name);
    if (raw) {
      const parsed = JSON.parse(raw) as { state?: Partial<T> };
      if (parsed?.state && typeof parsed.state === 'object') {
        state = { ...state, ...parsed.state };
      }
    }
  } catch {
    // ignore corrupt save
  }

  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  };

  function useStore(): T;
  function useStore<U>(selector: (s: T) => U): U;
  function useStore<U>(selector?: (s: T) => U): T | U {
    return useSyncExternalStore(
      subscribe,
      () => (selector ? selector(state) : state),
      () => (selector ? selector(state) : state),
    );
  }

  useStore.getState = get;
  useStore.setState = set;
  return useStore;
}
