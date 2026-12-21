import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const root = new URL('../', import.meta.url);
async function module(file) {
  const result = await build({entryPoints:[new URL(file,root).pathname],bundle:true,platform:'node',format:'esm',write:false});
  return import('data:text/javascript;base64,'+Buffer.from(result.outputFiles[0].text).toString('base64'));
}
const core = await module('src/revenue/core.ts');
const {handle} = await module('../revenue-worker/src/index.ts');
const {RevenueApi} = await module('../revenue-worker/src/klaviyo.ts');
const row=(type,id,message,cents,orders)=>({groupings:{[`${type}_id`]:id,[`${type}_message_id`]:message,send_channel:'email'},statistics:{conversion_value:cents/100,conversions:orders}});

test('flow messages and welcome versions count once; all filter combinations and CSV match',()=>{
  const rows=[...core.aggregateRevenue([row('campaign','c','c1',2995,1),row('campaign','c','c2',5,1)],'campaign'),...core.aggregateRevenue([row('flow','w1','a',1000,1),row('flow','w2','b',2000,1),row('flow','cart','c',4000,2)],'flow')];
  for(const campaigns of [false,true])for(const flows of [false,true])for(const welcome of [false,true]){
    const selected=core.selectRevenue(rows,{campaigns,flows,welcome,welcomeIds:['w1','w2'],excluded:[]});
    assert.equal(core.revenueTotal(selected).cents,(campaigns?3000:0)+(flows?4000+(welcome?3000:0):0));
  }
  assert.equal(core.revenueTotal(core.selectRevenue(rows,{campaigns:true,flows:true,welcome:true,welcomeIds:[],excluded:['flow:cart']})).cents,6000);
  const duplicate=row('flow','w','m',10,1);assert.throws(()=>core.aggregateRevenue([duplicate,duplicate],'flow'),/dubbel/);
  assert.throws(()=>core.aggregateRevenue([{...duplicate,statistics:{conversions:1,conversion_value:null}}],'flow'),/onvolledige/);
  const csv=core.revenueCsv({start:'2026-10-01',end:'2026-10-31',fetchedAt:'2026-11-10T08:00:00Z',metadata:{timezone:'Europe/Amsterdam',currency:'EUR'}},[{id:'x',type:'flow',name:'=SUM(1,2)',cents:2995,orders:1}]);
  assert.match(csv,/'=SUM/);assert.match(csv,/29,95/);assert.match(csv,/Verzenddatum/);
});
test('inclusive dates, DST and leap years split without gaps or overlap',()=>{
  assert.deepEqual(core.revenueTimeframes('2026-03-29','2026-03-29','Europe/Amsterdam'),[{start:'2026-03-28T23:00:00.000Z',end:'2026-03-29T21:59:59.000Z'}]);
  assert.deepEqual(core.revenueTimeframes('2026-10-25','2026-10-25','Europe/Amsterdam'),[{start:'2026-10-24T22:00:00.000Z',end:'2026-10-25T22:59:59.000Z'}]);
  const chunks=core.revenueTimeframes('2024-01-01','2026-11-10','Europe/Amsterdam');
  for(let i=1;i<chunks.length;i++)assert.equal(Date.parse(chunks[i].start)-Date.parse(chunks[i-1].end),1000);
  assert.throws(()=>core.validateRevenueRange('2026-02-30','2026-03-02'));assert.throws(()=>core.validateRevenueRange('2026-11-10','2026-11-01'));
});
const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...await crypto.subtle.exportKey('jwk',keys.publicKey),kid:'test-key'};
const now=Math.floor(Date.now()/1000);
async function token(changes={}){
  const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
  const input=encode({alg:'RS256',kid:'test-key'})+'.'+encode({iss:'https://securetoken.google.com/jimdesigns',aud:'jimdesigns',sub:'jimdesigns-owner',iat:now,exp:now+3600,auth_time:now,...changes});
  return input+'.'+Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,Buffer.from(input))).toString('base64url');
}
function upstream({seen=Date.now(),sessionStatus=200}={}) {return async (url,options)=>{
  assert.equal(options.redirect,'manual');
  if(String(url).includes('service_accounts'))return Response.json({keys:[jwk]});
  if(String(url).includes('firestore.googleapis.com'))return Response.json({fields:{auth_time:{integerValue:String(now)},last_seen:{timestampValue:new Date(seen).toISOString()}}},{status:sessionStatus});
  throw Error('Unexpected upstream request');
};}
function request(jwt='',origin='https://jimdesigns.nl',part='status'){return new Request('https://worker.test/revenue?part='+part,{headers:{Origin:origin,...(jwt?{Authorization:'Bearer '+jwt}:{})}});}
test('anonymous, other UID, expired, wrong project, tampered token and idle sessions are denied',async()=>{
  const good=await token();
  assert.equal((await handle(request(),{},upstream())).status,401);
  for(const claims of [{sub:'other-owner'},{aud:'different-project'},{exp:now-1},{auth_time:now-28801}])assert.equal((await handle(request(await token(claims)),{},upstream())).status,401);
  const parts=good.split('.');const claims=JSON.parse(Buffer.from(parts[1],'base64url'));claims.exp+=100;parts[1]=Buffer.from(JSON.stringify(claims)).toString('base64url');
  assert.equal((await handle(request(parts.join('.')),{},upstream())).status,401);
  assert.equal((await handle(request(good),{},upstream({seen:Date.now()-1801000}))).status,401);
  assert.equal((await handle(request(good),{},upstream({sessionStatus:403}))).status,401);
  assert.equal((await handle(request(good,'https://evil.test'),{},upstream())).status,403);
  const success=await handle(request(good),{},upstream());assert.equal(success.status,200);assert.deepEqual(await success.json(),{connected:false});assert.match(success.headers.get('Cache-Control'),/no-store/);
  const missing=await handle(request(good,'https://jimdesigns.nl','metadata'),{},upstream());assert.equal(missing.status,503);assert.ok(!JSON.stringify(await missing.json()).includes('cents'));
});
test('Klaviyo pagination preserves metric and channel; rejects foreign links; cache isolates keys',async()=>{
  let calls=0;const bodies=[];
  const api=new RevenueApi({KLAVIYO_REPORTING_KEY:'synthetic-a'},undefined,async(url,options)=>{assert.equal(options.redirect,'manual');calls++;bodies.push(JSON.parse(options.body));return Response.json({data:{attributes:{results:[row('flow','f','m'+calls,10,1)]}},links:{next:calls===1?'https://a.klaviyo.com/api/flow-values-reports/?page_cursor=second':null}});});
  const one=await api.reportPage('flow','2026-10-01T00:00:00Z','2026-10-31T23:59:59Z','placed');
  await api.reportPage('flow','2026-10-01T00:00:00Z','2026-10-31T23:59:59Z','placed',one.value.next);assert.deepEqual(bodies[0],bodies[1]);assert.equal(bodies[0].data.attributes.filter,'equals(send_channel,"email")');
  assert.equal((await api.reportPage('flow','2026-10-01T00:00:00Z','2026-10-31T23:59:59Z','placed')).cached,true);assert.equal(calls,2);
  await assert.rejects(api.call('https://evil.test/api/metrics'),/rapportverwijzing/);assert.equal(calls,2);
  const denied=new RevenueApi({KLAVIYO_REPORTING_KEY:'synthetic-b'},undefined,async()=>new Response('',{status:403}));await assert.rejects(denied.call('metrics/'),/leesrechten/);
  const limited=new RevenueApi({KLAVIYO_REPORTING_KEY:'synthetic-c'},undefined,async()=>new Response('',{status:429,headers:{'Retry-After':'40'}}));await assert.rejects(limited.call('flow-values-reports/'),error=>error.status===429&&error.retryAfter===40);
});

test('upstream redirects are rejected without forwarding the private key',async()=>{
 let calls=0;
 const api=new RevenueApi({KLAVIYO_REPORTING_KEY:'synthetic-redirect'},undefined,async(url,options)=>{calls++;assert.equal(options.redirect,'manual');return new Response(null,{status:302,headers:{Location:'https://foreign.test/'}});});
 await assert.rejects(api.call('metrics/'),/niet ophalen/);assert.equal(calls,1);
});

test('the platform fetch function is invoked without a class receiver',async()=>{
 const api=new RevenueApi({KLAVIYO_REPORTING_KEY:'synthetic-native-fetch'},undefined,async function(url,options){assert.equal(this,undefined);assert.equal(options.redirect,'manual');return Response.json({data:[]});});
 assert.deepEqual(await api.call('metrics/'),{data:[]});
});

test('commission uses the chosen eligible revenue, rounds once and accepts Dutch percentages',()=>{
 const rows=[{id:'c',type:'campaign',name:'Campagne',cents:143096,orders:22},{id:'w',type:'flow',name:'Welkom',cents:103230,orders:17}];
 assert.equal(core.calculateRevenueCut(rows,'17').cents,41875);
 assert.equal(core.calculateRevenueCut(rows,'17','campaign').cents,24326);
 assert.equal(core.calculateRevenueCut(rows,'17','flow').cents,17549);
 const custom=core.calculateRevenueCut(rows,'17','custom',['campaign:c','flow:missing']);assert.equal(custom.cents,24326);assert.equal(custom.rows.length,1);
 assert.equal(core.calculateRevenueCut(rows,'17,50').cents,43107);assert.equal(core.calculateRevenueCut(rows,'17.50').cents,43107);
 assert.equal(core.calculateRevenueCut(rows,'0').cents,0);assert.equal(core.calculateRevenueCut(rows,'100').cents,246326);
 const excluded=core.selectRevenue(rows,{campaigns:true,flows:true,welcome:false,welcomeIds:['w'],excluded:[]});assert.equal(core.calculateRevenueCut(excluded,'17','flow').cents,0);
 assert.equal(core.calculateRevenueCut(rows,'17','custom',[]).cents,0);
 assert.equal(core.calculateRevenueCut([{...rows[0],cents:1},{...rows[1],cents:1}],'50').cents,1);
 assert.equal(core.calculateRevenueCut([{...rows[0],cents:-1}],'50').cents,-1);
 for(const raw of ['', '17,', '-1','101','100,01','17.555','Infinity','NaN','17%'])assert.throws(()=>core.calculateRevenueCut(rows,raw));
});
test('CSV records the exact commission percentage, base and selected component IDs',()=>{
 const rows=[{id:'c',type:'campaign',name:'Campagne',cents:143096,orders:22},{id:'w',type:'flow',name:'Welkom',cents:103230,orders:17}];
 const report={start:'2026-10-15',end:'2026-11-10',fetchedAt:'2026-11-10T17:00:00Z',metadata:{timezone:'Europe/Amsterdam',currency:'EUR'}};
 const csv=core.revenueCsv(report,rows,core.calculateRevenueCut(rows,'17','custom',['campaign:c']));
 assert.match(csv,/"Jouw cut \(%\)";"17,00"/);assert.match(csv,/"Cut berekend over";"1430,96"/);assert.match(csv,/"Onderdelen voor cut";"campaign:c"/);assert.match(csv,/"Jouw cut";"243,26"/);
});

test('invoice minimum raises a smaller commission to €250 and preserves larger commissions',()=>{
 for(const [cut,amount,minimumApplied] of [[0,25000,true],[1,25000,true],[24326,25000,true],[24999,25000,true],[25000,25000,false],[25001,25001,false],[41875,41875,false]])assert.deepEqual(core.revenueInvoiceAmount(cut),{amountCents:amount,minimumApplied});
 assert.deepEqual(core.revenueInvoiceAmount(24326,0),{amountCents:24326,minimumApplied:false});
 for(const value of [NaN,Infinity,25000.5,100000000])assert.throws(()=>core.revenueInvoiceAmount(value));
});

const fullSelection={campaigns:true,flows:true,welcome:true,welcomeIds:['welcome'],excluded:[]};
const singleReport={start:'2026-10-01',end:'2026-10-31',fetchedAt:'2026-12-01T10:00:00Z',metadata:{currency:'EUR',timezone:'Europe/Amsterdam'},rows:[{id:'c',type:'campaign',name:'Campagne',cents:143096,orders:22}]};
function invoice(report,rate='19',selection=fullSelection,scope='selection',ids=[]){
 const cut=core.calculateRevenueCut(core.selectRevenue(report.rows,selection),rate,scope,ids);
 return core.prepareRevenueInvoice(report,cut,selection);
}
test('cut-to-invoice drafts retain period and minimum explanation and reject foreign currency',()=>{
 const draft=invoice(singleReport,'17');
 assert.equal(draft.amountCents,25000);assert.equal(draft.cutCents,24326);assert.equal(draft.minimumApplied,true);
 assert.match(draft.description,/01-10-2026 t\/m 31-10-2026/);assert.match(draft.description,/minimumvergoeding €250,00 per maand/);
 const high=invoice({...singleReport,rows:[{...singleReport.rows[0],cents:246326}]},'17');
 assert.equal(high.amountCents,41875);assert.equal(high.minimumApplied,false);assert.ok(!high.description.includes('minimumvergoeding'));
 assert.throws(()=>invoice({...singleReport,metadata:{currency:'USD'}}),/euro/);
});
test('only full months that ended before the oldest response can be invoiced',()=>{
 const calendar=(start,end,asOf=singleReport.fetchedAt)=>core.completedRevenueMonths(start,end,'Europe/Amsterdam',asOf);
 assert.deepEqual(calendar('2023-12-01','2024-02-29'),[
   {start:'2023-12-01',end:'2023-12-31'},{start:'2024-01-01',end:'2024-01-31'},{start:'2024-02-01',end:'2024-02-29'}
 ]);
 assert.equal(calendar('2026-10-01','2026-10-31','2026-10-31T22:59:59Z').length,0);
 assert.equal(calendar('2026-10-01','2026-10-31','2026-10-31T23:00:00Z').length,1);
 for(const [start,end] of [['2026-10-15','2026-11-10'],['2026-10-02','2026-10-31'],['2026-10-01','2026-10-30'],['2026-12-01','2026-12-31']]){
   assert.throws(()=>invoice({...singleReport,start,end}),/kalendermaanden/);
 }
});
function multiReport(first,second){
 const months=[{start:'2026-10-01',end:'2026-10-31',rows:first},{start:'2026-11-01',end:'2026-11-30',rows:second}];
 return {...singleReport,months,end:months[1].end,rows:core.mergeRevenue([first,second])};
}
test('invoice uses rounded monthly commissions and applies each monthly floor independently',()=>{
 const flow=cents=>({id:'c',type:'flow',name:'Winkelmand',cents,orders:1});
 const report=multiReport([flow(100000)],[flow(100000)]);
 const draft=invoice(report);
 assert.equal(draft.cutCents,38000);assert.equal(draft.amountCents,50000);
 assert.deepEqual(draft.months.map(m=>m.amountCents),[25000,25000]);
 assert.equal(invoice(multiReport([flow(100000)],[flow(200000)])).amountCents,63000);
 assert.equal(invoice(multiReport([flow(200003)],[flow(200003)])).amountCents,76002);
 assert.equal(invoice(multiReport([],[flow(200000)])).amountCents,63000);
 assert.equal(invoice(multiReport([flow(200000)],[flow(200000)]),'17').amountCents,68000);
 assert.throws(()=>invoice({...report,months:undefined}),/per maand/);
 assert.throws(()=>invoice({...report,months:[report.months[0],report.months[0]]}),/sluiten niet aan/);
 assert.throws(()=>invoice({...report,rows:[flow(100000)]}),/komen niet overeen/);
 assert.throws(()=>invoice(multiReport([flow(60000000)],[flow(60000000)]),'100'),/totale notabedrag/);
 const csv=core.revenueCsv(report,report.rows,core.calculateRevenueCut(report.rows,'19'),draft);
 assert.match(csv,/"2026-10";"1000,00";"190,00";"Ja";"250,00"/);
 assert.match(csv,/"Notatotaal";"";"";"";"500,00"/);
});
test('monthly billing follows all filters and distinguishes no revenue from an empty choice',()=>{
 const campaign={...singleReport.rows[0],cents:200000};
 const flow={...campaign,type:'flow',cents:10000};
 const welcome={...flow,id:'welcome',cents:300000};
 const report=multiReport([campaign,flow,welcome],[campaign,flow,welcome]);
 const campaignsOnly={...fullSelection,flows:false};
 const flowsOnly={...fullSelection,campaigns:false};
 assert.equal(invoice(report,'19',fullSelection,'custom',['campaign:c']).amountCents,76000);
 assert.equal(invoice(report,'19',{...fullSelection,welcome:false}).amountCents,79800);
 assert.equal(invoice(report,'19',{...fullSelection,excluded:['flow:welcome']}).amountCents,79800);
 for(const [selection,scope] of [[campaignsOnly,'flow'],[flowsOnly,'campaign'],[fullSelection,'custom'],[{...fullSelection,excluded:['campaign:c','flow:c','flow:welcome']},'selection']]){
   assert.throws(()=>invoice(report,'19',selection,scope),/selectie/);
 }
 assert.throws(()=>invoice(multiReport([flow],[welcome]),'19',{...fullSelection,welcome:false}),/selectie/);
 assert.throws(()=>invoice({...singleReport,rows:[]},'19',campaignsOnly),/selectie/);
 assert.equal(invoice({...singleReport,rows:[]}).amountCents,25000);
 assert.equal(invoice({...singleReport,rows:[{...campaign,cents:0,orders:0}]}).amountCents,25000);
});
test('rates default to 19% or an agreed 17% and valid local choices are isolated by account',async()=>{
 const {accountRate,readRate,rememberRate}=await module('src/revenue/rate.ts');
 assert.equal((await accountRate('another-shop')).basisPoints,1900);
 await assert.rejects(accountRate(''),/account ontbreekt/);
 const data=new Map();
 const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 try {
   Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)}});
   assert.equal(readRate('new'),'19');assert.equal(readRate('existing',1700),'17');
   assert.equal(rememberRate('existing','17,50'),true);assert.equal(readRate('existing',1700),'17,50');
   assert.equal(readRate('new'),'19');
   assert.equal(rememberRate('existing','109'),false);assert.equal(readRate('existing',1700),'17,50');
   assert.deepEqual([...data.values()],['17,50']);
   data.set([...data.keys()][0],'invalid');
   assert.equal(readRate('existing',1700),'17');
   delete globalThis.localStorage;
   assert.equal(readRate('existing',1700),'17');assert.equal(rememberRate('existing','19'),false);
 } finally {if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage;}
});
