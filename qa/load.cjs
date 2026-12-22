const {make, browser, save, wrap}=require('./utils.cjs');
const {origin,all}=require('./urls.cjs');
const results=[];
wrap(async()=>{
 const b=await browser('chrome');
 try{
  for(const width of [390,1440]){
   for(const [id,url] of Object.entries(all)){
    const p=await make(b,width,width===390?844:1000,width===390);
    try{
      const cdp=await p.context().newCDPSession(p);
      await cdp.send('Network.enable');await cdp.send('Network.setCacheDisabled',{cacheDisabled:true});
      let bytes=0,requests=0,external=[],media=[];
      cdp.on('Network.loadingFinished',ev=>{bytes+=ev.encodedDataLength;requests++});
      p.on('request',req=>{
        if(!req.url().startsWith(origin)&&/^https?:/.test(req.url()))external.push(req.url());
        if(req.resourceType()==='media'||req.url().includes('/assets/island/index.html'))media.push(req.url())
      });
      await p.addInitScript(()=>{
       window.changes=[];
       new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)window.changes.push(e.value)}).observe({type:'layout-shift',buffered:true});
      });
      await p.goto(origin+url,{waitUntil:'load'});await p.wait(800);
      const shift=await p.evaluate(()=>window.changes.reduce((a,b)=>a+b,0));
      const ok=shift<0.1&&bytes<3*1024*1024&&!media.length&&!p.err.length&&!external.length;
      const result={width,id,url,bytes,requests,shift,media,external,errors:p.err,ok};
      results.push(result);save('load',results);
      if(!ok)console.log(id,width,JSON.stringify(result).slice(0,240));
    } finally{await p.context().close()}
   }
  }
 }finally{await b.close()}
 console.log(results.filter(r=>r.ok).length+'/'+results.length);
 if(results.some(r=>!r.ok))process.exitCode=1;
});
