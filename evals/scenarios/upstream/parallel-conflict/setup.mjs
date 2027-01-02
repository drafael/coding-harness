
const { createActor, createMachine } = lib;
function step(mode) {
  const events = [];
  const target = mode === 'nested' ? '#m.P.inner.B' : '#m.P.B';
  const B =
    mode === 'reenter'
      ? {
          on: {
            GO: (_, enq) => {
              enq(() => events.push('region'));
              return { target, reenter: true };
            },
          },
        }
      : {};
  const A = {
    initial: 'one',
    states: {
      one: { on: { GO: { target: mode === 'local' ? 'two' : '#m.end' } } },
      two: {},
    },
  };
  const states =
    mode === 'nested'
      ? { inner: { type: 'parallel', states: { B, C: {} } }, A }
      : mode === 'reenter'
        ? { C: {}, B }
        : mode === 'reversed'
          ? { B, A }
          : { A, B };
  const machine = createMachine({
    id: 'm',
    initial: 'P',
    states: {
      P: {
        type: 'parallel',
        states,
        on: {
          GO: (_, enq) => {
            enq(() => events.push('parent'));
            if (mode !== 'targetless') return { target };
          },
        },
      },
      end: {},
    },
  });
  const actor = createActor(machine).start();
  actor.send({ type: 'GO' });
  const snapshot = actor.getSnapshot();
  actor.stop();
  return [snapshot.nodes.map((n) => n.id).sort(), events];
}
