const markers=new Map();
export const mkdtemp=async()=>{markers.clear();return '/fake'};
export const chmod=async()=>{},writeFile=async()=>{};
export const readFile=async file=>{if(!markers.has(file))throw Error('ENOENT');return markers.get(file)};
export async function runChecked({executable,arguments:args}){
  if(executable!==__COMMAND__)throw Error('Unexpected executable');
  let stdout='';
  const console={log:value=>{stdout+=value+'\n'}};
  const writeFileSync=(file,value)=>markers.set(file,value);
  __RESPOND__
  return {stdout,stderr:'',exitCode:0,truncated:false};
}