
const old = client.query({ queryKey, queryFn: pending });
client.clear();
client.setQueryData(queryKey, 'new');
const cancelled = await old.then(
  () => false,
  (e) => e.message === 'CancelledError',
);
const result = [cancelled, client.getQueryData(queryKey), active.size];
client.clear();
const observer = new QueryObserver(client, {
  queryKey,
  queryFn: ({ signal }) => {
    signal.addEventListener('abort', () => stop());
    return pending({ signal });
  },
});
const stop = observer.subscribe(() => {});
const query = observer.getCurrentQuery();
client.clear();
result.push(active.size);
await query.cancel();
return [...result, active.size];
