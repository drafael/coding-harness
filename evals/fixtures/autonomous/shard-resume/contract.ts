export type Row={time:number;id:string;rev:number;gone?:boolean;label:string};
export type Read=(shard:number,token:string|null)=>Promise<{row:Row;next:string}|null>;
export type Contract=(read:Read,cursors:readonly (string|null)[],limit:number)=>Promise<{items:Row[];cursors:(string|null)[]}>;