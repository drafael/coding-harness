const log=[];const s=run(k=>log.push(k));const inspect=()=>[s.read('a'),s.read('b'),s.read('z'),log.splice(0).sort()];
s.apply([['a',['b']],['b',['a']],['z',['a','b']]]);const loop=inspect();
s.apply([['b',4]]);const ok=inspect();s.apply([['b',null]]);const missing=inspect();
s.apply([['b',9],['b',0]]);return [loop,ok,missing,inspect()]