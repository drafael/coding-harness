const item=JSON.parse(process.env.RESPONSE);
console.log(JSON.stringify({iid:73,web_url:'https://example.invalid/73',state:'opened',target_branch:'main',approvals_left:0,...item}));