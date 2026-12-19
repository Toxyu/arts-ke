import { getSupabase, apiRequest } from "./supabase";
import type { Auction, ApiEnvelope } from "../contracts/marketplace";
const $=(id:string):HTMLElement=>{const el=document.getElementById(id);if(!el)throw new Error("Missing page element: "+id);return el;};
let auctions:Auction[]=[];
function esc(value:unknown):string{return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]||c));}
function money(minor:number|null|undefined,currency:string):string{
 if(minor==null)return "No bids yet";
 try{return new Intl.NumberFormat("en-KE",{style:"currency",currency,maximumFractionDigits:2}).format(Number(minor)/100);}
 catch{return currency+" "+(Number(minor)/100).toLocaleString();}
}
function nextBid(a:Auction):number{return a.highest_bid_minor==null?a.starting_bid_minor:Number(a.highest_bid_minor)+Number(a.min_increment_minor);}
function countdown(end:string):string{const ms=new Date(end).getTime()-Date.now();if(ms<=0)return "Auction closed";const d=Math.floor(ms/86400000),h=Math.floor(ms%86400000/3600000),m=Math.floor(ms%3600000/60000),s=Math.floor(ms%60000/1000);return d?d+"d "+h+"h remaining":h?h+"h "+m+"m remaining":m+"m "+s+"s remaining";}
function card(a:Auction,allowBid:boolean):string{
 const live=a.status==="LIVE"&&new Date(a.ends_at).getTime()>Date.now();
 const min=nextBid(a);
 return '<article class="auction-card" data-auction="'+esc(a.id)+'"><span class="pill '+(live?"live":"")+'">'+(live?"Live now":esc(a.status))+'</span><h3>'+esc(a.title)+'</h3><p>'+esc(a.artist)+' · '+esc(a.category)+'</p><div class="bid-line"><span>Current bid</span><strong>'+money(a.highest_bid_minor,a.currency)+'</strong></div><div class="bid-line"><span>Next minimum</span><strong>'+money(min,a.currency)+'</strong></div><div class="bid-line"><span>Time</span><strong data-countdown="'+esc(a.ends_at)+'">'+countdown(a.ends_at)+'</strong></div>'+(allowBid&&live?'<form class="bid-form" data-bid-form="'+esc(a.id)+'"><input name="amount" type="number" min="'+(min/100).toFixed(2)+'" step="0.01" value="'+(min/100).toFixed(2)+'" required aria-label="Your bid in '+esc(a.currency)+'"><button type="submit">Place bid</button></form>':"")+'</article>';
}
function render():void{
 const live=auctions.filter(a=>a.status==="LIVE"&&new Date(a.ends_at).getTime()>Date.now());
 const scheduled=auctions.filter(a=>a.status==="SCHEDULED"&&new Date(a.ends_at).getTime()>Date.now());
 const ended=auctions.filter(a=>a.status==="ENDED"||new Date(a.ends_at).getTime()<=Date.now());
 $("liveCount").textContent=live.length+" open";
 $("liveAuctions").innerHTML=live.length?live.map(a=>card(a,true)).join(""):'<div class="empty">There are no live auctions at the moment. Check the scheduled room below or register for auction updates.</div>';
 $("scheduledAuctions").innerHTML=scheduled.length?scheduled.map(a=>card(a,false)).join(""):'<div class="empty">No upcoming auctions have been published yet. New sales will appear here after the ARTS KE team approves them.</div>';
 $("endedAuctions").innerHTML=ended.length?ended.map(a=>card(a,false)).join(""):'<div class="empty">The auction archive is empty. Completed auctions will be listed here.</div>';
}
async function load():Promise<void>{
 try{
  const response=await fetch("/api/v1/auctions",{headers:{Accept:"application/json"},cache:"no-store"});
  const result=await response.json() as ApiEnvelope<Auction[]>;
  if(!response.ok||!Array.isArray(result.data))throw new Error(result.error||"Auction service is unavailable.");
  auctions=result.data;render();
 }catch(error){
  $("liveAuctions").innerHTML='<div class="empty">'+esc(error instanceof Error?error.message:"Auctions could not be loaded.")+'</div>';
  $("scheduledAuctions").innerHTML='<div class="empty">Please refresh after the service is available.</div>';
 }
}
document.addEventListener("submit",async event=>{
 const form=(event.target as HTMLElement).closest<HTMLFormElement>("[data-bid-form]");
 if(!form)return;event.preventDefault();
 const id=form.dataset.bidForm||"",input=form.elements.namedItem("amount") as HTMLInputElement,button=form.querySelector("button");
 const amount=Number(input.value);
 if(!Number.isFinite(amount)||amount<=0){toast("Enter a valid bid amount.");return;}
 if(button)button.disabled=true;
 try{
  const client=await getSupabase();const {data:{user}}=await client.auth.getUser();
  if(!user){location.assign("/auth.html?mode=login&next=%2Fauctions.html");return;}
  const result=await apiRequest<ApiEnvelope<{bid_id:string}>>("/api/v1/auctions",{method:"POST",body:JSON.stringify({action:"bid",auction_id:id,amount_minor:Math.round(amount*100)})});
  toast("Bid accepted and recorded. Reference "+String(result.data.bid_id).slice(0,8).toUpperCase()+".");
  await load();
 }catch(error){toast(error instanceof Error?error.message:"Bid could not be placed.");}
 finally{if(button)button.disabled=false;}
});
function toast(message:string):void{const el=$("toast");el.textContent=message;el.style.display="block";window.setTimeout(()=>{el.style.display="none";},4500);}
function tick():void{document.querySelectorAll<HTMLElement>("[data-countdown]").forEach(el=>{el.textContent=countdown(el.dataset.countdown||"");});}
void load();window.setInterval(()=>{if(document.visibilityState==="visible")void load();},15000);window.setInterval(tick,1000);
