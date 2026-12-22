import { chapterOwners } from './article.mjs';
import { urls } from './routes.mjs';
import notes from '../content/notes.json' with { type: 'json' };

// Fragment identifiers do not reach the web server. Translate old bookmarks before paint.
export const compatScript = `(()=>{
 if(location.pathname!=='/'&&location.pathname!=='/index.html')return;
 const urls=${JSON.stringify(urls)},owners=${JSON.stringify(chapterOwners())};
 const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
 function bridge(){
  let h;try{h=decodeURIComponent(location.hash.slice(1))}catch{h='next'}
  const work=()=>location.replace('/#work');
  if(!h||['work','writing','home','life','contact','about','main-content'].includes(h))return;
  if(h==='next')return work();
  if(['archive','human','signal'].includes(h))return location.replace('/'+h+'/');
  if(has(owners,h)){
    if(!owners[h])return work();
    h='project/'+owners[h]+'/'+h;
  }
  if(/^flowsec-/.test(h))return work();
  if(!h.startsWith('project/'))return;
  let [,id,key,extra]=h.split('/');
  if(!has(urls,id))return work();
  if(extra!==undefined)key='';
  if(id==='island'&&['tour','explore'].includes(key))return location.replace(urls[id]+key+'/');
  if(id==='island'&&key==='island-search')key=${JSON.stringify(notes[0].id)};
  const target=key&&/^[a-zA-Z0-9_-]+$/.test(key)?'#'+key.replace(/-en-(\\d+)$/,'-$1'):'';
  location.replace(urls[id]+target);
 }
 bridge();addEventListener('hashchange',bridge);
})();`;
