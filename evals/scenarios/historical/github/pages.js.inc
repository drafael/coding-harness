
      if(process.env.CASE==='invalid')console.log('{}');
      else if(page===1)console.log(JSON.stringify(Array.from({length:100},(_,i)=>({number:i+1,html_url:'decoy',body:i===0?null:i%2?'Autopilot-Run: R9':'Autopilot-Item: I8'}))));
      else console.log(JSON.stringify(process.env.CASE==='missing'?[]:[{number:481,html_url:'https://example.invalid/481',body:'Autopilot-Item: I8\nAutopilot-Run: R9'}]));
    }