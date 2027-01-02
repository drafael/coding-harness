async function inspect(o){process.env.RESPONSE=JSON.stringify(o);try{
  const r=await adapter.observeChangeRequest('.',{id:'73',provider:'gitlab',url:'https://example.invalid/73'});
  return [r.headCommit,r.approved,r.state,r.baseBranch];
}catch(e){return e.code??'unknown'}}