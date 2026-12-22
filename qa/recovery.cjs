const {make, browser, save, wrap}=require('./utils.cjs');
const {origin}=require('./urls.cjs');
const assert=require('node:assert/strict');
const results=[];
wrap(async()=>{
 const b=await browser();
 try{
  for(const [width,touch] of [[1440,false],[390,true]]){
   const p=await make(b,width,touch?844:900,touch,{reducedMotion:'reduce'});
   const record={width,ok:false};
   try{
    await p.route('**/assets/island/index.html',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><script>parent.postMessage({type:"island:error"},location.origin)</script>'}),{times:1});
    await p.goto(origin+'/work/island/explore/');await p.locator('.island-status button:visible').waitFor();
    assert.equal(await p.locator('iframe').count(),0);
    await p.clickUI('.island-status button');
    await p.locator('iframe:not([inert])').waitFor({timeout:52000});
    await p.frameLocator('iframe').locator('canvas').first().waitFor({timeout:13000});
    assert(await p.locator('.island-tour').isEnabled());record.sceneRetried=true;
    await p.goto(origin+'/work/paige/');await p.wait(200);
    const video=p.locator('video').first(),play=p.locator('[data-video-play]').first();
    const src=new URL(await video.getAttribute('data-src'),origin).href;
    await p.route(src,r=>r.abort('failed'),{times:1});
    await p.clickUI(play);
    await p.locator('.detail-video-error').waitFor();
    await p.clickUI(play);
    await p.waitForFunction(()=>document.querySelector('video').currentTime>0);
    assert.equal(await p.locator('.detail-video-error').count(),0);
    record.videoRetried=true;
    const errors=p.err.filter(s=>!s.includes(src));assert.deepEqual(errors,[]);record.ok=true;
   }catch(e){record.reason=e.message.slice(0,227);record.errors=p.err}
   finally{results.push(record);save('recovery',results);console.log(JSON.stringify(record).slice(0,310));await p.context().close()}
  }
 }finally{await b.close()}
 if(results.some(r=>!r.ok))process.exitCode=1;
});
