
return run({
  type: 'parallel',
  states: {
    left: { on: { GO: { actions: [assign({ a: 4 })] } } },
    right: { on: { GO: { actions: [assign({ b: 5 })] } } },
  },
});
