const navigation = document.getElementById('menu');
const menuButton = document.querySelector('.toggle');
const header = document.querySelector('.nav');
const narrow = matchMedia('(max-width: 860px)');

function setMenu(open) {
  navigation.hidden = narrow.matches && !open;
  menuButton.hidden = !narrow.matches;
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? 'Menu sluiten' : 'Menu openen');
}
setMenu(false);
menuButton.addEventListener('click', () => setMenu(navigation.hidden));
narrow.addEventListener('change', () => setMenu(false));
document.addEventListener('click', event => {
  if (!menuButton.contains(event.target) && !navigation.hidden) setMenu(false);
});
document.addEventListener('focusin', event => {
  if (!header.contains(event.target)) setMenu(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && narrow.matches && !navigation.hidden) {
    setMenu(false);
    menuButton.focus();
  }
});

// Keep the comparison open while visiting a project or the live contact form.
if (window.self !== window.top) {
  document.querySelectorAll('a[href^="https://"]').forEach(link => {
    link.target = '_blank';
    link.relList.add('noopener');
  });
}

const $ = selector => document.querySelector(selector);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const html = document.documentElement;
document.addEventListener('keydown',()=>html.classList.add('keys'),true);
document.addEventListener('pointerdown',()=>html.classList.remove('keys'),true);
function moving() { return !reduced.matches && !html.classList.contains('keys'); }

// A single, interruptible change of artwork. Wait for the next image before replacing it.
const replacements = new WeakMap();
function replaceImage(target,src,direction,duration=230) {
  replacements.set(target, src);
  if(target.getAttribute('src')===src) return;
  const image = new Image();
  image.src = src;
  image.decode().then(()=>{
    if(replacements.get(target)!==src) return;
    const previous=target.parentNode.querySelector('.outgoing');
    if(previous)previous.remove();
    if(moving()){
      const old=target.cloneNode();
      old.alt='';
      old.className='outgoing';
      target.after(old);
      const end=direction>0?'inset(0 100% 0 0)':'inset(0 0 0 100%)';
      const exit=old.animate([{clipPath:'inset(0 0 0 0)'},{clipPath:end}],{
        duration,easing:'cubic-bezier(.23,1,.32,1)'
      });
      exit.onfinish=exit.oncancel=()=>old.remove();
    }
    target.src=src;
  }).catch(()=>{if(replacements.get(target)===src)target.src=src});
}
const fan=$('.fan'), cards=[...fan.querySelectorAll('button')];
const fanBack=$('#fan-back'),fanNext=$('#fan-next');
function syncArrows(){
  fanBack.disabled=fan.scrollLeft<4;
  fanNext.disabled=fan.scrollLeft+fan.clientWidth>=fan.scrollWidth-4;
}
fan.addEventListener('scroll',syncArrows,{passive:true});
new ResizeObserver(syncArrows).observe(fan);
syncArrows();
function slide(n) {
  fan.scrollBy({left:n*(cards[1].offsetLeft-cards[0].offsetLeft)*(innerWidth<=720?1:3),behavior:moving()?'smooth':'instant'});
}
fanBack.addEventListener('click',()=>slide(-1));
fanNext.addEventListener('click',()=>slide(1));
fan.addEventListener('keydown',e=>{
  if(['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();slide(e.key==='ArrowRight'?1:-1);
  }
});
const entrance = new IntersectionObserver(entries=>{
 if(entries[0].isIntersecting){
   if(moving())fan.classList.add('play');
   entrance.disconnect();
 }
});
entrance.observe(fan);

const reader = $('dialog');
const live = $('#live-mail');
const flowButtons = [...document.querySelectorAll('[data-flow]')];
const phone = $('.phone');
const all = cards.map(b=>b.dataset.mail);
const flows = flowButtons.map(b=>b.dataset.flow);
const pair = ['soda-1','soda-2'];
let queue = all;
let index = 0;
function chooseFlow(id){
  const direction=flows.indexOf(id)-flows.indexOf(phone.dataset.mail);
  flowButtons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.flow===id)));
  phone.dataset.mail=$('.flow-detail .line').dataset.mail=id;
  phone.setAttribute('aria-label','Open de e-mail van Slowday. '+designs[id].subject);
  const target=phone.querySelector('img');
  target.alt=designs[id].subject;
  replaceImage(target,'/mailstudio/beeld/'+id+'.jpg',direction);
  $('.flow-detail p').textContent=designs[id].why;
}
flowButtons.forEach(button=>button.addEventListener('click',()=>chooseFlow(button.dataset.flow)));
chooseFlow('welkom');

function readAt(n) {
  index=(n+queue.length)%queue.length;
  const id=queue[index],mail=designs[id];
  $('#sender').textContent=mail.brand+' · '+(flows.includes(id)?'Automatische mail':'Campagne');
  $('#subject').textContent=mail.subject;
  $('#context').textContent=mail.why;
  $('#position').textContent=(index+1)+' van '+queue.length;
  const iframe = document.createElement('iframe');
  iframe.title=mail.brand+' | '+mail.subject;
  iframe.src=mail.url;
  live.replaceChildren(iframe);
}
document.querySelectorAll('[data-mail]').forEach(button=>{
  button.setAttribute('aria-haspopup','dialog');
  button.addEventListener('click',()=>{
    const id=button.dataset.mail;
    queue=button.closest('.flows')?flows:button.closest('.campaign')?pair:all;
    readAt(queue.indexOf(id));
    reader.showModal();
  });
});
function arrows(e){
  if(e.key==='ArrowLeft')readAt(index-1);
  if(e.key==='ArrowRight')readAt(index+1);
}
$('#prev').addEventListener('click',()=>readAt(index-1));
$('#next-mail').addEventListener('click',()=>readAt(index+1));
$('#dismiss').addEventListener('click',()=>reader.close());
reader.addEventListener('click',e=>{ if(e.target===reader) reader.close() });
reader.addEventListener('keydown',arrows);
window.addEventListener('message',e=>{
  if(!reader.open||e.source!==live.firstElementChild?.contentWindow||e.data?.type!=='jd:read')return;
  html.classList.add('keys');
  if(e.data.key==='Escape')reader.close();
  else if(['ArrowLeft','ArrowRight'].includes(e.data.key)){
    $('#dismiss').focus({preventScroll:true});
    arrows(e.data);
  }
});
reader.addEventListener('close',()=>{
  if(queue===flows)chooseFlow(queue[index]);
});

// Amounts are calculated in whole cents. The minimum is a floor on the fee.
const orders=$('#orders'),basket=$('#basket');
const money = new Intl.NumberFormat('nl-NL',{style:'currency',currency:'EUR',minimumFractionDigits:0,maximumFractionDigits:2});
const euros = cents=>money.format(cents/100).replace(/\s/g,'');
function updatePrice(){
  const n=orders.valueAsNumber,price=basket.valueAsNumber;
  const total=n*price*100;
  const fee=Math.max(25000,n*price*19);
  $('#order-count').textContent=n;
  $('#basket-cost').textContent=euros(price*100);
  basket.setAttribute('aria-valuetext',euros(price*100));
  $('#turnover').textContent=euros(total);
  $('#revenue-line').textContent=n+(n===1?' bestelling van ':' bestellingen van ')+euros(price*100);
  $('#remainder').textContent=euros(total-fee);
  $('#remainder').classList.toggle('negative',fee>total);
  $('#fee-line').textContent=fee===25000?'Het minimum van €250 geldt.':'Mijn vergoeding is '+euros(fee)+' (19%).';
}
orders.addEventListener('input',updatePrice);
basket.addEventListener('input',updatePrice);
updatePrice();

const choices=[...document.querySelectorAll('[data-site]')];
let current=0;
choices.forEach((button,n)=>button.addEventListener('click',()=>{
  const [id,name,type,idea]=projects[n],dir=Math.sign(n-current);
  current=n;
  choices.forEach(b=>b.setAttribute('aria-pressed',String(button===b)));
  replaceImage($('.desktop img'),'/mailstudio/beeld/'+id+'-1440.jpg',dir,260);
  replaceImage($('.mobile img'),'/mailstudio/beeld/'+id+'-390.jpg',dir,280);
  $('#project-name').textContent=name;
  $('#project-note').textContent=idea;
  $('#web-preview .devices').setAttribute('aria-label','Open de website van '+name+' in een nieuw tabblad');
  $('#web-preview .devices').href=$('.site-foot a').href='/mailstudio/sites/'+id+'.html';
}));

// Keep the section visible in the small navigation even while jumping by anchor.
const sections = ['werk','flows','campagnes','samen','prijzen','vragen','websites','contact'].map(id=>document.getElementById(id));
const navLinks = [...navigation.querySelectorAll('a')];
let currentSection='';
function highlightSection(){
  const line=innerHeight*.32;
  const section=sections.find(el=>{
    const rect=el.getBoundingClientRect();
    return rect.top<=line && rect.bottom>line;
  });
  const active = section?.id==='campagnes'?'flows':section?.id;
  if(currentSection===active)return;
  currentSection=active;
  navLinks.forEach(link=>{
    if(link.hash==='#'+active)link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  });
}
let sectionWatch;
function observeSections(){
  sectionWatch?.disconnect();
  sectionWatch=new IntersectionObserver(highlightSection,{
    rootMargin:'-'+Math.floor(innerHeight*.32)+'px 0px -'+Math.floor(innerHeight*.67)+'px 0px'
  });
  sections.forEach(section=>sectionWatch.observe(section));
}
observeSections();
window.addEventListener('resize',observeSections);

// Old links may arrive with an anchor pointing at a folded section.
function openLinkedSection(){
  const target=document.getElementById(location.hash.slice(1));
  if(!target) return;
  const panel=target.closest('details');
  if(panel && !panel.open){
    panel.open=true;
    target.scrollIntoView({block:'start',behavior:'instant'});
  }
}
window.addEventListener('hashchange',openLinkedSection);
window.addEventListener('pageshow',openLinkedSection);
document.querySelectorAll('a[href="#onderdeel-3"], a[href="#websites"]').forEach(link=>{
  link.addEventListener('click',()=>{document.querySelector(link.hash).open=true;});
});
