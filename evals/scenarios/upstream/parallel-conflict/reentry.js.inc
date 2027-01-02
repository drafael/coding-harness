
const events = [];
const machine = createMachine({
  id: 'm',
  initial: 'P',
  states: {
    P: {
      type: 'parallel',
      states: {
        A: {
          initial: 'one',
          states: {
            one: {
              on: {
                GO: (_, enq) => {
                  enq(() => events.push('leaf'));
                  return { target: 'one' };
                },
              },
            },
          },
        },
        B: { on: { GO: { target: '#m.end' } } },
      },
    },
    end: {},
  },
});
const actor = createActor(machine).start();
actor.send({ type: 'GO' });
const value = actor.getSnapshot().value;
actor.stop();
return [step('reenter'), value, events];
