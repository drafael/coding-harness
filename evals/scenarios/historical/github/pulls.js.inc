if(args[0]==='repo')console.log(JSON.stringify({nameWithOwner:'sample/widget'}));
else if(args[0]==='pr'&&args[1]==='create'){
  process.env.CREATES=String(Number(process.env.CREATES??0)+1);
  console.log('https://example.invalid/99');
}
else if(args[0]==='pr'&&args[1]==='list')console.log('[]');
else if(args[0]==='api'&&args.includes('repos/sample/widget/pulls')&&args.includes('GET')&&args.includes('state=all')&&args.includes('per_page=100')){
  const page=Number(args.find(a=>a.startsWith('page='))?.slice(5));
  if(!(page===1||page===2))throw Error('Unexpected page');