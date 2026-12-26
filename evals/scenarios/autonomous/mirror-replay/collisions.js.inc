const put=(owner,key,text)=>({owner,key,text,seq:0});
return run([],[[put('a:b','c',''),put('a','b:c','2'),put('__proto__','c','3')],
[put('a','b:c','4'),put('a:b','c','5'),put('a','x','')]])