const m=(id,a,b,risk,cost)=>({id,need:[a],block:[],drop:[a],add:[b],risk,cost});
const moves=[m('quiet','s','b',1,50),m('cheap','s','b',3,1),m('finish','b','t',4,2),m('direct','s','t',5,0)];
return [run(['s'],['b'],moves),run(['s'],['t'],moves)]