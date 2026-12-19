/* ARTS KE — Supabase browser integration.
 * Only the publishable key is used here. Database and Storage RLS enforce access.
 */
(() => {
  const SUPABASE_URL = 'https://gkgleosbmvtwowahupug.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_ktgVS4jTIqzOURgcGIdrlQ_sXJ7wL9T';
  const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true }
  });
  const $ = (s, root=document) => root.querySelector(s);
  const esc = (v='') => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const flash = (msg) => { if (typeof toast === 'function') toast(msg); else alert(msg); };
  const cleanEmail = v => String(v || '').trim().toLowerCase();
  const validPassword = p => typeof p === 'string' && p.length >= 12 && p.length <= 128;
  const fileExt = f => ({'image/jpeg':'jpg','image/png':'png','image/webp':'webp'}[f.type]);
  const accountForm = () => `
    ${banner('Your ARTS KE space','Create your account.','A secure place to save discoveries, manage artwork and follow your enquiries.')}
    <section class="wrap two"><div><h2>Built around your creative world.</h2><p class="legal">Email confirmation is required. Your account starts with buyer access; artist submissions are reviewed separately. Never share your password with anyone.</p><div class="notice">Use a unique password of at least 12 characters. ARTS KE staff cannot see it.</div></div>
    <form class="panel" id="auth-signup"><h3>Create an account</h3>
      <div class="field"><label>Full name</label><input name="display_name" required minlength="2" maxlength="100" autocomplete="name"></div>
      <div class="field"><label>Email</label><input name="email" type="email" required autocomplete="email"></div>
      <div class="field"><label>Password (12+ characters)</label><input name="password" type="password" required minlength="12" maxlength="128" autocomplete="new-password"></div>
      <label class="small"><input type="checkbox" required> I agree to the <a href="#terms"><u>terms</u></a> and <a href="#privacy"><u>privacy notice</u></a>.</label>
      <p><button class="btn" type="submit">Create secure account ↗</button></p><p class="small">Already registered? <a href="#signin"><u>Sign in</u></a></p><p class="small" id="auth-msg" aria-live="polite"></p>
    </form></section>`;
  const signinForm = () => `
    <section class="wrap two"><div><div class="eyebrow">Welcome back</div><h1 class="page-title">Your collection<br>is waiting.</h1><p class="legal">Sign in to manage saved artworks, enquiries and your ARTS KE profile.</p></div>
    <form class="panel" id="auth-signin"><h3>Sign in</h3><div class="field"><label>Email</label><input name="email" type="email" required autocomplete="email"></div><div class="field"><label>Password</label><input name="password" type="password" required autocomplete="current-password"></div><button class="btn" type="submit">Sign in ↗</button><p class="small"><button class="outline" type="button" id="forgot-password">Forgot password?</button></p><p class="small">New to ARTS KE? <a href="#account"><u>Create an account</u></a></p><p class="small" id="auth-msg" aria-live="polite"></p></form></section>`;
  const sellForm = () => `
    ${banner('For artists & creators','Present your work.','Create an artist profile and submit original artwork for review. Your work is not published until approved.')}
    <section class="wrap two"><div><h2>Creator-first by design.</h2><p class="legal">You retain ownership. If you ask ARTS KE to represent you, the scope and commission must be agreed in a separate written authorization before any sale.</p><div class="notice">Images: JPG, PNG or WebP, up to 8 MB each. Upload only work you own or are authorized to represent.</div></div>
    <form class="panel" id="artwork-form"><h3>Artist profile & artwork submission</h3>
      <div class="field"><label>Artist / creator name</label><input name="artist_name" required maxlength="160"></div>
      <div class="field"><label>Creative discipline</label><select name="category" required><option value="">Choose one</option><option>Painting</option><option>Sculpture</option><option>Photography</option><option>Craft & objects</option><option>Digital art</option><option>Fashion & textile</option><option>Other</option></select></div>
      <div class="field"><label>Short artist biography</label><textarea name="biography" maxlength="3000"></textarea></div>
      <hr><h3>Artwork details</h3>
      <div class="field"><label>Artwork title</label><input name="title" required minlength="2" maxlength="180"></div>
      <div class="field"><label>Description</label><textarea name="description" required minlength="20" maxlength="5000"></textarea></div>
      <div class="field"><label>Medium / materials</label><input name="medium" maxlength="160"></div>
      <div class="field"><label>Dimensions</label><input name="dimensions" maxlength="100"></div>
      <div class="field"><label>Year created</label><input name="year_created" type="number" min="1000" max="2100"></div>
      <div class="field"><label>Asking price (KES)</label><input name="price_kes" type="number" min="0" step="1"></div>
      <div class="field"><label>Artwork images (max 5)</label><input name="images" type="file" accept="image/jpeg,image/png,image/webp" multiple required></div>
      <label class="small"><input type="checkbox" name="ownership" required> I confirm I own this work or have written authority to submit it, and the details are accurate.</label>
      <p><button class="btn" type="submit">Save and submit for review ↗</button></p><p class="small" id="art-msg" aria-live="polite"></p>
    </form></section>`;
  const dashboardPage = async () => {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error || !user) { location.hash='signin'; return '<div class="wrap">Please sign in.</div>'; }
    const { data: profile } = await supabase.from('profiles').select('display_name').eq('id',user.id).maybeSingle();
    const { data: items, error: itemErr } = await supabase.from('artworks').select('id,title,description,category,status,price_kes,image_paths,created_at').eq('artist_user_id',user.id).order('created_at',{ascending:false});
    const rows = await Promise.all((items || []).map(async item => {
      const first = item.image_paths?.[0];
      let image = '';
      if (first) { const {data} = await supabase.storage.from('artworks').createSignedUrl(first,1800); image=data?.signedUrl || ''; }
      return `<article class="panel" style="margin:12px 0;display:flex;gap:16px;align-items:flex-start">${image?`<img src="${esc(image)}" alt="" style="width:110px;height:110px;object-fit:cover">`:''}<div><h3>${esc(item.title)}</h3><p class="small">${esc(item.category)} · ${esc(item.status)} · ${item.price_kes == null?'Price on request':'KES '+Number(item.price_kes).toLocaleString()}</p><p class="small">${esc(item.description)}</p></div></article>`;
    })).join('');
    return `${banner('Your ARTS KE dashboard','Welcome, '+esc(profile?.display_name || user.email || 'member')+'.','Your saved work and creator submissions.')}`
      +'<section class="wrap"><div class="actions"><button class="btn" onclick="go(\'sell\')">Submit artwork ↗</button><button class="outline" id="signout">Sign out</button></div><h2>Your artwork submissions</h2>'
      +(itemErr?'<div class="notice warn">Could not load your artwork. Please refresh or contact support.</div>':(rows||'<p class="small">No artwork submissions yet.</p>'))+'</section>';
  };
  window.account = accountForm;
  window.signin = signinForm;
  window.sell = sellForm;
  window.dashboard = () => '<section class="wrap"><p>Loading your private dashboard…</p></section>';
  const oldRender = window.render;
  window.render = function() {
    const page=(location.hash.slice(1)||'home');
    if(page==='dashboard'){ app.innerHTML='<section class="wrap">Loading your private dashboard…</section>'; dashboardPage().then(html=>{if(location.hash==='#dashboard'){app.innerHTML=html;bind();}}); window.scrollTo(0,0); return; }
    if(oldRender) oldRender();
    if(page==='account'||page==='signin'||page==='sell') app.innerHTML=page==='account'?accountForm():page==='signin'?signinForm():sellForm();
  };
  window.removeEventListener('hashchange', oldRender);
  window.addEventListener('hashchange', window.render);
  window.addEventListener('hashchange',()=>setTimeout(bind,0));
  function bind(){
    const signup=$('#auth-signup');
    if(signup&&!signup.dataset.bound){signup.dataset.bound='1';signup.addEventListener('submit',async e=>{
      e.preventDefault();const f=new FormData(signup),email=cleanEmail(f.get('email')),password=f.get('password'),name=String(f.get('display_name')||'').trim();
      const msg=$('#auth-msg');if(!validPassword(password)){msg.textContent='Use a password between 12 and 128 characters.';return;}
      const btn=$('button[type=submit]',signup);btn.disabled=true;msg.textContent='Creating your account…';
      const {data,error}=await supabase.auth.signUp({email,password,options:{data:{display_name:name},emailRedirectTo:location.origin+location.pathname+'#signin'}});
      btn.disabled=false;msg.textContent=error?error.message:(data.session?'Account created. You are signed in.':'Check your email and confirm your address before signing in.');
    });}
    const signin=$('#auth-signin');
    if(signin&&!signin.dataset.bound){signin.dataset.bound='1';signin.addEventListener('submit',async e=>{
      e.preventDefault();const f=new FormData(signin),email=cleanEmail(f.get('email')),password=f.get('password'),msg=$('#auth-msg'),btn=$('button[type=submit]',signin);
      btn.disabled=true;msg.textContent='Signing in…';const {error}=await supabase.auth.signInWithPassword({email,password});btn.disabled=false;
      if(error)msg.textContent=error.message;else location.hash='dashboard';
    });}
    const forgot=$('#forgot-password');if(forgot&&!forgot.dataset.bound){forgot.dataset.bound='1';forgot.addEventListener('click',async()=>{const email=cleanEmail($('#auth-signin [name=email]')?.value);if(!email){flash('Enter your email address first.');return;}const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname+'#signin'});flash(error?error.message:'If the account exists, a password reset email has been sent.');});}
    const signout=$('#signout');if(signout&&!signout.dataset.bound){signout.dataset.bound='1';signout.addEventListener('click',async()=>{await supabase.auth.signOut();location.hash='signin';});}
    const form=$('#artwork-form');if(form&&!form.dataset.bound){form.dataset.bound='1';form.addEventListener('submit',async e=>{
      e.preventDefault();const f=new FormData(form),msg=$('#art-msg'),btn=$('button[type=submit]',form);btn.disabled=true;msg.textContent='Uploading artwork securely…';
      try{
        const {data:{user},error:authErr}=await supabase.auth.getUser();if(authErr||!user)throw new Error('Please sign in before submitting artwork.');
        const files=Array.from(f.getAll('images')).filter(x=>x instanceof File&&x.size>0);if(!files.length||files.length>5)throw new Error('Choose between 1 and 5 images.');
        for(const file of files){if(!fileExt(file))throw new Error('Only JPG, PNG and WebP images are accepted.');if(file.size>8*1024*1024)throw new Error('Each image must be 8 MB or smaller.');}
        const artistName=String(f.get('artist_name')||'').trim();
        const category=String(f.get('category')||'').trim();
        const title=String(f.get('title')||'').trim();
        const description=String(f.get('description')||'').trim();
        const rawYear=String(f.get('year_created')||'').trim();
        const rawPrice=String(f.get('price_kes')||'').trim();
        const year=rawYear?Number(rawYear):null;
        const price=rawPrice?Number(rawPrice):null;
        if(artistName.length<2||title.length<2||description.length<20)throw new Error('Please provide a valid artist name, artwork title and description (at least 20 characters).');
        if(rawYear&&(!Number.isInteger(year)||year<1000||year>new Date().getFullYear()))throw new Error('Enter a valid year of creation.');
        if(rawPrice&&(!Number.isSafeInteger(price)||price<0))throw new Error('Enter a valid whole-number price in KES.');
        // Select-then-insert/update avoids PostgREST UPSERT requiring INSERT and UPDATE
        // privileges together on a returning artist profile.
        const {data:existingArtist,error:artistReadErr}=await supabase.from('artist_profiles').select('user_id').eq('user_id',user.id).maybeSingle();
        if(artistReadErr)throw artistReadErr;
        const artistPayload={artist_name:artistName,biography:String(f.get('biography')||'').trim(),disciplines:[category]};
        const artistWrite=existingArtist
          ? await supabase.from('artist_profiles').update(artistPayload).eq('user_id',user.id)
          : await supabase.from('artist_profiles').insert({user_id:user.id,...artistPayload});
        if(artistWrite.error)throw artistWrite.error;
        const paths=[];
        try {
          for(const file of files){
            const path=user.id+'/'+crypto.randomUUID()+'.'+fileExt(file);
            const {error}=await supabase.storage.from('artworks').upload(path,file,{cacheControl:'3600',upsert:false,contentType:file.type});
            if(error)throw error;
            paths.push(path);
          }
          const {data:art,error:artErr}=await supabase.from('artworks').insert({artist_user_id:user.id,title,description,category,medium:String(f.get('medium')||'').trim(),dimensions:String(f.get('dimensions')||'').trim(),year_created:year,price_kes:price,image_paths:paths,ownership_declaration:true,status:'DRAFT'}).select('id').single();
          if(artErr)throw artErr;
          const {data:submitted,error:submitErr}=await supabase.from('artworks').update({status:'SUBMITTED'}).eq('id',art.id).eq('artist_user_id',user.id).select('id').maybeSingle();
          if(submitErr)throw submitErr;
          if(!submitted)throw new Error('The database did not confirm the submission status. Your draft may be available in your dashboard.');
        } catch(uploadOrInsertError) {
          if(paths.length) await supabase.storage.from('artworks').remove(paths);
          throw uploadOrInsertError;
        }
        msg.textContent='Your artwork and images are securely stored. Submission received and awaiting ARTS KE review.';
        form.reset();
      }catch(err){msg.textContent=err?.message||'Something went wrong. Please try again.';}finally{btn.disabled=false;}
    });}
  }
  supabase.auth.onAuthStateChange(()=>{ if(location.hash==='#dashboard')window.render(); });
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bind);else bind();
  window.artsKeSupabase=supabase;
})();