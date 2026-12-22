import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';
import { onChange, type Topic } from '@/lib/storage/events';

export interface Stored<T> {
  data: T | undefined;
  loading: boolean;
  error: Error | null;
  reload: () => void;
}

/** Loads data from local storage and reloads it whenever one of `topics` changes. */
export function useStored<T>(topics: Topic[], load: () => Promise<T>, deps: DependencyList = []): Stored<T> {
  const [state, setState] = useState<{ data?: T; error: Error | null; loading: boolean; key: string }>({ error: null, loading: true, key: '' });
  const [tick, setTick] = useState(0);
  const key = JSON.stringify(deps);
  const loader = useRef(load);
  const watched = useRef(topics);
  useEffect(() => {
    loader.current = load;
    watched.current = topics;
  });

  useEffect(() => {
    let active = true;
    let latest = 0;
    const run = () => {
      const run = ++latest;
      loader.current().then(
        (data) => active && run === latest && setState({ data, error: null, loading: false, key }),
        (error: unknown) =>
          active && run === latest && setState({ error: error instanceof Error ? error : new Error(String(error)), loading: false, key }),
      );
    };
    run();
    const off = onChange((topic) => watched.current.includes(topic) && run());
    return () => {
      active = false;
      off();
    };
  }, [key, tick]);

  const reload = useCallback(() => setTick((t) => t + 1), []);
  const stale = state.key !== key;
  return { data: stale ? undefined : state.data, error: stale ? null : state.error, loading: state.loading || stale, reload };
}
