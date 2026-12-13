// Arena Print shop UI — big buttons, Hindi/English, sound on new order.
// Works in Electron (window.arenaPrint) and plain browser (demo fallback).
const $ = id => document.getElementById(id);
const api = window.arenaPrint || null;
let S = { shop:'demo', shopName:'My Print Shop', printer:'', lang:'en', server:'http://localhost:4180', bw:2, colour:10 };
let orders = [], seen = new Set(), soundOn = true, firstLoad = true, wStep = 1;

const T = {
 en:{setupTitle:'Shop Setup — 1 minute',shopName:'Shop name',rates:'Rates (₹ per page)',printer:'Select printer',
  printerHint:'Approve = print on this printer.',testPrint:'🖨 Test Print',qrTitle:'Your Shop QR — stick on counter',
  poster:'🖨 Print QR Poster',back:'← Back',next:'Next →',finish:'Start ✓',pending:'New Orders',doneToday:'Printed Today',
  collected:'Collected',settings:'Settings',myQr:'My QR',queue:'Orders — take payment, tap Approve, print ready',
  empty:'No orders yet. Customer scans QR and uploads — order appears here with sound. 🔔',
  approve:'✅ Approve = Print',reject:'✕ Reject',printed:'✓ Printed',newOrder:'New print order!'},
 hi:{setupTitle:'Dukaan Setup — 1 minute',shopName:'Dukaan ka naam',rates:'Rate (₹ per page)',printer:'Printer chuno',
  printerHint:'Approve dabate hi isi printer par print hoga.',testPrint:'🖨 Test Print',qrTitle:'Aapka Shop QR — counter par lagao',
  poster:'🖨 QR Poster Print Karo',back:'← Peeche',next:'Aage →',finish:'Shuru Karo ✓',pending:'Naye Order',
  doneToday:'Aaj Print Hue',collected:'Paisa Aaya',settings:'Settings',myQr:'Mera QR',
  queue:'Order — paisa lo, Approve dabao, print ready',
  empty:'Abhi koi order nahi. Customer QR scan karke file bhejega, order yahan sound ke saath aayega. 🔔',
  approve:'✅ Approve = Print',reject:'✕ Mana Karo',printed:'✓ Print Ho Gaya',newOrder:'Naya print order!'}
};
function applyLang(){ const t=T[S.lang]||T.en;
  document.querySelectorAll('[data-i18n]').forEach(el=>{ if(t[el.dataset.i18n]) el.textContent=t[el.dataset.i18n]; });
  $('langBtn').textContent = S.lang==='en' ? 'हिंदी' : 'English';
  $('wNext').textContent = wStep===3 ? t.finish : t.next; }
function toast(msg){ const el=$('toast'); el.textContent=msg; el.classList.remove('hidden');
  setTimeout(()=>el.classList.add('hidden'),3500); }
function beep(){ if(!soundOn) return; try{ const ctx=new (window.AudioContext||window.webkitAudioContext)();
  [880,1174,880].forEach((f,i)=>{ const o=ctx.createOscillator(),g=ctx.createGain();
    o.frequency.value=f; o.connect(g); g.connect(ctx.destination);
    g.gain.setValueAtTime(.25,ctx.currentTime+i*.22); o.start(ctx.currentTime+i*.22); o.stop(ctx.currentTime+i*.22+.2); }); }catch{} }

async function loadSettings(){
  if(api){ Object.assign(S, await api.getSettings()); }
  else { try{ Object.assign(S, JSON.parse(localStorage.getItem('arenaPrint')||'{}')); }catch{} }
  $('shopLabel').textContent = S.shopName; applyLang();
  if(location.search.includes('demo')){localStorage.setItem('arenaPrintSetup','1');}
  else if(!localStorage.getItem('arenaPrintSetup') && !S.setupDone) showWizard();
}
async function saveSettings(){ if(api) await api.saveSettings(S);
  localStorage.setItem('arenaPrint', JSON.stringify(S)); $('shopLabel').textContent=S.shopName; }

function showWizard(){ $('wizard').classList.remove('hidden'); $('main').classList.add('hidden');
  $('wShopName').value=S.shopName; $('wBw').value=S.bw; $('wColour').value=S.colour;
  $('wQr').src=`${S.server}/api/qr/${S.shop}`; loadPrinters(); setStep(1); }
function hideWizard(){ $('wizard').classList.add('hidden'); $('main').classList.remove('hidden'); }
function setStep(n){ wStep=n;
  document.querySelectorAll('.wstep').forEach(el=>el.classList.toggle('hidden',+el.dataset.step!==n));
  document.querySelectorAll('.steps-dots span').forEach((el,i)=>el.classList.toggle('on',i<n));
  $('wBack').style.visibility=n===1?'hidden':'visible'; applyLang(); }
async function loadPrinters(){ const sel=$('wPrinter'); sel.innerHTML='<option value="">Windows default printer</option>';
  if(api){ (await api.listPrinters()).forEach(p=>{ const o=document.createElement('option');
    o.value=p.name; o.textContent=p.displayName+(p.isDefault?' ★ default':'');
    if(p.name===S.printer)o.selected=true; sel.appendChild(o); }); } }
$('wNext').onclick=async()=>{ S.shopName=$('wShopName').value.trim()||S.shopName;
  S.bw=+$('wBw').value||2; S.colour=+$('wColour').value||10; S.printer=$('wPrinter').value;
  await saveSettings();
  if(wStep<3) setStep(wStep+1);
  else { S.setupDone=true; await saveSettings(); localStorage.setItem('arenaPrintSetup','1');
    hideWizard(); toast('✓ Setup complete — QR counter par lagao'); } };
$('wBack').onclick=()=>setStep(Math.max(1,wStep-1));
$('settingsBtn').onclick=showWizard;
$('qrBtn').onclick=()=>{ showWizard(); setStep(3); };
$('testPrint').onclick=()=>posterPrint(true);
$('posterBtn').onclick=()=>posterPrint(false);
async function posterPrint(test){
  const html=`<body style="font-family:sans-serif;text-align:center;padding:40px">
    <h1 style="font-size:44px">${test?'Arena Print — Test Page':S.shopName}</h1>
    ${test?'<p style="font-size:24px">Printer sahi kaam kar raha hai ✓</p>':
    `<p style="font-size:28px">📱 Scan karo, file bhejo, print ready!</p>
     <img src="${S.server}/api/qr/${S.shop}" style="width:420px">
     <p style="font-size:22px">B/W ₹${S.bw}/page · Colour ₹${S.colour}/page<br>WhatsApp par file mat bhejo — QR scan karo</p>`}</body>`;
  if(api) await api.printPoster(html);
  else { const w=window.open('','_blank'); w.document.write(html); w.document.close(); w.print(); } }
$('langBtn').onclick=async()=>{ S.lang=S.lang==='en'?'hi':'en'; applyLang(); render(); await saveSettings(); };
$('soundBtn').onclick=()=>{ soundOn=!soundOn; $('soundBtn').textContent=soundOn?'🔔 Sound ON':'🔕 Sound OFF'; if(soundOn)beep(); };

async function fetchOrders(){
  try{ const r=await fetch(`${S.server}/api/orders`); if(!r.ok)throw 0;
    const list=await r.json(); $('conn').textContent='● Online'; $('conn').className='conn ok';
    const fresh=list.filter(o=>o.status==='Pending'&&!seen.has(o.id));
    if(fresh.length&&!firstLoad){ beep();
      fresh.forEach(o=>{ if(api)api.notify(T[S.lang].newOrder,`${o.customer} · ${o.copies} copies · ₹${o.price}`); });
      toast(`🔔 ${T[S.lang].newOrder} ${fresh[0].customer} — ₹${fresh[0].price}`); }
    list.forEach(o=>seen.add(o.id)); orders=list; firstLoad=false; render();
  }catch{ $('conn').textContent='● Offline — server check karo'; $('conn').className='conn bad'; }
}
function render(){ const t=T[S.lang];
  const pend=orders.filter(o=>o.status==='Pending'), done=orders.filter(o=>o.status==='Done'||o.status==='Approved');
  $('stPending').textContent=pend.length; $('stDone').textContent=done.length;
  $('stMoney').textContent='₹'+done.reduce((a,o)=>a+o.price,0);
  $('empty').style.display=orders.length?'none':'block';
  $('orders').innerHTML=orders.map(o=>`<div class="order ${o.status==='Pending'?'new':''}">
    <div class="info"><div class="name">${esc(o.customer)} ${o.phone?'· '+esc(o.phone):''}</div>
    <div class="meta">📄 ${esc(o.file)}<br>${o.copies} copies × ${o.pages} pages · ${o.colour} · ${o.status}</div></div>
    <div class="price">₹${o.price}</div>
    <div class="actions">${o.status==='Pending'
      ?`<button class="big approve" onclick="approve('${o.id}')">${t.approve}</button>
        <button class="big reject" onclick="act('${o.id}','reject')">${t.reject}</button>`
      :`<span class="done-badge">${o.status==='Rejected'?'✕ Rejected':t.printed}</span>`}</div></div>`).join('');
}
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
async function act(id,what){ await fetch(`${S.server}/api/orders/${id}/${what}`,{method:'POST'}); fetchOrders(); }
async function approve(id){ const o=orders.find(x=>x.id===id); if(!o)return;
  await act(id,'approve'); toast('🖨 Printing… '+o.customer);
  if(api){ const r=await api.printOrder(o); toast(r.ok?'✓ Print ho gaya':'⚠ '+r.message); }
  else window.open(`${S.server}/files/${o.saved}`,'_blank');
  await act(id,'done'); }
window.approve=approve; window.act=act;

loadSettings().then(()=>{ fetchOrders(); setInterval(fetchOrders,4000); });
