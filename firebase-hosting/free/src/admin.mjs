import {onAuthStateChanged,createUserWithEmailAndPassword,sendEmailVerification,signInWithEmailAndPassword,signOut,EmailAuthProvider,reauthenticateWithCredential,updatePassword} from 'firebase/auth';
import {getToken} from 'firebase/app-check';
import {connect,foreground,development,appCheck} from './firebase.mjs';
import {OWNER,money,numberLabel,dateLabel,today,requestKey,discountedAmount,invoiceTotals,percentLabel,errorMessage} from './core.mjs';
import {prepareLogo} from './nota-logo.mjs';
import {accents,fonts,defaultDesign} from './nota-design.mjs';
import {findInvoice,initializeWorkspace,workspace,saveWork,saveDesign,openSession,load,loadInbox,createInvoice,saveCustomer,saveSeller,markRequest,exportBackup,historicalPdf} from './repository.mjs';
import {workEntry,workDescription,hoursLabel} from './hours.mjs';
import {invoiceBrand} from './invoice-brand.mjs';
await foreground();
const {auth,db:rootDb}=connect('dashboard');
let db=null;
const isOwner=()=>auth.currentUser?.uid===OWNER;
const app=document.querySelector('#app'),login=document.querySelector('#login'),initial=document.querySelector('#initial-status');
// Drafts stay in this document and are never written to browser storage or Firestore.
const drafts=new Map();
let revenueInvoiceDraft=null;
let lastDraft=null;
function rememberDraft(form){
  const key=form.dataset.draft;
  lastDraft=key;
  drafts.set(key,{requestKey:form.dataset.key,values:formData(form),search:location.search});
}
function restoreDraft(form){
  const draft=drafts.get(form.dataset.draft);
  if(!draft)return;
  lastDraft=form.dataset.draft;
  form.dataset.key=draft.requestKey;
  for(const [name,value] of Object.entries(draft.values)){
    const field=form.elements.namedItem(name);
    if(field&&!field.readOnly&&field.type!=='hidden')field.value=value;
  }
  updateInvoicePreview(form);
}
function clearDraft(key){
  drafts.delete(key);
  if(key==='omzet')revenueInvoiceDraft=null;
  if(lastDraft===key)lastDraft=null;
}
window.addEventListener('beforeunload',event=>{
  if(drafts.size&&user){event.preventDefault();event.returnValue=true;}
});
let releaseRevenue=()=>{};
let user=null,state=null,busy=false,lastActivity=Date.now(),lastHeartbeat=0,authenticatedAt=0;
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={menu:'<path d="M4 7h16M4 12h16M4 17h16"/>',overview:'<rect x="3" y="3" width="8" height="18" rx="2"/><rect x="15" y="3" width="6" height="7" rx="1"/><rect x="15" y="14" width="6" height="7" rx="1"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',chart:'<path d="M3 3v18h18M7 16l4-5 4 2 5-8"/>',plus:'<path d="M12 5v14M5 12h14"/>',file:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2M16 5a3 3 0 0 1 0 6M21 20v-2a6 6 0 0 0-3-5"/>',settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>',download:'<path d="M12 3v12m-5-5 5 5 5-5M5 17v4h14v-4"/>',logout:'<path d="M9 5H4v14h5M10 12h10m-4-4 4 4-4 4"/>',mail:'<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 6 9 7 9-7"/>'};
const icon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name]||paths.file}</svg>`;
const brand=`<a class="brand" href="/"><img src="/assets/jimdesigns-logo.svg" width="32" height="32" alt=""><span>JimDesigns</span></a>`;
const partyLines=person=>['name','company','address','city'].filter(key=>person?.[key]).map(key=>`<span>${escape(person[key])}</span>`).join('');
const formData=form=>Object.fromEntries(new FormData(form));
function route(){const params=new URLSearchParams(location.search);return {page:params.has('backup')?'settings':['new','history','customers','settings','uren',...(isOwner()?['requests','omzet']:[])].includes(params.get('page'))?params.get('page'):'overview',view:Number(params.get('view')||params.get('pdf'))||null,edit:Number(params.get('edit'))||null};}
function navigate(search=''){history.pushState(null,'',location.pathname+search);render();document.querySelector('.workspace-heading h1')?.focus();if(route().page==='requests')updateInbox(false);}
function notice(message,error=false){const element=app.querySelector('.notice[data-status]');if(!element)return;element.textContent=message;element.className='notice '+(error?'error':'success');element.hidden=false;element.focus();}
function loginNotice(message){const element=document.querySelector('#login-status');element.textContent=message;element.hidden=false;element.focus();}
function paper(invoice,preview=false){
  const totals=invoiceTotals(invoice),valid=!preview||invoice.valid_amount;
  const amount=valid?money(totals.amount_cents):'€ —';
  const subtotal=valid?money(totals.subtotal_cents):'€ —';
  const design=preview?state.design:invoice.design;
  const brandName=invoice.seller.company || invoice.seller.name || 'Je bedrijfsnaam';
  const styling=design?` data-font="${Object.hasOwn(fonts,design.font)?design.font:'sans'}" style="--nota-accent:${accents[design.accent]||accents.inkt}"`:'';
  const logo=design?(design.logo?`<img class="nota-logo" src="${escape(design.logo)}" alt="">`:''):`<img src="${invoiceBrand.logoDataUri}" width="40" height="37" alt="">`;
  const adjustments=valid&&totals.discount_basis_points>0?`<div class="paper-adjustments"><div><span>Subtotaal</span><span>${escape(subtotal)}</span></div><div><span>Korting (${escape(percentLabel(totals.discount_basis_points))})</span><span>− ${escape(money(totals.discount_cents))}</span></div></div>`:'';
  return `<article class="paper"${styling} aria-label="${preview?'Voorbeeld van nieuwe nota':'Nota '+numberLabel(invoice.number)}"><div class="paper-head"><div class="paper-brand">${logo}<span>${escape(design?brandName:invoiceBrand.name)}</span></div><div class="paper-document"><span>NOTA</span><span>${numberLabel(invoice.number)}</span></div></div><p class="paper-subject">${escape(invoice.description)}</p><div class="paper-parties"><div><h3>Van</h3><div class="party">${partyLines(invoice.seller)}</div></div><div><h3>Aan</h3><div class="party">${partyLines(invoice.customer)}</div></div></div><div class="paper-date"><span>Datum</span><span>${escape(dateLabel(invoice.date))}</span></div><div class="paper-table"><div class="paper-table-head"><span>Omschrijving</span><span>Bedrag</span></div><div class="paper-row"><span>${escape(invoice.description)}</span><span>${escape(subtotal)}</span></div>${adjustments}<div class="paper-total"><span>Te betalen</span><strong>${escape(amount)}</strong></div></div><div class="paper-payment"><h3>Betaling</h3><p>${valid&&totals.amount_cents===0?'Er hoeft geen bedrag te worden overgemaakt.':'Maak '+escape(amount)+' over naar:'}</p><p class="iban">${escape(invoice.seller.iban.match(/.{1,4}/g)?.join(' ')||'')}</p><p>Ten name van ${escape(invoice.seller.name)}</p><p>Vermeld bij de betaling: nota ${numberLabel(invoice.number)}.</p></div></article>`;
}
function partyFields(person={},seller=false){return ['name','company','address','city',...(seller?['iban']:[])].map(key=>{
  const labels={name:'Naam',company:'Bedrijfsnaam',address:'Straat en huisnummer',city:'Postcode en plaats',iban:'IBAN'};
  return `<div class="field"><label for="${seller?'seller-':'customer-'}${key}">${labels[key]}${!['name','iban'].includes(key)?' <span>(optioneel)</span>':''}</label><input id="${seller?'seller-':'customer-'}${key}" name="${key}" value="${escape(person[key])}" maxlength="${key==='address'?100:key==='iban'?42:80}" ${['name','iban'].includes(key)?'required':''} autocomplete="${{name:'name',company:'organization',address:'street-address',city:'address-level2',iban:'off'}[key]}"></div>`;
}).join('');}
function overviewPage(){
  const open=state.hours.entries.filter(entry=>entry.invoice_number===null);
  const units=open.reduce((sum,item)=>sum+item.hour_units,0);
  const amount=open.reduce((sum,item)=>sum+item.amount_cents,0);
  const invoices=state.invoices.slice(0,5);
  const rows=invoices.map(item=>`
    <a class="ledger-row" href="?view=${item.number}">
      <span class="ledger-no">${numberLabel(item.number)}</span>
      <span><strong>${escape(item.customer.name)}</strong><small>${escape(item.description)}</small></span>
      <time datetime="${item.date}">${escape(dateLabel(item.date))}</time>
      <b>${money(item.amount_cents)}</b>
    </a>`).join('');
  const people=new Map(state.customers.map(c=>[c.id,c.name]));
  const blocks=open.slice(0,3).map(entry=>`
    <a class="open-entry" href="?page=new&amp;work=${encodeURIComponent(entry.id)}" title="Maak een nota">
      <span><strong>${escape(people.get(entry.customer_id)||entry.description)}</strong><small>${dateLabel(entry.date)}</small></span>
      <b>${hoursLabel(entry.hour_units)}</b>
    </a>`).join('');
  return `<div class="overview-ledgers">
    <section class="recent-ledger">
      <div class="ledger-heading"><h2>Recente nota’s</h2><a class="inline-link" href="?page=history">Alle nota’s</a></div>
      ${rows||'<p class="empty-state">Je hebt nog geen nota’s opgeslagen. <a class="inline-link" href="?page=new">Maak je eerste nota</a></p>'}
    </section>
    <section class="open-work">
      <div class="ledger-heading"><h2>Te factureren</h2><a class="inline-link" href="?page=uren">Alle uren</a></div>
      <div class="open-amount">${money(amount)}</div>
      <p>${open.length?hoursLabel(units)+' in '+open.length+(open.length===1?' werkblok':' werkblokken'):'Je hebt geen openstaande uren.'}</p>
      ${blocks}
    </section>
  </div>`;
}

function overviewHeading(){
  const hour=Number(new Intl.DateTimeFormat('nl-NL',{timeZone:'Europe/Amsterdam',hour:'2-digit',hourCycle:'h23'}).format(new Date()));
  const greeting=hour<6?'Goedenacht':hour<12?'Goedemorgen':hour<18?'Goedemiddag':'Goedenavond';
  const first=(state.seller.name||'').trim().split(/\s+/)[0];
  const name=first && !first.includes('@') && first.length<=24 ? ', '+escape(first) : '';
  return `<header class="workspace-heading panorama">
    <div><h1 tabindex="-1">${greeting}${name}.</h1><p>${escape(dateLabel(today()))}</p></div>
    <div class="actions">
      <a class="primary" href="?page=new">${icon('plus')} Nieuwe nota</a>
      <a class="secondary" href="?page=uren">${icon('clock')} Uren registreren</a>
    </div>
  </header>`;
}

function hoursPage(){
  if (!state.customers.length) return '<a class="primary" href="?page=customers">Voeg eerst een klant toe</a>';
  const {rate,entries}=state.hours;
  const rows=entries.map(entry=>{
    const customer=state.customers.find(c=>c.id===entry.customer_id);
    const action=entry.invoice_number
      ? `<a class="inline-link" href="?view=${entry.invoice_number}">Nota ${numberLabel(entry.invoice_number)}</a>`
      : `<a class="inline-link" href="?page=new&work=${encodeURIComponent(entry.id)}">Maak nota</a>`;
    return `<article class="request-item"><h3>${escape(customer?.name)} · ${escape(entry.description)}</h3><p>${dateLabel(entry.date)} · ${hoursLabel(entry.hour_units)} × ${money(entry.rate_cents)} = <strong>${money(entry.amount_cents)}</strong></p>${action}</article>`;
  }).join('');
  return `<div class="manage-layout"><form data-form="work" data-key="${requestKey()}"><h2>Werkblok toevoegen</h2>
    <div class="field"><label for="work-customer">Klant</label><select id="work-customer" name="customer_id">${state.customers.map(c=>`<option value="${c.id}">${escape(c.name)}</option>`).join('')}</select></div>
    <div class="field"><label for="work-date">Werkdatum</label><input id="work-date" name="date" type="date" value="${today()}" required></div>
    <div class="field"><label for="work-description">Wat heb je gedaan?</label><input id="work-description" name="description" required maxlength="110"></div>
    <div class="field"><label for="work-hours">Gewerkte uren</label><input id="work-hours" name="hours" inputmode="decimal" placeholder="Bijv. 2,5" required></div>
    <div class="field"><label for="work-rate">Uurtarief (€)</label><input id="work-rate" name="rate" inputmode="decimal" value="${(rate/100).toFixed(2).replace('.',',')}" required><small>Dit tarief wordt ook ingevuld bij je volgende werkblok.</small></div>
    <p>Totaal <strong data-work-total aria-live="polite">—</strong></p><button type="submit" class="primary">Uren opslaan</button></form>
    <section><h2>Geregistreerde uren</h2><p>${hoursLabel(entries.reduce((sum,e)=>sum+e.hour_units,0))} in totaal</p>${rows||'<p>Je hebt nog geen uren opgeslagen.</p>'}</section></div>`;
}
const monthLabel=new Intl.DateTimeFormat('nl-NL',{month:'long',year:'numeric',timeZone:'UTC'});
function newInvoice(){
  if(!state.customers.length)return '<div class="empty-state"><h2>Voeg eerst een klant toe.</h2><p>Daarna kun je een genummerde nota maken.</p><a class="primary" href="?page=customers">Klant toevoegen</a></div>';
  if(!state.seller.iban)return '<div class="empty-state"><h2>Wie stuurt de nota?</h2><p>Vul je afzendergegevens en IBAN in voor je eerste nota.</p><a class="primary" href="?page=settings">Afzender instellen</a></div>';
  const fromRevenue=isOwner()&&new URLSearchParams(location.search).get('from')==='omzet';
  const source=fromRevenue?revenueInvoiceDraft:null;
  if(fromRevenue&&!source)return '<p class="notice error">Dit omzetconcept is niet meer beschikbaar. <a class="inline-link" href="?page=omzet">Terug naar E-mailomzet</a></p>';
  const workId=new URLSearchParams(location.search).get('work');
  const draft=fromRevenue?'omzet':workId?'work-'+workId:'manual';
  const work=workId?state.hours.entries.find(e=>e.id===workId):null;
  if(workId && (!work || work.invoice_number || source)) return '<p>Deze uren zijn niet meer beschikbaar voor een nieuwe nota. <a href="?page=uren">Bekijk uren</a></p>';
  const customer=work?state.customers.find(c=>c.id===work.customer_id):source?{name:'Kies een klant',company:'',address:'',city:''}:state.customers[0];
  const date=state.sequence.latest_date>today()?state.sequence.latest_date:today();
  const description=work?workDescription(work):source?source.description:isOwner()?'E-mailmarketing':'';
  const amount=work?(work.amount_cents/100).toFixed(2).replace('.',','):source?(source.amountCents/100).toFixed(2).replace('.',','):'';
  const sourceNote=source?`<section class="revenue-invoice-source" aria-label="Nota vanuit e-mailomzet">
    <h2>Vergoeding voor e-mailmarketing</h2>
    <p>${percentLabel(source.basisPoints)} over ${money(source.baseCents)} e-mailomzet, met een minimum van €250 per maand.</p>
    ${source.months.map(month=>`<p>${monthLabel.format(new Date(month.start))} · ${money(month.baseCents)} omzet · ${money(month.amountCents)} vergoeding${month.minimumApplied?' (minimum)':''}</p>`).join('')}
    <p><strong>Totaal ${money(source.amountCents)}</strong></p>
  </section>`:'';
  const discountFields=source?'<input type="hidden" name="discount_percent" value="0">':`<div class="field"><label for="discount">Korting <span>(optioneel)</span></label><div class="percent-field"><input id="discount" name="discount_percent" inputmode="decimal" value="0" maxlength="8" autocomplete="off" aria-describedby="discount-hint discount-error"><span aria-hidden="true">%</span></div><small id="discount-hint" class="form-note">Van 0 tot 100%. De korting en het eindbedrag staan op de nota.</small><small id="discount-error" class="field-error" aria-live="polite" hidden></small></div>`;
  return `${sourceNote}<div class="create-layout"><form data-form="invoice" id="invoice-form" data-draft="${escape(draft)}" data-key="${requestKey()}">${work?`<input type="hidden" name="work_id" value="${escape(work.id)}">`:(source?'':'<a class="inline-link" href="?page=uren">Nota maken op basis van gewerkte uren</a>')}<div class="form-section"><h2>Voor wie is de nota?</h2><div class="field"><label for="customer">Klant</label><select id="customer" name="customer_id" required>${source?'<option value="" selected>Kies een klant</option>':''}${(work?[customer]:state.customers).map(c=>`<option value="${c.id}">${escape(c.name)}</option>`).join('')}</select><div class="customer-summary" id="customer-summary">${partyLines(customer)}</div><a class="inline-link" href="?page=customers">Klant toevoegen of aanpassen</a></div></div><div class="form-section"><h2>Wat komt er op de nota?</h2><div class="field"><label for="amount">${source?'Vergoeding':'Bedrag vóór korting'}</label><div class="amount-field"><span>€</span><input id="amount" name="amount" inputmode="decimal" required placeholder="300,00" value="${amount}" ${work?'readonly':''} ${source?'readonly aria-describedby="revenue-amount-hint"':''} maxlength="20" autocomplete="off"></div>${source?'<small id="revenue-amount-hint">Pas de selectie bij E-mailomzet aan om de vergoeding opnieuw te berekenen.</small>':''}</div>${discountFields}<div class="field"><label for="description">Omschrijving</label><input id="description" name="description" value="${escape(description)}" maxlength="180" required></div><div class="field"><label for="date">Datum</label><input id="date" name="date" type="date" value="${date}" min="${state.sequence.latest_date}" max="2100-12-31" required></div></div><button class="primary full" type="submit">Nota opslaan ${icon('plus')}</button><p class="form-note">Nummer ${numberLabel(state.sequence.next_number)} wordt pas definitief na het opslaan. Je concept blijft bewaard zolang je in dit tabblad in het dashboard werkt.</p><button class="inline-link" type="button" data-discard hidden>Concept wissen</button></form><div class="preview-region" id="draft-preview">${paper({number:state.sequence.next_number,customer,seller:state.seller,description,amount_cents:work?.amount_cents||source?.amountCents||0,valid_amount:!!(source||work),date},true)}</div></div>`;
}
function historyPage(){return `<div class="list-toolbar"><p>${state.invoices.length===200?'De 200 meest recente nota’s':state.invoices.length+' opgeslagen nota’s'}</p><a class="primary" href="?page=new">${icon('plus')} Nieuwe nota</a></div>${state.invoices.length?`<div class="invoice-list"><div class="list-head"><span>Nota / klant</span><span>Datum</span><span>Bedrag</span><span>Download</span></div>${state.invoices.map(item=>`<div class="invoice-item"><a class="invoice-identity" href="?view=${item.number}"><span class="document-icon">${icon('file')}</span><span><strong>${numberLabel(item.number)} <span>${escape(item.customer.name)}</span></strong><small>${escape(item.description)}</small></span></a><time datetime="${item.date}">${escape(dateLabel(item.date))}</time><strong class="invoice-amount">${escape(money(item.amount_cents))}</strong><button class="download-link" type="button" data-download="${item.number}" aria-label="Download nota ${numberLabel(item.number)} als PDF">${icon('download')}<span>PDF</span></button></div>`).join('')}</div>`:'<p class="empty-state">Je hebt nog geen nota’s opgeslagen. Begin met een nieuwe nota.</p>'}<p class="archive-note">Bestaande nota’s behouden hun opgeslagen gegevens. Oorspronkelijke PDF’s zijn bewaard.</p>`;}
function customerPage(edit){const draft=drafts.get(lastDraft);const person=state.customers.find(c=>c.id===edit);return `${draft?`<p class="draft-back"><a class="inline-link" href="${escape(draft.search)}">Terug naar conceptnota</a></p>`:''}<div class="manage-layout"><div><h2>Opgeslagen klanten</h2><div class="customer-list">${state.customers.map(c=>`<a class="customer-card" href="?page=customers&edit=${c.id}"><strong>${escape(c.name)}</strong><div class="party">${partyLines({...c,name:''})}</div><span class="inline-link">Gegevens aanpassen</span></a>`).join('')}</div></div><form data-form="customer" data-id="${person?.id||''}"><h2>${person?'Klant aanpassen':'Nieuwe klant'}</h2>${partyFields(person)}<button class="primary" type="submit">Klant opslaan</button>${person?'<a class="back-link" href="?page=customers">Nieuwe klant toevoegen</a>':''}<p class="form-note">Bestaande nota’s behouden hun oorspronkelijke gegevens.</p></form></div>`;}
function designForm(){
  const design=state.design??defaultDesign;
  const colorNames={inkt:'Inkt',bos:'Bosgroen',klei:'Baksteen',marine:'Marineblauw'};
  return `<form data-form="design"><h2>Nota-ontwerp</h2><div class="design-sample" data-font="${escape(design.font)}" style="--nota-accent:${accents[design.accent]}"><div class="sample-brand"><img class="nota-logo" alt="" ${design.logo?`src="${escape(design.logo)}"`:'hidden'}><strong>${escape(state.seller.company||state.seller.name||'Je bedrijfsnaam')}</strong></div><span>Nota ${numberLabel(state.sequence.next_number)}</span></div><div class="field"><label for="nota-logo">Bedrijfslogo</label><input id="nota-logo" type="file" accept="image/png,image/jpeg" aria-describedby="logo-hint"><small id="logo-hint">PNG of JPG, maximaal 5 MB. Je logo komt op nieuwe nota’s en in de PDF.</small><input type="hidden" name="logo" value="${escape(design.logo||'')}"><button type="button" class="remove-logo" data-remove-logo ${design.logo?'':'hidden'}>Logo verwijderen</button></div><div class="field"><label for="accent">Accentkleur</label><select name="accent" id="accent">${Object.entries(colorNames).map(([key,name])=>`<option value="${key}" ${key===design.accent?'selected':''}>${name}</option>`).join('')}</select></div><div class="field"><label for="nota-font">Lettertype</label><select id="nota-font" name="font">${Object.entries(fonts).map(([key,name])=>`<option value="${key}" ${key===design.font?'selected':''}>${name}</option>`).join('')}</select></div><button class="primary" type="submit">Ontwerp opslaan</button></form>`;
}
function settingsPage(){return `<div class="manage-layout settings-grid"><form data-form="seller"><h2>Jouw gegevens</h2><p class="form-note">Deze gegevens komen op nieuwe nota’s.</p>${partyFields(state.seller,true)}<button class="primary" type="submit">Gegevens opslaan</button></form><div>${designForm()}<form data-form="password"><h2>Wachtwoord wijzigen</h2>${[['current_password','Huidig wachtwoord','current-password'],['password','Nieuw wachtwoord','new-password'],['confirmation','Herhaal nieuw wachtwoord','new-password']].map(([name,label,complete])=>`<div class="field"><label for="settings-${name}">${label}</label><input id="settings-${name}" name="${name}" type="password" autocomplete="${complete}" ${name==='current_password'?'':'minlength="12"'} maxlength="72" required></div>`).join('')}<button class="secondary" type="submit">Wachtwoord wijzigen</button><p class="form-note">Kies een lange zin van 12 tot 72 tekens.</p></form><section class="backup-section"><h2>Back-up van je administratie</h2><p>Download een kopie van je eigen administratie.</p><button class="secondary" type="button" data-backup>${icon('download')} Back-up downloaden</button></section></div></div>`;}
const emptyInbox='<div class="empty-state"><h2>Nog geen aanvragen.</h2><p>Nieuwe berichten uit het contactformulier komen hier binnen.</p></div>';
function requestRow(item){
  return `<article class="request-item" tabindex="-1">
    <div class="request-header">
      <div><h2>${escape(item.name)}</h2><a class="inline-link" href="mailto:${escape(encodeURIComponent(item.email))}">${escape(item.email)}</a><small class="request-meta">${escape(item.created_at?.toDate?new Intl.DateTimeFormat('nl-NL',{dateStyle:'long',timeStyle:'short'}).format(item.created_at.toDate()):'Zojuist')}</small></div>
      <span class="request-state" role="status">${{new:'Nieuw',read:'Gelezen',replied:'Beantwoord'}[item.status]||'Nieuw'}</span>
    </div>
    ${item.website?`<a class="inline-link" href="${escape(item.website)}" target="_blank" rel="noopener noreferrer">${escape(item.website)}</a>`:''}
    <p class="request-message">${escape(item.message)}</p>
    <div class="actions">
      <a class="primary" href="mailto:${escape(encodeURIComponent(item.email))}?subject=${encodeURIComponent('Je aanvraag bij JimDesigns')}">Antwoorden per e-mail ${icon('mail')}</a>
      <button class="secondary" type="button" ${item.status==='replied'?'hidden':''} data-request="${escape(item.id)}" data-status="${item.status==='new'?'read':'replied'}">${item.status==='new'?'Markeer als gelezen':'Markeer als beantwoord'}</button>
    </div>
  </article>`;
}
const inboxCount=()=>`${state.requests.length} ${state.requests.length===1?'aanvraag':'aanvragen'} in beeld · ${state.unreadCount} ongelezen in totaal`;
function requestsPage(){
  return `<div class="list-toolbar"><p data-inbox-count role="status">${inboxCount()}</p><button class="secondary" type="button" data-refresh>Vernieuwen</button></div>
    <div data-inbox>${state.requests.map(requestRow).join('') || emptyInbox}</div>
    <button class="secondary" type="button" data-older ${state.requestCursor?'':'hidden'}>Toon oudere aanvragen</button>`;
}
function updateInboxCount(){
  const count=state.unreadCount;
  const badge=app.querySelector('.unread');
  if(badge){
    badge.textContent=String(count);
    badge.hidden=!count;
    badge.setAttribute('aria-label',count+' nieuw');
  }
  const summary=app.querySelector('[data-inbox-count]');
  if(summary)summary.textContent=inboxCount();
}
async function updateInbox(more,manual=false){
  const list=app.querySelector('[data-inbox]');
  if(!list||list.hasAttribute('aria-busy'))return;
  const version=sessionVersion;
  const older=app.querySelector('[data-older]');
  const refreshButton=app.querySelector('[data-refresh]');
  list.setAttribute('aria-busy','true');
  older.disabled=refreshButton.disabled=true;
  try{
    const next=await loadInbox(db,more?state.requestCursor:null);
    if(!currentSession(version)||!list.isConnected)return;
    const start=more?state.requests.length:0;
    state.requests=more?state.requests.concat(next.requests):next.requests;
    state.requestCursor=next.requestCursor;
    state.unreadCount=next.unreadCount;
    if(!more)list.replaceChildren();
    list.insertAdjacentHTML('beforeend',next.requests.map(requestRow).join(''));
    if(!state.requests.length)list.innerHTML=emptyInbox;
    older.hidden=!state.requestCursor;
    updateInboxCount();
    if(more)(list.children[start]||refreshButton).focus();
    else if(manual)notice('Je aanvragen zijn bijgewerkt.');
  }catch(error){if(currentSession(version)&&list.isConnected)notice(errorMessage(error),true);}
  finally{list.removeAttribute('aria-busy');older.disabled=refreshButton.disabled=false;}
}
function savedPage(invoice){return `<div class="saved-layout"><div class="saved-actions"><span class="saved-mark">Opgeslagen</span><h2>${escape(invoice.customer.name)}</h2><p>${escape(invoice.description)}</p><p class="saved-price">${escape(money(invoice.amount_cents))}</p><button class="primary" type="button" data-download="${invoice.number}">${icon('download')} Download PDF</button><a class="secondary" href="?page=new">${icon('plus')} Nieuwe nota</a><a class="back-link" href="?page=history">Naar alle nota’s</a><small class="form-note">De opgeslagen nota blijft gelijk als je later gegevens aanpast.</small></div><div class="preview-region">${paper(invoice)}</div></div>`;}
function render(){
  releaseRevenue(); releaseRevenue=()=>{};
  if(!state||!user)return;const {page,view,edit}=route();const invoice=view?(state.invoices.find(i=>i.number===view)||state.detail?.number===view&&state.detail):null;
  const titles={overview:'Werkoverzicht',uren:'Uren',omzet:'E-mailomzet',new:'Nieuwe nota',history:'Alle nota’s',customers:'Klanten',requests:'Aanvragen',settings:'Instellingen'};
  const descriptions={overview:'',uren:'Registreer je werk per klant en maak een nota van je uren.',omzet:'Inzicht in je campagnes en flows in Klaviyo.',new:revenueInvoiceDraft&&new URLSearchParams(location.search).get('from')==='omzet'?'Kies je klant en datum. Controleer je nota.':'Controleer het voorbeeld voordat je de nota opslaat.',history:'Bekijk of download je opgeslagen nota’s.',customers:'Beheer de gegevens op je nota’s.',requests:'Berichten van je website.',settings:'Voor je nieuwe nota’s en je account.'};
  let content=view?(invoice?savedPage(invoice):'<p class="empty-state" data-detail-status>Nota laden…</p>'):({overview:overviewPage,uren:hoursPage,omzet:()=>'<div id="revenue-root"></div>',new:newInvoice,history:historyPage,customers:()=>customerPage(edit),requests:requestsPage,settings:settingsPage}[page])();
  const displayName=state.seller.name || user.email;
  const initials=displayName.trim().split(/\s+/).map(word=>word[0]).slice(0,2).join('').toUpperCase();
  const count=state.unreadCount;
  const pages=[
    ['overview','Overzicht','overview'],['uren','Uren','clock'],['new','Nieuwe nota','plus'],
    ['history','Alle nota’s','file'],['customers','Klanten','people'],['requests','Inbox','mail'],
    ['omzet','E-mailomzet','chart'],['settings','Instellingen','settings']
  ];
  const links=pages.filter(([key])=>isOwner()||!['requests','omzet'].includes(key)).map(([key,label,symbol])=>{
    const current=(view?'history':page)===key;
    const unread=key==='requests' ? `<span class="unread" ${count?'':'hidden'} aria-label="${count} nieuw">${count}</span>` : '';
    return `<a href="${key==='overview'?'./':'?page='+key}" ${current?'aria-current="page"':''}>
      ${icon(symbol)}<span>${label}</span>${unread}
    </a>`;
  }).join('');
  app.innerHTML=`<div class="app-shell">
    <aside class="sidebar">
      ${brand}
      <button class="menu-toggle" type="button" aria-expanded="false" aria-controls="workspace-nav">Menu ${icon('menu')}</button>
      <nav id="workspace-nav" aria-label="Werkruimte">${links}</nav>
      <div class="sidebar-bottom">
        ${isOwner()?'<a href="/">Naar je website</a>':''}
        <div class="account">
          <span class="avatar" title="${escape(displayName)}" aria-hidden="true">${escape(initials)}</span>
          <span><strong>${escape(displayName)}</strong><small>Privéomgeving</small></span>
          <button type="button" class="icon-button" data-logout aria-label="Uitloggen" title="Uitloggen">${icon('logout')}</button>
        </div>
      </div>
    </aside>
    <main id="workspace" class="workspace ${page==='omzet'?'revenue-workspace':''}">
      ${page==='overview'&&!view?overviewHeading():`
        <header class="workspace-heading">
          <div><h1 tabindex="-1">${view?'Nota '+numberLabel(view):titles[page]}</h1>
          ${view?'':`<p>${descriptions[page]}</p>`}</div>
          <time class="workspace-date" datetime="${today()}">${escape(dateLabel(today()))}</time>
        </header>`}
      <div class="notice" data-status role="status" tabindex="-1" hidden></div>
      ${content}
    </main>
  </div>`;
  if(view&&!invoice){
    const version=sessionVersion;
    const status=app.querySelector('[data-detail-status]');
    findInvoice(db,view).then(found=>{
      if(!currentSession(version)||!status.isConnected)return;
      if(found){state.detail=found;render();}else status.textContent='Deze nota is niet gevonden.';
    }).catch(error=>{if(status.isConnected)status.textContent=errorMessage(error);});
  }
  const invoiceForm=app.querySelector('#invoice-form');
  if(invoiceForm)restoreDraft(invoiceForm);
  if(page==='omzet'&&!view)showRevenue(app.querySelector('#revenue-root'));
  document.title=(invoice?'Nota '+numberLabel(invoice.number):titles[page])+' · JimDesigns';
}
async function showRevenue(root){
  const version=sessionVersion;
  root.innerHTML='<p role="status">E-mailomzet laden…</p>';
  try{
    const {mountRevenue}=await import('./revenue/mount.tsx');
    if(!currentSession(version)||!root.isConnected)return;
    const authorize=async()=>{
      if(!currentSession(version)||!root.isConnected)throw new Error('Open E-mailomzet opnieuw.');
      const headers={Authorization:'Bearer '+await user.getIdToken()};
      if(!development)headers['X-Firebase-AppCheck']=(await getToken(appCheck,false)).token;
      return headers;
    };
    releaseRevenue=mountRevenue(root,authorize,draft=>{
      if(!currentSession(version)||!root.isConnected)return;
      if(drafts.has('omzet')&&!confirm('Je hebt nog een concept vanuit E-mailomzet. Wil je dat vervangen?'))return;
      clearDraft('omzet');
      revenueInvoiceDraft=draft;
      navigate('?page=new&from=omzet');
    });
  }catch{
    if(currentSession(version)&&root.isConnected)root.innerHTML='<p role="alert">E-mailomzet kon niet worden geladen. <a class="inline-link" href="?page=omzet">Opnieuw proberen</a></p>';
  }
}
async function refresh(){
  const ref=db, next=await load(ref);
  if(db!==ref || !user || auth.currentUser?.uid!==user.uid)return;
  state=next;render();
}
function download(bytes,type,name){const url=URL.createObjectURL(new Blob([bytes],{type}));const link=document.createElement('a');link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);}
const loginForm=document.querySelector('#login-form');
const switchMode=document.querySelector('#auth-switch');
const submitAuth=loginForm.querySelector('button[type="submit"]');
const reveal=document.querySelector('#show-password');
const remember=document.querySelector('#remember-email');
const rememberedEmailKey='jimdesigns.login.email';
function restoreEmail(){
  try{
    const saved=localStorage.getItem(rememberedEmailKey);
    remember.checked=Boolean(saved);
    loginForm.elements.email.value=saved||'';
  }catch{remember.closest('label').hidden=true;}
}
function storeEmail(email){
  try{
    if(remember.checked && email)localStorage.setItem(rememberedEmailKey,email);
    else localStorage.removeItem(rememberedEmailKey);
  }catch{remember.closest('label').hidden=true;}
}
remember.addEventListener('change',()=>{if(!remember.checked)storeEmail('');});
function showPassword(show){
  loginForm.elements.password.type=show?'text':'password';
  reveal.setAttribute('aria-pressed',String(show));
}
reveal.addEventListener('click',()=>showPassword(loginForm.elements.password.type==='password'));
restoreEmail();

function replaceWorkspacePath(path){
  const url=new URL(location.href);
  url.pathname=path;
  url.searchParams.delete('account');
  history.replaceState(null,'',url);
}

let signup=false;
let sessionVersion=0;
const currentSession=version=>sessionVersion===version && user && auth.currentUser===user;
function setAuthLocation(register,replace=false){
  const url=new URL(location.href);
  if(register)url.searchParams.set('account','aanmaken');
  else url.searchParams.delete('account');
  if(url.href!==location.href)history[replace?'replaceState':'pushState'](null,'',url);
  authMode(register);
}
function authMode(register){
  signup=register;
  login.dataset.mode=signup?'register':'login';
  document.title=(signup?'Account aanmaken':'Inloggen')+' · JimDesigns';
  showPassword(false);
  document.querySelector('#signup-password-help').hidden=!signup;
  if(signup)loginForm.elements.password.setAttribute('aria-describedby','signup-password-help');
  else loginForm.elements.password.removeAttribute('aria-describedby');
  document.querySelector('#auth-title').textContent=signup?'Account aanmaken':'Inloggen';
  document.querySelector('#auth-help').textContent=signup?'Na het aanmelden krijg je een e-mail om je account te bevestigen.':'Ga verder naar je dashboard.';
  loginForm.elements.password.autocomplete=signup?'new-password':'current-password';
  loginForm.elements.password.minLength=signup?12:1;
  loginForm.elements.password.value='';
  submitAuth.textContent=signup?'Account aanmaken':'Inloggen';
  switchMode.textContent=signup?'Terug naar inloggen':'Maak een account aan';
  document.querySelector('#login-status').hidden=true;
}
const registrationRequested=()=>new URLSearchParams(location.search).get('account')==='aanmaken';
authMode(registrationRequested());
switchMode.addEventListener('click',()=>{
  setAuthLocation(!signup);
  document.querySelector('#auth-title').focus();
});
loginForm.addEventListener('submit',async event=>{
  event.preventDefault();if(busy)return;
  const values=formData(loginForm),email=values.email.trim().toLowerCase();
  const button=submitAuth;
  let created=false;
  busy=true;switchMode.disabled=true;button.disabled=true;
  showPassword(false);
  button.textContent=signup?'Account aanmaken…':'Inloggen…';
  try{
    if(signup){
      const credential=await createUserWithEmailAndPassword(auth,email,values.password);
      created=true;
      await sendEmailVerification(credential.user);
      await signOut(auth);setAuthLocation(false,true);loginNotice('Controleer je inbox. Bevestig je e-mailadres en log daarna in.');
    }else{
      const credential=await signInWithEmailAndPassword(auth,email,values.password);
      if(credential.user.uid!==OWNER && !credential.user.emailVerified){
        await sendEmailVerification(credential.user);
        await signOut(auth);loginNotice('Er is een bevestigingsmail verstuurd. Open de link en log opnieuw in.');
      }
    }
    loginForm.elements.password.value='';
  }catch(error){
    if(auth.currentUser && auth.currentUser.uid!==OWNER && !auth.currentUser.emailVerified)await signOut(auth);
    if(created)setAuthLocation(false,true);
    loginNotice(created?'Je account is aangemaakt. Log opnieuw in om de bevestigingsmail te versturen.':error.code==='auth/email-already-in-use'?'Probeer in te loggen met je bestaande account.':errorMessage(error));
  }finally{busy=false;button.disabled=false;switchMode.disabled=false;button.textContent=signup?'Account aanmaken':'Inloggen';}
});
app.addEventListener('submit',async event=>{
  const form=event.target.closest('[data-form]');if(!form)return;event.preventDefault();if(busy||!form.reportValidity())return;
  const version=sessionVersion;
  const values=formData(form),button=form.querySelector('button[type="submit"]');busy=true;button.disabled=true;const previous=button.innerHTML;button.textContent='Opslaan…';
  try {
    if(form.dataset.form==='invoice'){
      rememberDraft(form);
      const invoice=await createInvoice(db,{...values,request_key:form.dataset.key});
      if(!currentSession(version))return;
      clearDraft(form.dataset.draft);
      state.detail=invoice;
      navigate('?view='+invoice.number);
      try{await refresh();}
      catch{if(currentSession(version))notice('Nota '+numberLabel(invoice.number)+' is opgeslagen. Vernieuw de pagina om de lijst bij te werken.',true);return;}
      if(currentSession(version))notice('Nota '+numberLabel(invoice.number)+' is opgeslagen.');
    }
    if(form.dataset.form==='work'){await saveWork(db,form.dataset.key,workEntry(values));await refresh();if(!currentSession(version))return;notice('Werkblok opgeslagen.');}
    if(form.dataset.form==='customer'){await saveCustomer(db,values,Number(form.dataset.id)||null);await refresh();if(!currentSession(version))return;navigate('?page=customers');notice('Klantgegevens opgeslagen. Bestaande nota’s blijven gelijk.');}
    if(form.dataset.form==='seller'){await saveSeller(db,values);await refresh();if(!currentSession(version))return;notice('Jouw gegevens zijn opgeslagen voor nieuwe nota’s.');}
    if(form.dataset.form==='design'){await saveDesign(db,values);await refresh();if(!currentSession(version))return;notice('Ontwerp opgeslagen voor nieuwe nota’s.');}
    if(form.dataset.form==='password'){
      if(values.password.length<12||values.password.length>72)throw new Error('Kies een wachtwoord van 12 tot 72 tekens.');
      if(values.password!==values.confirmation)throw new Error('De twee wachtwoorden zijn niet hetzelfde.');
      await reauthenticateWithCredential(user,EmailAuthProvider.credential(user.email,values.current_password));await updatePassword(user,values.password);authenticatedAt=await openSession(db,user);form.reset();notice('Je wachtwoord is gewijzigd.');
    }
  }catch(error){if(currentSession(version))notice(errorMessage(error),true);}finally{busy=false;if(button.isConnected){button.disabled=false;button.innerHTML=previous;}}
});
function showLogo(form,logo){
  form.elements.logo.value=logo;
  const image=form.querySelector('.nota-logo');
  if(logo)image.src=logo;else image.removeAttribute('src');
  image.hidden=!logo;
  form.querySelector('[data-remove-logo]').hidden=!logo;
}
app.addEventListener('change',async event=>{
  const input=event.target;
  if(input.id!=='nota-logo')return;
  const form=input.form,file=input.files[0];
  input.setCustomValidity('');
  const submit=form.querySelector('[type=submit]');
  if(!file){submit.disabled=false;return;}
  submit.disabled=true;
  try{
    const logo=await prepareLogo(file);
    if(input.files[0]===file)showLogo(form,logo);
  }catch(error){
    if(input.files[0]===file){
      input.value='';
      notice(error.message,true);
    }
  }finally{
    if(!input.files.length||input.files[0]===file)submit.disabled=false;
  }
});
app.addEventListener('input',event=>{
  const designForm=event.target.closest('[data-form="design"]');
  if(designForm){
    const sample=designForm.querySelector('.design-sample');
    sample.dataset.font=designForm.elements.font.value;
    sample.style.setProperty('--nota-accent',accents[designForm.elements.accent.value]);
    return;
  }
  const work=event.target.closest('[data-form="work"]');
  if(work){
    const total=work.querySelector('[data-work-total]');
    try{total.textContent=money(workEntry({...formData(work),description:'Werk'}).amount_cents);}
    catch{total.textContent='—';}
    return;
  }
  const form=event.target.closest('#invoice-form');
  if(form){rememberDraft(form);updateInvoicePreview(form);}
});
function updateInvoicePreview(form){
  form.querySelector('[data-discard]').hidden=false;
  const values=formData(form);
  const discount=form.elements.discount_percent,error=document.querySelector('#discount-error');let totals={amount_cents:0},valid=false;
  discount.setCustomValidity('');discount.removeAttribute('aria-invalid');if(error){error.hidden=true;error.textContent='';}
  try{totals=discountedAmount(values.amount,values.discount_percent);valid=true;}
  catch(problem){if(problem.message.includes('korting')){discount.setCustomValidity(problem.message);discount.setAttribute('aria-invalid','true');if(error){error.textContent=problem.message;error.hidden=false;}}}
  const customer=state.customers.find(c=>c.id===Number(values.customer_id))||{name:'Kies een klant',company:'',address:'',city:''};
  document.querySelector('#customer-summary').innerHTML=partyLines(customer);
  document.querySelector('#draft-preview').innerHTML=paper({number:state.sequence.next_number,customer,seller:state.seller,description:values.description,...totals,valid_amount:valid,date:/^\d{4}-\d{2}-\d{2}$/.test(values.date)?values.date:today()},true);
}
app.addEventListener('click',async event=>{
  const button=event.target.closest('button'),link=event.target.closest('a');
  if(link&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){
    const url=new URL(link.href);
    if(url.origin===location.origin&&url.pathname===location.pathname){
      event.preventDefault();
      const form=link.closest('#invoice-form');
      if(form&&url.searchParams.get('page')==='customers')rememberDraft(form);
      navigate(url.search);
      return;
    }
  }
  if(button?.matches('.menu-toggle')){
    button.setAttribute('aria-expanded',String(button.getAttribute('aria-expanded')!=='true'));
    return;
  }
  if(!button)return;
  if(button.hasAttribute('data-remove-logo')){
    const form=button.form;
    form.querySelector('#nota-logo').value='';
    showLogo(form,'');
    form.querySelector('[type=submit]').disabled=false;
    return;
  }
  if(button.hasAttribute('data-logout')){
    if(!drafts.size||confirm('Bij uitloggen vervallen je conceptnota’s. Wil je uitloggen?'))await signOut(auth);
    return;
  }
  if(button.hasAttribute('data-discard')&&!busy){
    if(confirm('Wil je deze conceptnota wissen?')){
      const key=button.form.dataset.draft;
      clearDraft(key);
      if(key==='omzet')navigate('?page=omzet');
      else render();
    }
    return;
  }
  if(busy)return;
  const version=sessionVersion;
  if(button.matches('[data-refresh],[data-older]'))return updateInbox(button.hasAttribute('data-older'),true);
  if(!button.matches('[data-download],[data-backup],[data-request]'))return;
  if(button.dataset.request&&button.closest('[aria-busy]'))return;
  busy=true;button.disabled=true;
  try{
    if(button.dataset.download){const number=Number(button.dataset.download);const invoice=state.invoices.find(i=>i.number===number)||(state.detail?.number===number&&state.detail);if(!invoice)throw new Error('Deze nota is niet beschikbaar.');const bytes=invoice.original_file?await historicalPdf(db,invoice.original_file):await (await import('./pdf.mjs')).invoicePdf(invoice);if(!currentSession(version))return;download(bytes,'application/pdf',(isOwner()?'JimDesigns-nota-':'Nota-')+numberLabel(invoice.number)+'.pdf');}
    if(button.hasAttribute('data-backup')){const backup=await exportBackup(db);if(!currentSession(version))return;download(JSON.stringify(backup,null,2),'application/json','JimDesigns-backup-'+today()+'.json');notice('Je administratie is gedownload. Bewaar het bestand privé.');}
    if(button.dataset.request){
      const item=state.requests.find(r=>r.id===button.dataset.request);
      if(!item)return;
      const status=button.dataset.status;
      await markRequest(db,item.id,status);
      if(!currentSession(version)||!state.requests.includes(item))return;
      if(item.status==='new')state.unreadCount=Math.max(0,state.unreadCount-1);
      item.status=status;
      updateInboxCount();
      if(button.isConnected){
        const row=button.closest('.request-item');
        row.querySelector('.request-state').textContent=status==='read'?'Gelezen':'Beantwoord';
        button.dataset.status='replied';
        if(status==='read')button.textContent='Markeer als beantwoord';
        else{button.remove();row.focus({preventScroll:true});}
      }
    }
  }catch(error){if(currentSession(version))notice(errorMessage(error),true);}finally{busy=false;if(button.isConnected)button.disabled=false;}
});
function closeMenu(event){
  const menu=app.querySelector('.menu-toggle[aria-expanded=true]');
  if(!menu)return;
  if(event.type==='keydown'){
    if(event.key!=='Escape')return;
    menu.focus();
  }else if(event.target.closest('.sidebar'))return;
  menu.setAttribute('aria-expanded','false');
}
document.addEventListener('keydown',closeMenu);
document.addEventListener('pointerdown',closeMenu);
document.addEventListener('focusin',closeMenu);
window.addEventListener('popstate',()=>{
  if(user){
    if(location.pathname==='/login')replaceWorkspacePath('/notas/');
    render();
  }else authMode(registrationRequested());
});
for(const type of ['pointerdown','keydown','scroll'])window.addEventListener(type,()=>{
  if(!user)return;const now=Date.now();
  if(now-lastActivity>1800000||now-authenticatedAt>28800000){signOut(auth).then(()=>loginNotice('Je sessie is verlopen. Log opnieuw in.'));return;}
  lastActivity=now;
  if(now-lastHeartbeat>60000){const version=sessionVersion;lastHeartbeat=now;openSession(db,user).catch(async()=>{if(!currentSession(version))return;await signOut(auth);loginNotice('Je sessie is verlopen. Log opnieuw in.');});}
},{passive:true});
setInterval(()=>{if(user&&(Date.now()-lastActivity>=1800000||Date.now()-authenticatedAt>=28800000)){signOut(auth).then(()=>loginNotice('Je sessie is verlopen. Log opnieuw in.'));}},30000);
onAuthStateChanged(auth,async next=>{
  const wasSignedIn=Boolean(user);
  sessionVersion++;
  initial.hidden=!next || (next.uid!==OWNER && !next.emailVerified);
  releaseRevenue();releaseRevenue=()=>{};drafts.clear();lastDraft=null;revenueInvoiceDraft=null;user=null;state=null;db=null;
  app.hidden=true;app.innerHTML='';login.hidden=!initial.hidden;document.querySelector('.skip').href='#main';
  if(!next){
    if(wasSignedIn){
      history.replaceState(null,'','/login');
      authMode(false);
      restoreEmail();
      loginForm.elements.email.focus();
    }
    return;
  }
  if(next.uid!==OWNER && !next.emailVerified){if(!busy){await signOut(auth);loginNotice('Bevestig je e-mailadres en log opnieuw in.');}return;}
  const ref=workspace(rootDb,next);
  try{
    const started=await openSession(ref,next);
    await initializeWorkspace(ref);
    const loaded=await load(ref);
    if(auth.currentUser!==next)return;
    user=next;db=ref;state=loaded;authenticatedAt=started;lastActivity=Date.now();lastHeartbeat=Date.now();
    if(location.pathname==='/login'||location.pathname==='/login/')replaceWorkspacePath('/notas/');
    if(loginForm.elements.email.value.trim().toLowerCase()===user.email?.toLowerCase())storeEmail(user.email);
    initial.hidden=true;login.hidden=true;app.hidden=false;render();document.querySelector('.skip').href='#workspace';
  }catch(error){if(auth.currentUser===next){await signOut(auth);loginNotice(errorMessage(error));}}
});
