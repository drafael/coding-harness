
const first = cache.build(client, {});
cache.build(client, {});
const initial = active.size;
cache.remove(first);
const remaining = active.size;
client.clear();
return [initial, remaining, active.size, cache.getAll().length];
