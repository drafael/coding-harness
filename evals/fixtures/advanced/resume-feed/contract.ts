export type Row=readonly [time:number,id:string,hidden:boolean];
export type Cursor=readonly [number,string];
export type Contract=(rows:readonly Row[],limit:number,after:Cursor|null)=>{ids:string[];next:Cursor|null};