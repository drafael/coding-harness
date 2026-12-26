export type Send = (tenant:string, job:string) => Promise<void>;
export type Outbox = { push(tenant:string,job:string):void; flush(tenant:string):Promise<void> };
export type Contract = (send:Send) => Outbox;