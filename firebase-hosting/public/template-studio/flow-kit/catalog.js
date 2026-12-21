/* Shared between the templates gallery and the original flow-kit preview. */
(()=>{
const catalogBase=new URL('.',document.currentScript.src);
const legacy=[
{id:'drop',name:'The Drop',brandName:'ZING',category:'Drinks',flow:'Productlancering',group:'first',number:'01',preview:'../previews/drop-600.webp',url:'../emails/drop.html',goal:'Oranje campagnefotografie, groot blauw schrift en een verspringend fotopaar.',subject:'Een frisse blik op je inbox'},
{id:'edit',name:'The Edit',brandName:'MAISON RUE',category:'Mode',flow:'Welkom',group:'first',number:'02',preview:'../previews/edit-600.webp',url:'../emails/edit.html',goal:'Een menselijk modebeeld, warme texturen en een ongelijk fotopaar.',subject:'Welkom in de wereld van Maison Rue'},
{id:'still',name:'The Still',brandName:'FOLIO',category:'Stationery',flow:'Productverhaal',group:'first',number:'03',preview:'../previews/still-600.webp',url:'../emails/still.html',goal:'Bordeaux linnen, warm papier en een doorlopende productwereld.',subject:'Ruimte voor wat nog moet ontstaan'}];
const newMails=STYLE_COLLECTION.mails.map(m=>({...m,brandName:STYLE_COLLECTION.brands[m.brand].name,category:STYLE_COLLECTION.brands[m.brand].category,flow:m.type,group:'new',number:m.id.slice(0,2),preview:'../style-collection/previews/'+m.id+'.webp',url:'../style-collection/emails/'+m.id+'.html',goal:STYLE_COLLECTION.brands[m.brand].tone}));
// Show the six worlds next to each other before showing their follow-up designs.
const mixed=[];for(let step=0;step<4;step++)for(let brand=0;brand<6;brand++)mixed.push(newMails[brand*4+step]);
const latest=EXTENDED_COLLECTION.mails.map(m=>({...m,brandName:EXTENDED_COLLECTION.brands[m.brand].name,category:EXTENDED_COLLECTION.brands[m.brand].category,flow:m.type,group:'latest',number:m.id.slice(0,2),preview:'../extended-collection/previews/'+m.id+'.webp',url:'../extended-collection/emails/'+m.id+'.html',goal:EXTENDED_COLLECTION.brands[m.brand].tone}));
const latestMixed=[];for(let step=0;step<3;step++)for(let brand=0;brand<4;brand++)latestMixed.push(latest[brand*3+step]);
const continuous=CONTINUOUS_COLLECTION.mails.map(m=>({...m,brandName:CONTINUOUS_COLLECTION.brands[m.brand].name,category:CONTINUOUS_COLLECTION.brands[m.brand].category,flow:m.type,group:'continuous',number:m.id.slice(0,2),preview:'../continuous-collection/previews/'+m.id+'.webp',url:'../continuous-collection/emails/'+m.id+'.html',goal:CONTINUOUS_COLLECTION.brands[m.brand].tone+' Doorlopende fotografie.'}));
const continuousMixed=[];for(let step=0;step<2;step++)for(let brand=0;brand<5;brand++)continuousMixed.push(continuous[brand*2+step]);
const archive=[...continuousMixed,...latestMixed,...mixed,...legacy,...FLOW_KIT.mails.map((m,i)=>({...m,brandName:'FOLIO',category:'Stationery',group:'flow',number:String(i+4).padStart(2,'0'),preview:'previews/'+m.id+'.webp',url:'emails/'+m.id+'.html'}))];
for(const m of archive){m.preview=new URL(m.preview,catalogBase).href;m.url=new URL(m.url,catalogBase).href;}
const refined=[{"id": "squeeze-peach", "name": "Je nieuwe crush!", "brandName": "Squeeze", "brand": "squeeze", "category": "Drinks", "flow": "Productlancering", "group": "refined", "number": "", "preview": "/previews/squeeze-peach.jpg", "url": "/emails/squeeze-peach.html", "goal": "Eigen campagneconcept met losse tekst en beelden.", "subject": "Je nieuwe crush!"}, {"id": "squeeze-welcome", "name": "Welkom, peach lover.", "brandName": "Squeeze", "brand": "squeeze", "category": "Drinks", "flow": "Welkom", "group": "refined", "number": "", "preview": "/previews/squeeze-welcome.jpg", "url": "/emails/squeeze-welcome.html", "goal": "Eigen campagneconcept met losse tekst en beelden.", "subject": "Welkom, peach lover."}, {"id": "squeeze-serve", "name": "Goed koud. Goed gezelschap.", "brandName": "Squeeze", "brand": "squeeze", "category": "Drinks", "flow": "Productverhaal", "group": "refined", "number": "", "preview": "/previews/squeeze-serve.jpg", "url": "/emails/squeeze-serve.html", "goal": "Eigen campagneconcept met losse tekst en beelden.", "subject": "Goed koud. Goed gezelschap."}, {"id": "studio-korst", "name": "Goede morgen.", "brandName": "KORST", "brand": "korst", "category": "Bakkerij", "flow": "Campagne", "group": "refined", "number": "", "preview": "/previews/studio-korst.jpg", "url": "/emails/studio-korst.html", "goal": "Eigen campagneconcept met losse tekst en beelden.", "subject": "Goede morgen."}, {"id": "studio-noord", "name": "Elke dag op pad.", "brandName": "NOORD", "brand": "noord", "category": "Service", "flow": "Servicecampagne", "group": "refined", "number": "", "preview": "/previews/studio-noord.jpg", "url": "/emails/studio-noord.html", "goal": "Eigen campagneconcept met losse tekst en beelden.", "subject": "Elke dag op pad."}];
const selectedIds=["edit", "still", "32-rue-city-notes", "33-rue-between-places", "43-fleur-colour", "47-ridge-pack", "50-paws-walk"];
const studio=window.STUDIO_EMAILS||[];
// Reuse the service page's subjects, examples and artwork. Some earlier
// studies share their slugs, so existing links such as #soda-2 stay valid.
const flows={welkom:'Welkom',mandje:'Verlaten winkelwagen',herhaal:'Herhaalaankoop'};
const featured=Object.entries(typeof designs==='undefined'?{}:designs).map(([slug,mail])=>{
  const brand=flows[slug]?'slowday':slug.replace(/-\d+$/, '');
  const category=studio.find(m=>m.brand===brand)?.category||mail.brand;
  return {id:'mailstudio-'+slug,name:mail.subject,subject:mail.subject,brandName:mail.brand,
    brand,category,flow:flows[slug]||'Campagne',group:'mailstudio',goal:mail.why,
    preview:'/mailstudio/beeld/'+slug+'.jpg',url:mail.url};
});
const selected=[...featured,...studio.slice(0,12),...refined,...studio.slice(12),...archive.filter(m=>selectedIds.includes(m.id))];
const all=[...featured,...studio,...refined,...archive];
const grid=document.querySelector('.grid'),filters=document.querySelector('.filters'),dialog=document.querySelector('dialog'),frame=document.querySelector('iframe'),canvas=document.querySelector('.canvas');let width=600,active,visible=all,returnFocus;
const styleBrands={...Object.fromEntries(studio.map(m=>[m.brand,{name:m.brandName,category:m.category}])),...CONTINUOUS_COLLECTION.brands,...EXTENDED_COLLECTION.brands,...STYLE_COLLECTION.brands};
const options=[['selection','Selectie · '+selected.length],['studio','Kleurrijk · 24'],['professional','Rustig & professioneel · 6'],...(featured.length?[['mailstudio','Van de e-mailmarketingpagina']]:[]),['refined','Eerdere vernieuwingen · 5'],['all','Archief & selectie · '+all.length],['continuous','Doorlopend · 10'],['latest','Nieuw · 12'],['new','Collectie · 24'],['first','Eerste ontwerpen · 3'],['flow','FOLIO-flows · 12'],...Object.entries(styleBrands).map(([k,b])=>[k,b.category+' · '+all.filter(m=>m.brand===k).length])];
const gallery = document.querySelector('.catalog-tools');
const mainFilters = { selection:'Selectie', studio:'Kleurrijk', professional:'Rustig', all:'Alles' };
const seriesLabels = { mailstudio:'Van de e-mailmarketingpagina', refined:'Squeeze, Korst en Noord', continuous:'Doorlopende fotografie', latest:'Sieraden, bloemen en meer', new:'Zes merken, vier mails per merk', first:'Eerste ontwerpen', flow:'Folio, automatische mails' };
const styleSelect=document.querySelector('.style-select'),search=document.querySelector('.catalog-search');let currentFilter='selection';
const e=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function show(filter=currentFilter){currentFilter=filter;grid.replaceChildren();const term=(search?.value||'').toLocaleLowerCase('nl');visible=all.filter(m=>(filter==='selection'?selected.includes(m):(filter==='all'||m.group===filter||m.brand===filter))&&(!term||[m.name,m.brandName,m.category,m.flow,m.subject].join(' ').toLocaleLowerCase('nl').includes(term)));document.querySelector('.count').textContent=visible.length+(visible.length===1?' ontwerp':' ontwerpen');if(!visible.length){const p=document.createElement('p');p.className='empty-result';p.textContent='Geen ontwerpen gevonden. Probeer een andere zoekterm of stijl.';grid.append(p);}for(const m of visible){const b=document.createElement('button');b.className='card';b.dataset.id=m.id;b.setAttribute('aria-label',m.name+' — '+m.brandName+' — '+m.flow);b.innerHTML=gallery
  ? '<span class="image"><img loading="lazy" src="'+e(m.preview)+'" alt=""></span><span class="mail-title">'+e(m.name)+'</span><span class="mail-detail">'+e(m.brandName)+' · '+e(m.flow)+'</span>'
  : '<div class="image"><img loading="lazy" src="'+e(m.preview)+'" alt="Voorbeeld van '+e(m.name)+'"></div><div class="meta"><span>'+(m.number?m.number+' / ':'')+e(m.brandName)+(m.group==='continuous'?' · Doorlopend':m.group==='latest'?' · Nieuw':'')+'</span></div><h2>'+e(m.name)+'</h2><div class="card-kind">'+e(m.flow)+'</div>';b.onclick=()=>openMail(m);grid.append(b)}}
for(const [f,label]of options){
  if(gallery&&!mainFilters[f]){
    const brand=styleBrands[f];
    const group=document.querySelector(brand?'#brands':'#series');
    group.append(new Option(brand?brand.name+' · '+brand.category+(f==='paws'?' (archief)':''):seriesLabels[f]||label,f));
    continue;
  }
  if(styleSelect&&styleBrands[f]){const option=document.createElement('option');option.value=f;option.textContent=label;styleSelect.append(option);continue;}const b=document.createElement('button');b.textContent=gallery?mainFilters[f]:label;b.dataset.filter=f;b.setAttribute('aria-pressed',f==='selection');b.onclick=()=>{filters.querySelectorAll('button').forEach(el=>el.setAttribute('aria-pressed',el===b));if(styleSelect)styleSelect.value='all';show(f)};filters.append(b)}
if(styleSelect)styleSelect.onchange=()=>{filters.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.filter===styleSelect.value));show(styleSelect.value);};if(search)search.addEventListener('input',()=>show());
document.querySelectorAll('[data-preview]').forEach(link=>link.addEventListener('click',event=>{const m=all.find(m=>m.id===link.dataset.preview);if(m){event.preventDefault();openMail(m);}}));
function scale(){
  if(!dialog.open)return;
  const s=Math.min(1,(dialog.clientWidth-24)/width);
  const height=gallery?Math.min(780,Math.max(300,(window.innerHeight*.95-dialog.querySelector('.toolbar').offsetHeight-dialog.querySelector('.preview-nav').offsetHeight-38)/s)):780;
  canvas.style.width=width*s+'px';
  canvas.style.height=height*s+'px';
  frame.style.width=width+'px';
  frame.style.height=height+'px';
  frame.style.transform='scale('+s+')';
}
if(gallery&&matchMedia('(max-width:620px)').matches){
  width=360;
  dialog.querySelectorAll('.view').forEach(button=>button.setAttribute('aria-pressed',String(Number(button.dataset.width)===width)));
}
// Scripts and popups stay disabled inside the mail. Only an explicit user
// click on one of our own demo destinations can navigate the main page.
const destinations=new Set([
  '/', '/#contact', '/portfolio.html?kind=email', '/templates.html#collectie',
  '/website-concepten/credits.html', '/emails/squeeze-peach.html#peach-please',
  '/mailstudio/sites/korst.html#tas', '/mailstudio/sites/noord.html#werkplaats',
  '/mailstudio/sites/atelier-faye.html#boeket', '/mailstudio/sites/slowday.html',
  '/mailstudio/sites/slowday.html#zetten', '/mailstudio/sites/slowday.html?mandje=espresso'
]);
function follow(path){
  if(path==='/templates.html#collectie'){
    dialog.close();
    document.querySelector('#collectie').scrollIntoView();
  }else location.assign(path);
}
// Links that normally open a new tab must be ready before the first tap.
const loading=canvas.querySelector('[data-mail-loading]');
let loadingTimer;
function loadPreview(url){
  if(gallery){
    clearTimeout(loadingTimer);
    canvas.setAttribute('aria-busy','true');
    loading.hidden=false;
    loading.textContent='E-mail laden…';
    loadingTimer=setTimeout(()=>{
      loading.textContent='Het laden duurt even. Met ‘Volledige mail’ kun je het ontwerp apart openen.';
    },10000);
  }
  frame.src=url;
}
frame.addEventListener('load',()=>{
  const doc=frame.contentDocument;
  if(!gallery||!doc||!dialog.open||doc.URL==='about:blank')return;
  // WebKit blocks even parent-supplied click handlers in a script-free frame.
  // Handle an ordinary link there via its finished same-origin navigation.
  const path=doc.location.pathname+doc.location.search+doc.location.hash;
  if(doc.URL!==frame.src&&destinations.has(path)){
    follow(path);
    return;
  }
  for(const link of doc.querySelectorAll('a[href]')){
    const dest=link.getAttribute('href');
    if(!destinations.has(dest))continue;
    link.removeAttribute('target');
    link.addEventListener('click',event=>{
      if(!event.isTrusted||event.defaultPrevented)return;
      event.preventDefault();
      if(event.metaKey||event.ctrlKey||event.shiftKey)window.open(dest,'_blank','noopener,noreferrer');
      else follow(dest);
    });
  }
  clearTimeout(loadingTimer);
  loading.hidden=true;
  canvas.removeAttribute('aria-busy');
});
window.addEventListener('pageshow',event=>{
  if(event.persisted&&dialog.open&&frame.contentDocument?.URL!==frame.src)loadPreview(active.url);
});
function openMail(m){if(!dialog.open)returnFocus=document.activeElement;active=m;document.querySelector('#preview-title').textContent=gallery?m.brandName:m.name;loadPreview(m.url);document.querySelector('#separate').href=m.url;const note=document.querySelector('.context');note.replaceChildren(gallery?m.brandName+' · '+m.flow+'.':m.brandName+' / '+m.flow+' — '+m.goal);if(m.reference){const a=document.createElement('a');a.href=m.reference.url;a.target='_blank';a.rel='noopener';a.textContent=m.reference.name;note.append(gallery?' Inspiratie voor het ontwerp kwam van ':' Referentie: ',a,gallery?'.':'. '+m.reference.lesson);}document.querySelector('#mail-subject').textContent=(gallery?'':'Onderwerp: ')+m.subject;if(!dialog.open)dialog.showModal();dialog.scrollTop=0;scale();history.replaceState(null,'','#'+m.id)}
document.querySelectorAll('.view').forEach(b=>b.onclick=()=>{width=Number(b.dataset.width);document.querySelectorAll('.view').forEach(el=>el.setAttribute('aria-pressed',el===b));scale()});document.querySelector('.close').onclick=()=>dialog.close();dialog.addEventListener('close',()=>{if(dialog.open)return;clearTimeout(loadingTimer);frame.src='about:blank';if(location.hash==='#'+active?.id)history.replaceState(null,'',location.pathname+location.search);returnFocus?.focus({preventScroll:true})});dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close()}});window.addEventListener('resize',scale);
function move(delta){
  const list=visible.includes(active)?visible:all;
  const ix=list.indexOf(active);
  openMail(list[(ix+delta+list.length)%list.length]);
}
document.querySelector('#previous').onclick=()=>move(-1);document.querySelector('#next').onclick=()=>move(1);document.addEventListener('keydown',e=>{if(!dialog.open||e.target.closest('input,textarea,select'))return;if(e.key==='ArrowRight')move(1);if(e.key==='ArrowLeft')move(-1)});
const requested=new URLSearchParams(location.search).get('collectie');if(options.some(([key])=>key===requested)){show(requested);if(gallery&&!mainFilters[requested])styleSelect.value=requested;filters.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',b.dataset.filter===requested));}else show();const initial=all.find(m=>m.id===location.hash.slice(1));if(initial)openMail(initial);
window.addEventListener('hashchange',()=>{const linked=all.find(m=>m.id===location.hash.slice(1));if(linked)openMail(linked);else if(!location.hash&&dialog.open)dialog.close();});

})();
