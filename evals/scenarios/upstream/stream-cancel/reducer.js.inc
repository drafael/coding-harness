
let reads = 0;
gate.resolve();
const fn = streamed({
  streamFn: producer,
  initialValue: 5,
  reducer: (a, b) => a + b,
});
const value = await fn({
  client,
  queryKey,
  get signal() {
    reads++;
    return new AbortController().signal;
  },
});
return [value, data(), reads];
