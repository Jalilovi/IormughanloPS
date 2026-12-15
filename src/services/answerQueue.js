// One durable snapshot per owner/session. A late acknowledgement cannot erase a newer edit.
let database;
function open(){
  if(!database)database=new Promise((resolve,reject)=>{
    const req = indexedDB.open('ips-answers-v2',1);
    req.onupgradeneeded=()=>req.result.createObjectStore('pending',{keyPath:['owner','session']});
    req.onsuccess=()=>resolve(req.result);
    req.onerror=()=>reject(req.error);
  }).catch(error=>{database=null;throw error});
  return database;
}
async function transaction(fn){
  const db=await open();
  return new Promise((resolve,reject)=>{
    const tx=db.transaction('pending','readwrite');
    const result=fn(tx.objectStore('pending'));
    tx.oncomplete=()=>resolve(result?.result);
    tx.onabort=()=>reject(tx.error);
  });
}
export const enqueue = item => transaction(store=>store.put(item));
export const pending = owner => transaction(store=>store.getAll(IDBKeyRange.bound([owner,''],[owner,'\uffff'])));
export const acknowledge = item => transaction(store=>{
  const key=[item.owner,item.session];
  const lookup=store.get(key);
  lookup.onsuccess=()=>{if(lookup.result?.token===item.token)store.delete(key)};
});
