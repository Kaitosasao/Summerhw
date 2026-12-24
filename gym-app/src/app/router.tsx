import {
  createContext,
  useContext,
  useMemo,
  useSyncExternalStore,
  type AnchorHTMLAttributes,
  type MouseEvent,
  type ReactNode,
} from 'react';

/**
 * A small router on the part of the address after '#', which works on any
 * static host and offline. Each history entry carries its position, so "back"
 * knows whether there's anywhere in the app to go back to, and a key, so the
 * scroll position of a screen can be put back when the user returns to it.
 */

export interface Location {
  /** Path without query, always starting with '/'. */
  path: string;
  query: URLSearchParams;
  /** Position in this app's history, starting at 0. */
  index: number;
  /** Unique per visit. Going back brings the old key back. */
  key: string;
}

interface EntryState {
  index: number;
  key: string;
}

const newKey = () => Math.random().toString(36).slice(2, 10);

const listeners = new Set<() => void>();
let current = read();

function read(): Location {
  const raw = window.location.hash.replace(/^#/, '') || '/';
  const cut = raw.indexOf('?');
  const path = (cut < 0 ? raw : raw.slice(0, cut)) || '/';
  const state = window.history.state as EntryState | null;
  return {
    path: path.startsWith('/') ? path : `/${path}`,
    query: new URLSearchParams(cut < 0 ? '' : raw.slice(cut + 1)),
    index: typeof state?.index === 'number' ? state.index : 0,
    key: state?.key ?? 'start',
  };
}

function update(): void {
  current = read();
  listeners.forEach((l) => l());
}

window.addEventListener('popstate', update);
window.addEventListener('hashchange', () => {
  // A plain link or a typed address has no position yet, so give it one.
  if (typeof (window.history.state as EntryState | null)?.index !== 'number') {
    window.history.replaceState({ index: current.index + 1, key: newKey() }, '');
  }
  update();
});

export function navigate(to: string, options: { replace?: boolean } = {}): void {
  const url = `#${to.startsWith('/') ? to : `/${to}`}`;
  if (url === `#${current.path}${current.query.size ? `?${current.query}` : ''}`) return;
  const { index, key } = current;
  if (options.replace) window.history.replaceState({ index, key }, '', url);
  else window.history.pushState({ index: index + 1, key: newKey() }, '', url);
  update();
}

/** Go back, or to `fallback` if the app was opened on this screen. */
export function goBack(fallback = '/'): void {
  if (current.index > 0) window.history.back();
  else navigate(fallback, { replace: true });
}

export function currentLocation(): Location {
  return current;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useLocation(): Location {
  return useSyncExternalStore(subscribe, () => current);
}

// ----------------------------------------------------------------- routes

export type Params = Record<string, string>;

export interface RouteDefinition {
  /** For example '/exercises/:id'. */
  pattern: string;
  screen: (params: Params) => ReactNode;
  /** Full-screen flows such as a workout hide the tab bar. */
  bare?: boolean;
}

const ParamsContext = createContext<Params>({});

export function matchPattern(pattern: string, path: string): Params | null {
  const want = pattern.split('/').filter(Boolean);
  const have = path.split('/').filter(Boolean);
  if (want.length !== have.length) return null;
  const params: Params = {};
  for (const [i, part] of want.entries()) {
    const value = have[i] as string;
    if (part.startsWith(':')) {
      try {
        params[part.slice(1)] = decodeURIComponent(value);
      } catch {
        return null;
      }
    } else if (part !== value) return null;
  }
  return params;
}

export function findRoute(
  routes: readonly RouteDefinition[],
  path: string,
): { route: RouteDefinition; params: Params } | null {
  for (const route of routes) {
    const params = matchPattern(route.pattern, path);
    if (params) return { route, params };
  }
  return null;
}

export function RouteParams({ params, children }: { params: Params; children: ReactNode }) {
  return <ParamsContext value={params}>{children}</ParamsContext>;
}

export function useParams(): Params {
  return useContext(ParamsContext);
}

/** A value from the address query that survives going back, for tabs and filters. */
export function useQueryState(key: string, initial: string): [string, (value: string) => void] {
  const { path, query } = useLocation();
  const value = query.get(key) ?? initial;
  const set = useMemo(
    () => (next: string) => {
      const q = new URLSearchParams(currentLocation().query);
      if (next === initial) q.delete(key);
      else q.set(key, next);
      navigate(q.size ? `${path}?${q}` : path, { replace: true });
    },
    [path, key, initial],
  );
  return [value, set];
}

export interface LinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  to: string;
  replace?: boolean;
}

export function Link({ to, replace = false, onClick, children, ...rest }: LinkProps) {
  const handle = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    navigate(to, { replace });
  };
  return (
    <a {...rest} href={`#${to}`} onClick={handle} draggable={false}>
      {children}
    </a>
  );
}
