export type Span=readonly [number,number];
export type Request={at:number;id:string;until:number;ranges:readonly Span[];legacy?:boolean};
export type Contract=(events:readonly Request[],now:number)=>{accepted:boolean[];holds:[string,number,number][]};