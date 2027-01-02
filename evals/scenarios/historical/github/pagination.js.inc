const request={repositoryRoot:'.',runId:'R9',itemId:'I8',headBranch:'feature',baseBranch:'main',expectedHeadCommit:'abc',title:'test',body:'body'};const results=[];
for(const mode of ['match','missing','invalid']){
  process.env.CASE=mode;
  process.env.CREATES='0';
  let id;
  try{id=(await adapter.createChangeRequest(request)).id}
  catch(e){id=e.code}
  results.push([id,Number(process.env.CREATES)]);
}
return results