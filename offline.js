/* Ferreira Estoque — cache e fila offline.
   Os movimentos pendentes são enviados uma única vez usando movimentacoes.offline_ref.
   O cadastro/edição de produtos e câmaras continua exigindo internet. */
(function(){
 "use strict";
 const DB="ferreira-offline-cache-v1", STORE="responses", QUEUE="movements";
 let dbPromise=null, syncing=false;
 const originalFetch=window.fetch.bind(window);
 function openDb(){
  if(dbPromise)return dbPromise;
  dbPromise=new Promise(function(resolve,reject){
   if(!window.indexedDB){reject(new Error("IndexedDB indisponível"));return;}
   const req=indexedDB.open(DB,1);
   req.onupgradeneeded=function(){const d=req.result;if(!d.objectStoreNames.contains(STORE))d.createObjectStore(STORE,{keyPath:"key"});if(!d.objectStoreNames.contains(QUEUE))d.createObjectStore(QUEUE,{keyPath:"offline_ref"});};
   req.onsuccess=function(){resolve(req.result);};req.onerror=function(){reject(req.error);};
  });
  return dbPromise;
 }
 async function put(store,value){const d=await openDb();return new Promise(function(resolve,reject){const tx=d.transaction(store,"readwrite");tx.objectStore(store).put(value);tx.oncomplete=function(){resolve();};tx.onerror=function(){reject(tx.error);};});}
 async function get(store,key){const d=await openDb();return new Promise(function(resolve,reject){const r=d.transaction(store,"readonly").objectStore(store).get(key);r.onsuccess=function(){resolve(r.result||null);};r.onerror=function(){reject(r.error);};});}
 async function all(store){const d=await openDb();return new Promise(function(resolve,reject){const r=d.transaction(store,"readonly").objectStore(store).getAll();r.onsuccess=function(){resolve(r.result||[]);};r.onerror=function(){reject(r.error);};});}
 async function del(store,key){const d=await openDb();return new Promise(function(resolve,reject){const tx=d.transaction(store,"readwrite");tx.objectStore(store).delete(key);tx.oncomplete=function(){resolve();};tx.onerror=function(){reject(tx.error);};});}
 function isSupabaseRest(url){return url.origin==="https://hmfnouryuufjkgwzygpm.supabase.co"&&url.pathname.indexOf("/rest/v1/")===0;}
 function ref(){return window.crypto&&crypto.randomUUID?crypto.randomUUID():"offline-"+Date.now()+"-"+Math.random().toString(16).slice(2);}
 function jsonResponse(data,status){return new Response(data==null?null:JSON.stringify(data),{status:status||200,headers:{"Content-Type":"application/json; charset=utf-8"}});}
 async function queuePayload(payload){
  window.FerreiraLastMovementQueued=true;
  const rows=Array.isArray(payload)?payload:[payload];
  for(const row of rows){if(!row.offline_ref)row.offline_ref=ref();row._ferreira_queued_at=new Date().toISOString();await put(QUEUE,row);}
  updateBanner();
 }
 async function pending(){return all(QUEUE);}
 function applyPending(url,body,queue){
  let rows;try{rows=JSON.parse(body);}catch(e){return body;}
  if(!Array.isArray(rows))return body;
  if(url.pathname.endsWith("/estoque")){
   const map=new Map(rows.map(function(r){return [Number(r.produto_id)+":"+Number(r.camara_id),Object.assign({},r,{quantidade:Number(r.quantidade||0)})];}));
   function change(pid,cid,delta){if(!cid)return;const k=Number(pid)+":"+Number(cid);const row=map.get(k)||{produto_id:Number(pid),camara_id:Number(cid),quantidade:0};row.quantidade=Number(row.quantidade||0)+delta;map.set(k,row);}
   queue.forEach(function(m){const q=Number(m.quantidade||0);if(m.tipo==="entrada")change(m.produto_id,m.destino_id,q);else if(m.tipo==="saida"||m.tipo==="perda")change(m.produto_id,m.origem_id,-q);else if(m.tipo==="transferencia"){change(m.produto_id,m.origem_id,-q);change(m.produto_id,m.destino_id,q);}});
   const chamberMatch=url.search.match(/[?&]camara_id=eq\.([^&]+)/);
   let result=Array.from(map.values());if(chamberMatch){const id=Number(decodeURIComponent(chamberMatch[1]));result=result.filter(function(r){return Number(r.camara_id)===id;});}
   return JSON.stringify(result);
  }
  if(url.pathname.endsWith("/movimentacoes")){
   const additions=queue.map(function(m){return {id:"offline:"+m.offline_ref,produto_id:m.produto_id,tipo:m.tipo,quantidade:m.quantidade,origem_id:m.origem_id||null,destino_id:m.destino_id||null,observacao:m.observacao||null,registrado_por:"Pendente neste aparelho",criado_em:m._ferreira_queued_at,_pending:true};});
   return JSON.stringify(additions.concat(rows));
  }
  return body;
 }
 window.fetch=async function(input,init){
  let req;
  try{req=new Request(input,init);}catch(e){return originalFetch(input,init);}
  const url=new URL(req.url);
  if(!isSupabaseRest(url))return originalFetch(input,init);
  if(req.method==="GET"){
   const key=url.pathname+url.search;
   try{
    const response=await originalFetch(req);
    if(response.ok){const body=await response.clone().text();try{await put(STORE,{key:key,body:body,saved_at:new Date().toISOString(),content_type:response.headers.get("content-type")||"application/json"});const queue=await pending();if(queue.length){const projected=applyPending(url,body,queue);return new Response(projected,{status:response.status,headers:{"Content-Type":response.headers.get("content-type")||"application/json"}});}}catch(cacheError){console.warn("Cache offline indisponível; mantendo resposta online.",cacheError);}}
    return response;
   }catch(networkError){
    const saved=await get(STORE,key);if(!saved)throw networkError;
    let body=saved.body;
    const queue=await pending();
    body=applyPending(url,body,queue);
    return new Response(body,{status:200,headers:{"Content-Type":saved.content_type||"application/json"}});
   }
  }
  if(req.method==="POST"&&url.pathname.endsWith("/movimentacoes")){
   let bodyText=await req.clone().text(),payload;
   try{payload=JSON.parse(bodyText);}catch(e){return originalFetch(req);}
   if(!navigator.onLine){await queuePayload(payload);return jsonResponse(null,201);}
   window.FerreiraLastMovementQueued=false;
   const rows=Array.isArray(payload)?payload:[payload];
   rows.forEach(function(row){if(!row.offline_ref)row.offline_ref=ref();});
   const modified=new Request(req,{body:JSON.stringify(Array.isArray(payload)?rows:rows[0])});
   try{return await originalFetch(modified);}
   catch(networkError){await queuePayload(rows);return jsonResponse(null,201);}
  }
  return originalFetch(req);
 };
 function banner(){
  let el=document.getElementById("ferreiraOfflineStatus");
  if(!el){el=document.createElement("div");el.id="ferreiraOfflineStatus";el.setAttribute("role","status");el.style.cssText="margin:10px 0;padding:11px 13px;border:2px solid #d8e4db;border-radius:12px;font:700 13px system-ui;background:#edf7ef;color:#075b32";const notice=document.getElementById("notice");if(notice&&notice.parentNode)notice.parentNode.insertBefore(el,notice.nextSibling);else document.body.insertBefore(el,document.body.firstChild);}
  return el;
 }
 async function updateBanner(){
  try{
   const items=await pending(),count=items.length,el=banner();
   if(!navigator.onLine){el.style.background="#fff5df";el.style.color="#704b00";el.style.borderColor="#e8c56c";el.textContent="📴 SEM INTERNET · Últimos dados salvos neste aparelho. Movimentações aguardando sincronização: "+count+". Não limpe os dados do navegador.";}
   else if(count){
    const failed=items.find(function(m){return m._ferreira_sync_error;});
    el.style.background=failed?"#fff0ed":"#fff5df";el.style.color=failed?"#8a2418":"#704b00";el.style.borderColor=failed?"#e2a49b":"#e8c56c";
    el.textContent=failed?"⚠️ "+count+" movimentação(ões) pendentes. O banco recusou uma delas: "+String(failed._ferreira_sync_error).slice(0,180)+". Confira o histórico/estoque; não apague os dados deste aparelho.":"🔄 "+count+" movimentação(ões) aguardando sincronização com o banco.";
   }
   else{el.style.background="#edf7ef";el.style.color="#075b32";el.style.borderColor="#b8d9c0";el.textContent="🟢 Conectado · Sem movimentações pendentes.";setTimeout(function(){if(el.parentNode&&navigator.onLine)el.remove();},5000);}
  }catch(e){}
 }
 async function sync(){
  if(syncing||!navigator.onLine)return;
  const client=window.FerreiraSupabaseClient;if(!client)return;
  const auth=await client.auth.getSession();if(!auth.data||!auth.data.session)return;
  syncing=true;
  try{
   const items=(await pending()).sort(function(a,b){return String(a._ferreira_queued_at||"").localeCompare(String(b._ferreira_queued_at||""));});
   for(const item of items){
    if(!navigator.onLine)break;
    const payload={produto_id:item.produto_id,tipo:item.tipo,quantidade:item.quantidade,origem_id:item.origem_id||null,destino_id:item.destino_id||null,observacao:item.observacao||null,offline_ref:item.offline_ref};
    const result=await client.from("movimentacoes").insert(payload);
    if(result.error){
     if(result.error.code==="23505"){
      const check=await client.from("movimentacoes").select("id").eq("offline_ref",item.offline_ref).maybeSingle();
      if(!check.error&&check.data){await del(QUEUE,item.offline_ref);continue;}
     }
     item._ferreira_sync_error=(result.error.message||"Erro sem descrição")+(result.error.code?" (código "+result.error.code+")":"");
     await put(QUEUE,item);
     console.error("Ferreira offline: envio recusado",result.error);break;
    }
    await del(QUEUE,item.offline_ref);
   }
   await updateBanner();
   if((await pending()).length===0&&items.length&&document.getElementById("refreshBtn"))document.getElementById("refreshBtn").click();
  }catch(e){console.warn("Ferreira offline sync",e);}
  finally{syncing=false;updateBanner();}
 }
 window.addEventListener("online",function(){updateBanner();sync();});
 window.addEventListener("offline",updateBanner);
 document.addEventListener("DOMContentLoaded",function(){updateBanner();});
 window.addEventListener("load",function(){updateBanner();if(navigator.onLine)sync();});
 window.FerreiraOffline={pending:pending,sync:sync,updateBanner:updateBanner};
})();