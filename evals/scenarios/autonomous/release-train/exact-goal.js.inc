const m=(id,need,drop,add)=>({id,need,block:[],drop,add,risk:0,cost:0});
const moves=[m('split',['a,b'],['a,b'],['a','b']),m('arm',['a'],[],['ready']),m('switch',['ready','b'],['ready','b'],['c'])];
return [run(['a,b'],['ready','c','a'],moves),run(['a,b'],['a'],moves),run(['a','a'],['a'],moves)]