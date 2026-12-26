export type Entry = { tenant:string; id:string; revision:number; value:string|null };
export type Legacy = { owner:string; key:string; seq:number; text?:string };
export type Batch = readonly (Entry|Legacy)[];
export type Contract = (snapshot:readonly Entry[], batches:readonly Batch[]) => Entry[];