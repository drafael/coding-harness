import type { Contract } from './contract.ts';
import { drain } from './drain.ts';
export const service:Contract = send => {
  const queues=new Map<string,string[]>();
  return {
    push(tenant,job) { queues.set(tenant,[...(queues.get(tenant) ?? []),job]); },
    async flush(tenant) { await drain(queues.get(tenant) ?? [], job=>send(tenant,job)); }
  };
};