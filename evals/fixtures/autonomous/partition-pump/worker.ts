import type {Work} from './contract.ts';
export const drain:Work=async(k,q,io,live)=>{
  while(q.length && live()){
    const job=q[0];
    await io.send(k,job.id);
    await io.commit(k,job.id);
    q.shift();
  }
};