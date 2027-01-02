const h=(id,until,...ranges)=>({at:1,id,until,ranges});
return run([h('z',9,[10,15]),h('b',8,[2,4]),h('a',6,[0,2],[4,10]),h('b',0),h('z',7,[8,16]),h('c',1,[2,3]),h('d',10,[2,4])],6)