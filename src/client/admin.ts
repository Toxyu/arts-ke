import { getSupabase, apiRequest } from "./supabase";
import type { ApiEnvelope } from "../contracts/marketplace";
type Artist={user_id:string;artist_name:string;biography:string|null;disciplines:string[];portfolio_url:string|null;created_at:string};
type Artwork={id:string;title:string;category:string;artist_user_id:string;submitted_at:string;artist_profiles:{artist_name:string;verification_status:string}};
type ApprovedArtwork={id:string;title:string;category:string;artist_profiles:{artist_name:string;verification_status:string}};
type Enquiry={id:string;sender_name:string;sender_email:string;topic:string;message:string;status:string;created_at:string};
type Queue={artists:Artist[];artworks:Artwork[];enquiries:Enquiry[];approvedArtworks:ApprovedArtwork[]};
const $=(id:string):HTMLElement=>{const el=document.getElementById(id);if(!el)throw new Error("Missing page element: "+id);return el;};
function esc(value:unknown):string{return String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]||c));}
function localInput(date:Date):string{const offset=date.getTimezoneOffset()*60000;return new Date(date.getTime()-offset).toISOString().slice(0,16);}
function notify(text:string):void{$("adminStatus").textContent=text;}
async function action(action:string,id:string,status?:string):Promise<void>{
 await apiRequest<ApiEnvelope<unknown>>("/api/v1/admin",{method:"POST",body:JSON.stringify({action,id,...(status?{status}:{})})});
 await load();
}
async function load():Promise<void>{
 const response=await apiRequest<ApiEnvelope<Queue>>("/api/v1/admin");
 const data=response.data;
 $("artistQueue").innerHTML=data.artists.length?data.artists.map(a=>'<article class="admin-item"><h3>'+esc(a.artist_name)+'</h3><p>'+esc(a.disciplines.join(" · "))+' · '+esc(a.biography||"No biography")+'</p><p>'+esc(a.portfolio_url||"No portfolio supplied")+'</p><div class="admin-actions"><button class="primary" data-action="verify_artist" data-id="'+esc(a.user_id)+'">Verify artist</button><button data-action="reject_artist" data-id="'+esc(a.user_id)+'">Reject</button></div></article>').join(""):'<div class="admin-empty">No pending artist profiles.</div>';
 $("artworkQueue").innerHTML=data.artworks.length?data.artworks.map(a=>'<article class="admin-item"><h3>'+esc(a.title)+'</h3><p>'+esc(a.category)+' · '+esc(a.artist_profiles.artist_name)+' · Artist status: '+esc(a.artist_profiles.verification_status)+'</p><p>Submitted '+esc(new Date(a.submitted_at).toLocaleString())+'</p><div class="admin-actions"><button class="primary" data-action="approve_artwork" data-id="'+esc(a.id)+'" '+(a.artist_profiles.verification_status!=="VERIFIED"?"disabled":"")+'>Approve artwork</button><button data-action="reject_artwork" data-id="'+esc(a.id)+'">Reject</button></div></article>').join(""):'<div class="admin-empty">No artwork submissions waiting for review.</div>';
 $("enquiryQueue").innerHTML=data.enquiries.length?data.enquiries.map(e=>'<article class="admin-item"><h3>'+esc(e.topic)+'</h3><p>'+esc(e.sender_name)+' · '+esc(e.sender_email)+' · '+esc(e.status)+'</p><p>'+esc(e.message)+'</p><div class="admin-actions"><button data-action="update_enquiry" data-status="IN_REVIEW" data-id="'+esc(e.id)+'">Mark in review</button><button data-action="update_enquiry" data-status="RESPONDED" data-id="'+esc(e.id)+'">Mark responded</button><button data-action="update_enquiry" data-status="CLOSED" data-id="'+esc(e.id)+'">Close</button></div></article>').join(""):'<div class="admin-empty">No open enquiries.</div>';
 const select=$("auctionArtwork") as HTMLSelectElement;
 select.innerHTML='<option value="">Select approved artwork</option>'+data.approvedArtworks.map(a=>'<option value="'+esc(a.id)+'">'+esc(a.title)+' — '+esc(a.artist_profiles.artist_name)+'</option>').join("");
 notify("Administrator permissions verified. Live moderation queues loaded from Supabase.");
}
async function init():Promise<void>{
 try{
  const client=await getSupabase();const {data:{user},error}=await client.auth.getUser();
  if(error)throw error;if(!user){location.replace("/auth.html?mode=login&next=%2Fadmin.html");return;}
  notify("Checking administrator role…");await load();
 }catch(error){notify(error instanceof Error?error.message:"Administrator workspace unavailable.");}
}
document.addEventListener("click",async event=>{
 const button=(event.target as HTMLElement).closest<HTMLButtonElement>("[data-action]");if(!button)return;
 const actionName=button.dataset.action||"",id=button.dataset.id||"",status=button.dataset.status;
 button.disabled=true;
 try{await action(actionName,id,status);notify("Moderation action saved.");}
 catch(error){notify(error instanceof Error?error.message:"Action could not be completed.");button.disabled=false;}
});
$("auctionForm").addEventListener("submit",async event=>{
 event.preventDefault();
 const button=$("createAuction") as HTMLButtonElement;
 const artworkId=($("auctionArtwork") as HTMLSelectElement).value;
 const start=($("auctionStart") as HTMLInputElement).value,end=($("auctionEnd") as HTMLInputElement).value;
 const starting=Number(($("auctionStarting") as HTMLInputElement).value),increment=Number(($("auctionIncrement") as HTMLInputElement).value),reserveText=($("auctionReserve") as HTMLInputElement).value;
 if(!artworkId||!start||!end||starting<=0||increment<=0){$("auctionStatus").textContent="Complete the auction details.";return;}
 button.disabled=true;button.textContent="Scheduling…";
 try{
  const result=await apiRequest<ApiEnvelope<{id:string;status:string}>>("/api/v1/auctions",{method:"POST",body:JSON.stringify({artwork_id:artworkId,starts_at:new Date(start).toISOString(),ends_at:new Date(end).toISOString(),starting_bid_minor:Math.round(starting*100),min_increment_minor:Math.round(increment*100),reserve_price_minor:reserveText?Math.round(Number(reserveText)*100):null,currency:"KES"})});
  $("auctionStatus").textContent="Auction scheduled. Reference "+result.data.id.slice(0,8).toUpperCase()+".";
  ($("auctionForm") as HTMLFormElement).reset();await load();
 }catch(error){$("auctionStatus").textContent=error instanceof Error?error.message:"Auction could not be scheduled.";}
 finally{button.disabled=false;button.textContent="Schedule auction";}
});
const now=new Date();$("auctionStart").setAttribute("min",localInput(now));$("auctionStart").setAttribute("value",localInput(new Date(now.getTime()+3600000)));$("auctionEnd").setAttribute("value",localInput(new Date(now.getTime()+86400000)));
void init();
