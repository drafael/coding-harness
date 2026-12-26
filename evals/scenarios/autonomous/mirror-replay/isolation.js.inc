const a=Object.freeze({tenant:'t',id:'a',revision:11,value:'old'});
const b=Object.freeze({...a,id:'b',value:'new'});
const snapshot=Object.freeze([a]);
const changes=Object.freeze([Object.freeze([b,{...a,revision:9,value:null}])]);
const result=run(snapshot,changes);
return [result.map(x=>x.value),result[0]!==a,result[1]!==b,run([],[])]