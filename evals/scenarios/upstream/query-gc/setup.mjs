
const { QueryClient, QueryObserver, MutationObserver, timeoutManager } = lib;
const active = new Map();
let handle = 0;
timeoutManager.setTimeoutProvider({
  setTimeout(fn, ms) {
    active.set(++handle, { fn, ms });
    return handle;
  },
  clearTimeout(id) {
    active.delete(id);
  },
  setInterval,
  clearInterval,
});
const client = new QueryClient({
  defaultOptions: { queries: { gcTime: 500 }, mutations: { gcTime: 500 } },
});
const cache = client.getMutationCache(),
  queryKey = ['record'];
const pending = ({ signal }) =>
  new Promise((_, reject) =>
    signal.addEventListener('abort', () => reject(signal.reason)),
  );
