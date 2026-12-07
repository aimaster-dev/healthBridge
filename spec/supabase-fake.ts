// Each request is recorded when awaited, so tests can control completion order.
type Account = { id: string; email?: string };
type Listener = (event: string, session: { user: Account } | null) => void;
export type Query = {
  table: string;
  calls: [string, ...unknown[]][];
};
export type Result = { data: unknown; error: { message: string; code?: string } | null };
export function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason: Error) => void;
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function makeFake() {
  const listeners = new Set<Listener>();
  const queries: Query[] = [];
  let user: Account | null = null;
  const session = () => user ? { user } : null;
  const handlers = {
    login: async (_input: {email: string; password: string}) => ({
      data: { user, session: session() }, error: null,
    }),
    session: async () => ({ data: { session: session() }, error: null }),
    signOut: async (): Promise<{error: {message: string} | null}> => ({ error: null }),
    query: (_query: Query): Result | Promise<Result> => ({ data: null, error: null }),
  };
  const defaults = { ...handlers };
  const client = {
    auth: {
      signInWithPassword: (input: {email: string; password: string}) => handlers.login(input),
      getSession: () => handlers.session(),
      getUser: async () => ({ data: { user }, error: null }),
      signOut: () => handlers.signOut(),
      onAuthStateChange(callback: Listener) {
        listeners.add(callback);
        return { data: { subscription: { unsubscribe: () => listeners.delete(callback) } } };
      },
    },
    from(table: string) {
      const query: Query = { table, calls: [] };
      const builder = new Proxy({}, {
        get(_, method: string) {
          if (method === 'then') {
            return (ok: (data: Result) => void, fail: (error: unknown) => void) => {
              queries.push(query);
              return Promise.resolve().then(() => handlers.query(query)).then(ok, fail);
            };
          }
          return (...args: unknown[]) => { query.calls.push([method, ...args]); return builder; };
        },
      });
      return builder;
    },
  };
  return {
    client, handlers, queries, listeners,
    setUser(value: Account | null) { user = value; },
    emit(event: string, value: Account | null) {
      user = value;
      for (const callback of listeners) callback(event, session());
    },
    reset() {
      user = null;
      listeners.clear();
      queries.length = 0;
      Object.assign(handlers, defaults);
    },
  };
}
export const fake = makeFake();
