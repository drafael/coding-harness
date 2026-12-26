
client.setQueryData(queryKey, 7);
cache.build(client, {});
const scheduled = Array.from(active.values());
for (const timer of scheduled) timer.fn();
return [
  scheduled.map((t) => t.ms),
  cache.getAll().length,
  client.getQueryCache().getAll().length,
];
