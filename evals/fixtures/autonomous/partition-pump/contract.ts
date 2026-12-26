export type Job={id:string;sent:boolean};
export type IO={send:(key:string,id:string)=>Promise<void>;commit:(key:string,id:string)=>Promise<void>};
export type Work=(key:string,q:Job[],io:IO,live:()=>boolean)=>Promise<void>;
export type Contract=(io:IO)=>{put:(key:string,id:string)=>void;flush:(key:string)=>Promise<void>;revoke:(key:string)=>void};