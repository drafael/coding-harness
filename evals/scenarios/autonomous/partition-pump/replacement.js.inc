const log=[],start={},release={};const gates=['old','new'].map(id=>new Promise(r=>{start[id]=r}));
const b=run({async send(k,id){log.push('s'+id);start[id]();await new Promise(r=>release[id]=r)},async commit(k,id){log.push('c'+id)}});
b.put('p','old');const old=b.flush('p');await gates[0];b.revoke('p');b.put('p','new');const fresh=b.flush('p');await gates[1];
release.old();await old;const again=b.flush('p');release.new();await fresh;return [fresh===again,log]