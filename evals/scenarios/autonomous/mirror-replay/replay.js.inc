const put=(revision,value)=>({tenant:'A',id:'z',revision,value});
const del={owner:'A',key:'z',seq:5};
const batches=[[put(5,'stale'),del],[put(5,'late'),put(4,'older')]];
const first=run([put(3,'old')],batches);
return [first,run(first,batches),run(first,[[put(6,'back'),del,put(6,'last')]])];