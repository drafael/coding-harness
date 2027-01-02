export type Cell=number|readonly string[];
export type Edges=ReadonlyMap<string,readonly string[]>;
export type Contract=(computed:(id:string)=>void)=>{
  apply:(batch:readonly (readonly [string,Cell|null])[])=>void;
  read:(id:string)=>number|null;
};