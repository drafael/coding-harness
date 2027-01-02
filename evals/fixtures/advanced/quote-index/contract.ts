export type Quote=readonly [string,number,number];
export type Contract=(rows:readonly Quote[])=> (symbol:string,time:number)=>number|null;