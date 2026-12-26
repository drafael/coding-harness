
return run({
  actions: { named: assign({ b: 4 }) },
  initial: 'ready',
  states: {
    ready: {
      exit: [assign({ a: 7 })],
      on: {
        GO: {
          target: 'done',
          context: { c: 5, b: 2 },
          actions: [assign({ d: 6 }), { type: 'named' }],
        },
      },
    },
    done: {},
  },
});
