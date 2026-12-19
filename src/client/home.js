const grid=document.getElementById('artGrid');
let works=[];
let filter='All';
function esc(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function money(w){if(w.price_kes===null||w.price_kes===undefined)return 'Price on request';const currency=w.currency||'KES';try{return new Intl.NumberFormat('en-KE',{style:'currency',currency,maximumFractionDigits:0}).format(Number(w.price_kes));}catch{return currency+' '+Number(w.price_kes).toLocaleString();}}
function render(){
 const visible=works.filter(w=>filter==='All'||String(w.category||'').toLowerCase()===filter.toLowerCase());
 if(!visible.length){grid.innerHTML='<div style="grid-column:1/-1;padding:52px 20px;text-align:center;border:1px solid #e8e4dc;background:#faf9f6"><div class="eyebrow">Curated with care</div><h3 style="margin:12px 0">No approved artworks are listed yet.</h3><p style="color:#777;max-width:520px;margin:0 auto 18px">We publish real artwork after artist submission and review. Artists can introduce their work directly to our team.</p><button class="darkbtn" onclick="openModal(\'artist\')">Introduce your work ↗</button></div>';return;}
 grid.innerHTML=visible.map(w=>{
  const title=esc(w.title),artist=esc(w.artist),category=esc(w.category||'Artwork');
  const image=Array.isArray(w.image_urls)&&w.image_urls.length?'<img loading="lazy" src="'+esc(w.image_urls[0])+'" alt="'+title+' by '+artist+'">':'<div style="height:100%;min-height:250px;display:grid;place-items:center;background:#eeeae2;color:#746f65;font-size:12px">Image unavailable</div>';
  const subject=encodeURIComponent('Artwork enquiry: '+w.title);
  const body=encodeURIComponent('Hello ARTS KE, I would like to enquire about "'+w.title+'" by '+w.artist+'.');
  return '<article class="card"><div class="artbox">'+image+'<span class="tag">'+category+'</span></div><div class="cardinfo"><div class="cardtop"><div><h3>'+title+'</h3><div class="artist">By '+artist+'</div></div><div class="price">'+esc(money(w))+'</div></div><div class="meta"><span>'+esc(w.medium||category)+'</span><a href="mailto:hello@artske.com?subject='+subject+'&body='+body+'">Enquire ↗</a></div></div></article>';
 }).join('');
}
async function loadCatalogue(){
 grid.innerHTML='<div style="grid-column:1/-1;padding:40px;text-align:center;color:#777">Loading approved artworks…</div>';
 try{const response=await fetch('/api/artworks',{headers:{Accept:'application/json'}});const result=await response.json().catch(()=>({}));if(!response.ok||!Array.isArray(result.items))throw new Error(result.error||'Catalogue is temporarily unavailable.');works=result.items;render();}
 catch(error){grid.innerHTML='<div style="grid-column:1/-1;padding:40px;text-align:center;color:#777"><h3>We could not load the collection.</h3><p>Please refresh in a moment or contact <a href="mailto:hello@artske.com">hello@artske.com</a>.</p></div>';}
}
document.querySelectorAll('[data-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;document.querySelectorAll('[data-filter]').forEach(x=>x.classList.toggle('active',x===b));render();});

function openModal(type){if(type==='account'){location.href='/auth.html?mode=login';return;}const titles={artist:'Introduce your work',account:'Your collector space',auction:'Be first to the bidding room'};const desc={artist:'Tell us a little about yourself and the work you create. Our team will follow up as artist onboarding opens.',account:'Collector accounts are part of our next release. Leave your details and we will share updates.',auction:'Our first curated auction is in development. Leave your details to hear when bidding opens.'};const roleByType={artist:'Artist / creator',account:'Collector / buyer',auction:'Interested in auctions'};document.getElementById('modalTitle').textContent=titles[type]||titles.artist;document.getElementById('modalDesc').textContent=desc[type]||desc.artist;const role=document.getElementById('modalType');if(role)role.value=roleByType[type]||roleByType.artist;const status=document.getElementById('interestStatus');if(status)status.textContent='';document.getElementById('modal').classList.add('show')}
function closeModal(){document.getElementById('modal').classList.remove('show')}
const interestForm=document.getElementById('artistInterestForm');
interestForm.addEventListener('submit',async e=>{
  e.preventDefault();
  const button=document.getElementById('interestSubmit');
  const status=document.getElementById('interestStatus');
  if(button.disabled)return;
  const formData=new FormData(interestForm);
  const payload={name:String(formData.get('name')||'').trim(),email:String(formData.get('email')||'').trim(),role:String(formData.get('role')||''),portfolio_url:String(formData.get('portfolio_url')||'').trim()||null,website:String(formData.get('website')||'').trim()};
  if(payload.name.length<2||!/^\S+@\S+\.\S+$/.test(payload.email)){toast('Enter a valid name and email address.');return;}
  if(payload.portfolio_url){try{const u=new URL(payload.portfolio_url);if(!['http:','https:'].includes(u.protocol))throw new Error();}catch{toast('Enter a valid portfolio URL, including https://');return;}}
  button.disabled=true;button.textContent='Sending…';status.textContent='Submitting your interest securely…';
  try{
    const response=await fetch('/api/artist-interest',{method:'POST',headers:{'Content-Type':'application/json','Accept':'application/json'},body:JSON.stringify(payload)});
    const result=await response.json().catch(()=>({}));
    if(!response.ok||result.success!==true)throw new Error(result.error||'We could not submit your interest. Please try again.');
    status.textContent="Thanks, we'll be in touch.";
    toast("Thanks, we'll be in touch.");
    interestForm.reset();
    setTimeout(closeModal,900);
  }catch(error){status.textContent=error.message||'Submission failed. Please try again.';toast(status.textContent);}
  finally{button.disabled=false;button.textContent='Send interest';}
});
async function loadPaymentReadiness(){try{const r=await fetch('/api/payments',{headers:{Accept:'application/json'}});const d=await r.json();if(!r.ok||!d.providers)return;const labels={MPESA:'M-Pesa',CARD:'Visa / Mastercard',PAYPAL:'PayPal',CRYPTO:'Crypto'};document.getElementById('paymentRails').innerHTML=Object.entries(d.providers).map(([key,p])=>'<article class="payment-rail"><span class="payment-state">'+(p.available?'Activation pending':'Onboarding required')+'</span><strong>'+esc(labels[key]||p.label)+'</strong><p>'+esc(p.label)+' payment integration.</p></article>').join('');if(d.checkout_enabled!==true)document.getElementById('paymentNote').textContent='Checkout is currently disabled. These are planned provider integrations, not active payment methods. No payment will be requested or accepted until merchant onboarding, verified callbacks and reconciliation tests are complete.';}catch{/* Keep static onboarding states visible if the API is unavailable. */}}
function toast(s){const t=document.getElementById('toast');t.textContent=s;t.style.display='block';setTimeout(()=>t.style.display='none',3500)}
document.getElementById('modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal()});loadCatalogue();loadPaymentReadiness();
