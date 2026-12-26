
const gate = Promise.withResolvers(),
  started = Promise.withResolvers();
const mutation = new MutationObserver(client, {
  mutationFn: () => {
    started.resolve();
    return gate.promise;
  },
});
const done = mutation.mutate();
await started.promise;
client.setQueryData(queryKey, 42);
const observer = new QueryObserver(client, { queryKey, staleTime: Infinity });
const stop = observer.subscribe(() => {});
client.clear();
stop();
mutation.reset();
const detached = active.size;
gate.resolve('finished');
return [detached, await done, active.size];
