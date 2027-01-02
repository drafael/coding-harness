export type Clock = Readonly<Record<string,number>>;
export type Change = {space:string; key:string; op:string; clock:Clock; body:string|null};
export type Old = Omit<Change,'clock'> & {device:string; seq:number};
export type Contract = (base:readonly Change[], pages:readonly (readonly (Change|Old)[])[]) => Change[];