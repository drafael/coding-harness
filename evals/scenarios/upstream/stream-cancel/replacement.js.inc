
const results = [];
for (const mode of ['replace', 'append', 'unsubscribe']) {
  const wait = Promise.withResolvers();
  client.setQueryData(queryKey, [8]);
  const { stop } = observe(
    streamed({
      refetchMode: mode === 'unsubscribe' ? 'append' : mode,
      streamFn: async function* () {
        yield 3;
        await wait.promise;
        yield 4;
      },
    }),
  );
  await tick();
  wait.resolve();
  if (mode === 'unsubscribe') stop();
  else await cancel();
  await tick();
  results.push(data());
  stop();
  client.clear();
}
return results;
