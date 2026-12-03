import { useCallback, useSyncExternalStore } from 'react';

export type Route = { page: 'chat'; id: string | null } | { page: 'library' };

const subscribe = (cb: () => void) => {
  window.addEventListener('hashchange', cb);
  return () => window.removeEventListener('hashchange', cb);
};
const getHash = () => window.location.hash;

function parse(hash: string): Route {
  if (/^#\/library\/?$/.test(hash)) return { page: 'library' };
  return { page: 'chat', id: /^#\/c\/([\w-]+)$/.exec(hash)?.[1] ?? null };
}

/** Minimal hash router: `#/c/<id>` is a conversation, `#/library` the image library, anything else a new chat. */
export function useRoute() {
  const hash = useSyncExternalStore(subscribe, getHash);
  const route = parse(hash);
  const go = useCallback((to: Route) => {
    const next = to.page === 'library' ? '#/library' : to.id ? `#/c/${to.id}` : '#/';
    if (window.location.hash !== next) window.location.hash = next;
  }, []);
  return [route, go] as const;
}
