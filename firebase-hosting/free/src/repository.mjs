import {collection,doc,getDoc,getDocs,runTransaction,serverTimestamp,setDoc,query,orderBy,limit,updateDoc,where,startAfter,getCountFromServer} from 'firebase/firestore';
import {defaultDesign,notaDesign} from './nota-design.mjs';
import {OWNER,invoiceInput,party} from './core.mjs';
export function workspace(db,user) {
  return user.uid===OWNER ? db : doc(db,'workspaces',user.uid);
}
const scoped = ref => ref.type==='document';
const database = ref => scoped(ref) ? ref.firestore : ref;
const emptySeller = {name:'',company:'',address:'',city:'',iban:''};
export async function initializeWorkspace(ref) {
  if(!scoped(ref))return;
  await runTransaction(database(ref),async tx=>{
    const sequence=doc(ref,'settings','sequence');
    const counter=doc(ref,'settings','customers');
    const [sequenceDoc,counterDoc]=await Promise.all([tx.get(sequence),tx.get(counter)]);
    if(!sequenceDoc.exists()&&!counterDoc.exists()){
      tx.set(sequence,{next_number:1,latest_date:'2000-01-01'});
      tx.set(counter,{next_id:1});
    }else if(!sequenceDoc.exists()||!counterDoc.exists())throw new Error('De tellers van deze administratie zijn onvolledig. Neem contact op met de beheerder.');
  });
}
export async function openSession(db,user) {
  const token=await user.getIdTokenResult();
  await setDoc(doc(db,'sessions',user.uid+'-'+token.claims.auth_time),{auth_time:Number(token.claims.auth_time),last_seen:serverTimestamp()});
  return Number(token.claims.auth_time)*1000;
}
export async function loadHours(db) {
  const [entries, rate] = await Promise.all([
    getDocs(query(collection(db,'work_entries'),orderBy('date','desc'))), getDoc(doc(db,'settings','hourly_rate'))
  ]);
  return {entries:entries.docs.map(d=>({...d.data(),id:d.id})),rate:rate.data()?.rate_cents ?? 3000};
}
export async function saveWork(db,id,entry) {
  await runTransaction(database(db),async tx=>{
    const ref=doc(db,'work_entries',id);
    if ((await tx.get(ref)).exists()) return;
    tx.set(ref,entry);
    tx.set(doc(db,'settings','hourly_rate'),{rate_cents:entry.rate_cents});
  });
}
const requestPageSize=100;
export async function loadInbox(db,cursor=null) {
  if(scoped(db))return {requests:[],requestCursor:null,unreadCount:0};
  const inbox=collection(db,'contact_requests');
  const [page,unread]=await Promise.all([
    getDocs(query(inbox,orderBy('created_at','desc'),...(cursor?[startAfter(cursor)]:[]),limit(requestPageSize+1))),
    getCountFromServer(query(inbox,where('status','==','new')))
  ]);
  const docs=page.docs.slice(0,requestPageSize);
  return {
    requests:docs.map(d=>({...d.data(),id:d.id})),
    requestCursor:page.size>requestPageSize?docs.at(-1):null,
    unreadCount:unread.data().count
  };
}
export async function load(db) {
  const [customers,invoices,seller,sequence,inbox,hours,design]=await Promise.all([
    getDocs(query(collection(db,'customers'),orderBy('id'))),getDocs(query(collection(db,'invoices'),orderBy('number','desc'),limit(200))),
    getDoc(doc(db,'settings','seller')),getDoc(doc(db,'settings','sequence')),loadInbox(db),loadHours(db),getDoc(doc(db,'settings','design'))
  ]);
  if((!scoped(db)&&!seller.exists())||!sequence.exists())throw new Error('Je administratie wordt nog overgezet. Probeer het later opnieuw.');
  return {design:design.data()??(scoped(db)?defaultDesign:null),hours,customers:customers.docs.map(d=>d.data()),invoices:invoices.docs.map(d=>d.data()),seller:seller.data()??emptySeller,sequence:sequence.data(),...inbox};
}
export async function createInvoice(db,raw) {
  const input=invoiceInput(raw);
  const execute=()=>runTransaction(database(db),async tx=>{
    const keyRef=doc(db,'requests',input.request_key);const duplicate=await tx.get(keyRef);
    if(duplicate.exists()) {
      const existing=await tx.get(doc(db,'invoices',String(duplicate.data().number)));
      if(!existing.exists())throw new Error('Deze aanvraag moet worden gecontroleerd. Maak geen tweede nota.');
      return existing.data();
    }
    const customer=await tx.get(doc(db,'customers',String(input.customer_id)));
    const sequence=await tx.get(doc(db,'settings','sequence'));const seller=await tx.get(doc(db,'settings','seller'));
    const design=(await tx.get(doc(db,'settings','design'))).data()??(scoped(db)?defaultDesign:null);
    if(!customer.exists())throw new Error('Selecteer een opgeslagen klant.');
    if(!sequence.exists()||!seller.exists())throw new Error('Je administratie is nog niet beschikbaar.');
    const number=sequence.data().next_number;
    if (raw.work_id) {
      const ref=doc(db,'work_entries',raw.work_id);
      const entry=(await tx.get(ref)).data();
      if (!entry || entry.invoice_number !== null) throw new Error('Deze uren zijn al gefactureerd of niet meer beschikbaar.');
      if (entry.customer_id !== input.customer_id || entry.amount_cents !== input.subtotal_cents) throw new Error('Controleer de klant en het bedrag van deze uren.');
      tx.update(ref,{invoice_number:number});
    }
    if(input.date<sequence.data().latest_date)throw new Error('De datum mag niet vóór de vorige nota liggen.');
    const invoice={...input,...(raw.work_id?{work_id:raw.work_id}:{}),...(design?{design}:{}),number,customer:customer.data(),seller:seller.data(),created_at:serverTimestamp(),original_file:null};
    tx.set(doc(db,'invoices',String(number)),invoice);tx.set(keyRef,{number});
    tx.set(doc(db,'settings','sequence'),{next_number:number+1,latest_date:input.date});return invoice;
  });
  for(let attempt=0;attempt<3;attempt++){
    try{return await execute();}catch(error){
      // Concurrent counter changes can fail the rule comparison before an
      // aborted transaction is reported. Reuse the original idempotency key.
      if(error.code!=='permission-denied'||attempt===2)throw error;
      await new Promise(resolve=>setTimeout(resolve,50*(attempt+1)));
    }
  }
}
export async function saveCustomer(db,raw,id) {
  const data=party(raw);
  return runTransaction(database(db),async tx=>{
    if(id) {const ref=doc(db,'customers',String(id));if(!(await tx.get(ref)).exists())throw new Error('Deze klant bestaat niet meer.');tx.set(ref,{id,...data});return id;}
    const ref=doc(db,'settings','customers');const counter=await tx.get(ref);const next=counter.data().next_id;
    tx.set(doc(db,'customers',String(next)),{id:next,...data});tx.set(ref,{next_id:next+1});return next;
  });
}
export const saveDesign=(ref,raw)=>setDoc(doc(ref,'settings','design'),notaDesign(raw));
export const saveSeller=(db,raw)=>setDoc(doc(db,'settings','seller'),party(raw,true));
export const markRequest=(db,id,status)=>updateDoc(doc(db,'contact_requests',id),{status});
export async function exportBackup(db) {
  const [customers,invoices,seller,sequence,requests,files,hours]=await Promise.all([
    getDocs(collection(db,'customers')),getDocs(collection(db,'invoices')),getDoc(doc(db,'settings','seller')),getDoc(doc(db,'settings','sequence')),scoped(db)?{docs:[]}:getDocs(collection(db,'contact_requests')),scoped(db)?{docs:[]}:getDocs(collection(db,'files')),loadHours(db)
  ]);
  const design=(await getDoc(doc(db,'settings','design'))).data()??(scoped(db)?defaultDesign:null);
  return {design,hours,format:'jimdesigns-firebase-v1',exported_at:new Date().toISOString(),next_number:sequence.data().next_number,seller:seller.data(),customers:customers.docs.map(d=>d.data()),invoices:invoices.docs.map(d=>d.data()),contact_requests:requests.docs.map(d=>({id:d.id,...d.data()})),files:files.docs.map(d=>({id:d.id,...d.data()}))};
}
export const findInvoice=async(ref,number)=>(await getDoc(doc(ref,'invoices',String(number)))).data();
export async function historicalPdf(db,name) {
  const result=await getDoc(doc(db,'files',name));
  if(!result.exists())throw new Error('De oorspronkelijke PDF is niet beschikbaar. Probeer het opnieuw.');
  const file=result.data();const bytes=Uint8Array.from(atob(file.base64),c=>c.charCodeAt(0));
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(b=>b.toString(16).padStart(2,'0')).join('');
  if(hash!==file.sha256)throw new Error('De oorspronkelijke PDF moet worden gecontroleerd.');return bytes;
}
