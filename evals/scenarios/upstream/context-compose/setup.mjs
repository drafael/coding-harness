
const { machineFromJSON, createActor } = lib;
const assign = (context) => ({ type: '@xstate.assign', context });
function run(spec) {
  const actor = createActor(
    machineFromJSON({ context: { a: 0, b: 0 }, ...spec }),
  ).start();
  actor.send({ type: 'GO' });
  const value = actor.getSnapshot().context;
  actor.stop();
  return value;
}
function sequence(actions, extra = {}) {
  return run({
    initial: 'start',
    states: {
      start: {
        exit: [assign({ a: 1 })],
        on: { GO: { target: 'finish', actions, ...extra } },
      },
      finish: {},
    },
  });
}
