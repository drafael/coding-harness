import { run } from './consumer.ts';
export async function reproduce() {const closed=[];const p=run(async label=>({label}),r=>closed.push(r.label));const h=await p.acquire('a').ready;h.release();h.release();return closed
}