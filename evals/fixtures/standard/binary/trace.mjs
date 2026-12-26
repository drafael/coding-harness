const bytes = Buffer.from([1,2,3,4]);
const view = bytes.slice(1,3);
const copy = Uint8Array.from(view);
bytes.copy(bytes,1,0,3);
view[0] += 255;
const word = new DataView(view.buffer,view.byteOffset,2);
console.log(JSON.stringify([[...bytes],[...copy],word.getUint16(0),word.getUint16(0,true)]));