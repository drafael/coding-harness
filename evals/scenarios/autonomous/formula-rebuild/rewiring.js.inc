const log=[],s=run(k=>log.push(k)),refs=['x','y','x'];
s.apply([['sum',refs],['y',['z']],['x',['z']],['z',2],['unrelated',[]]]);refs.length=0;
const first=s.read('sum');log.length=0;s.apply([['z',8],['z',3],['x',10]]);
const next=[s.read('sum'),log.splice(0).sort()];s.apply([['z',3]]);
return [first,next,s.read('sum'),s.read('unrelated'),log.sort(),run(()=>{}).read('x')]