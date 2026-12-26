
const { QueryClient, QueryObserver, experimental_streamedQuery: streamed } = lib;
const client = new QueryClient(),
  queryKey = ['messages'];
const tick = () => new Promise((resolve) => setImmediate(resolve));
const data = () => client.getQueryData(queryKey);
const cancel = () => client.cancelQueries({ queryKey });
const gate = Promise.withResolvers();
let starts = 0;
const producer = async function* () {
  starts++;
  yield 1;
  await gate.promise;
  yield 2;
};
function observe(queryFn, options = {}) {
  const observer = new QueryObserver(client, { queryKey, queryFn, ...options });
  return { observer, stop: observer.subscribe(() => {}) };
}
