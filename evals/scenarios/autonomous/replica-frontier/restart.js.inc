const e=Object.freeze({space:'a:b',key:'c',clock:Object.freeze({z:0}),op:'x',body:''});
const l={space:'a',key:'b:c',device:'__proto__',seq:1,body:null,op:'j'};
const rows=run([e],[[l]]);return [rows,rows[0]!==e,rows[0].clock!==e.clock]