
const { QueryClient, QueryObserver } = lib;
async function replace(times, callers, fail = false) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const gates = [],
    key = ['item'];
  const queryFn = () => {
    const gate = Promise.withResolvers();
    gates.push(gate);
    return gate.promise;
  };
  client.setQueryData(key, 'seed');
  const observer = new QueryObserver(client, {
    queryKey: key,
    queryFn,
    staleTime: Infinity,
  });
  const stop = observer.subscribe(() => {});
  const pending = Array.from({ length: callers }, () =>
    client.query({ queryKey: key, queryFn }).catch((e) => e.message),
  );
  for (let n = 0; n < times; n++) {
    void client.invalidateQueries({ queryKey: key });
    await new Promise((resolve) => setImmediate(resolve));
  }
  if (fail) gates.at(-1).reject(Error('offline'));
  else gates.at(-1).resolve('fresh');
  for (const g of gates.slice(0, -1)) g.resolve('obsolete');
  const results = await Promise.all(pending);
  stop();
  return [results, gates.length, client.getQueryData(key)];
}
