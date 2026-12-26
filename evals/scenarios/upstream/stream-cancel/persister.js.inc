
client.setQueryData(queryKey, [7]);
const { stop } = observe(streamed({ streamFn: producer }), {
  persister: async (fn, ctx) => {
    await gate.promise;
    return fn({ ...ctx });
  },
});
await cancel();
client.setQueryData(queryKey, [9]);
gate.resolve();
await tick();
stop();
const deferred = [starts, data()];
client.clear();
// A suspended producer resumes after a different fetch has already won.
const old = Promise.withResolvers();
const run = observe(
  streamed({
    streamFn: async function* () {
      yield 6;
      await old.promise;
      yield 7;
    },
  }),
);
await tick();
run.observer.setOptions({ queryKey, queryFn: () => [10] });
await run.observer.refetch();
old.resolve();
await tick();
run.stop();
return [...deferred, data()];
