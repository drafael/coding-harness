const e=(op,clock,body=op)=>({space:'s',key:'k',op,clock,body});
const batch=[e('z',{x:2}),e('c',{y:2}),e('b',{z:1}),e('m',{x:2,y:2}),e('a',{x:2,y:2},null),e('x',{x:2,y:2,t:0})];
const first=run([], [batch]);const replay=run(first,[batch]);
const show=xs=>xs.map(x=>[x.op,x.body]);
return [show(first),show(replay),show(run(replay,[[e('r',{x:3,y:2,z:1}),e('t',{x:3,y:2,z:1}),e('s',{x:3,y:2,z:1})]]))]