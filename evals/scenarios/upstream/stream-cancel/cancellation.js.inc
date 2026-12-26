
const { stop } = observe(streamed({ streamFn: producer }));
await tick();
const first = data();
await cancel();
gate.resolve();
await tick();
stop();
return [first, data()];
