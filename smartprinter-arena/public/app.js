const $=id=>document.getElementById(id);
function estimate(){const p=(+$('copies').value||1)*(+$('pages').value||1)*($('colour').value==='colour'?10:2);$('estimate').textContent='₹'+p}
['copies','pages','colour'].forEach(id=>$(id).addEventListener('input',estimate));estimate();
$('form').addEventListener('submit',async e=>{e.preventDefault();const fd=new FormData(e.target);fd.append('shop',new URLSearchParams(location.search).get('shop')||'demo');
 const r=await fetch('/api/orders',{method:'POST',body:fd});const o=await r.json();
 $('msg').textContent=r.ok?`✅ Order ${o.id} sent! Pay ₹${o.price} at counter. Status: ${o.status}`:'❌ '+(o.error||'failed');loadOrders();});
async function act(id,a){await fetch(`/api/orders/${id}/${a}`,{method:'POST'});loadOrders()}
async function loadOrders(){const os=await(await fetch('/api/orders')).json();
 $('orders').innerHTML=os.length?os.map(o=>`<div class="order"><div><b>${o.customer}</b> <span class="badge">${o.status}</span><br>${o.file}<br>${o.copies} copies · ${o.pages} pages · ${o.colour} · <b>₹${o.price}</b><br><small>${new Date(o.created).toLocaleString()}</small></div>
 <div><button onclick="act('${o.id}','approve')">Approve</button><button class="ghost" onclick="act('${o.id}','reject')">Reject</button>
 <a href="/files/${o.saved}" target="_blank"><button>Print / Open</button></a><a href="/files/${o.saved}?dl=1"><button class="ghost">Download</button></a>
 <button class="ghost" onclick="act('${o.id}','done')">Done</button></div></div>`).join(''):'<p class="muted">No orders yet. Scan QR and upload a test file.</p>'}
loadOrders();setInterval(loadOrders,5000);
