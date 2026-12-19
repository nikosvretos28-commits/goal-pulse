"use strict";
(() => {
 const button=document.getElementById("pregames260Toggle");
 const panel=document.getElementById("pregames260Panel");
 const status=document.getElementById("pregames260Status");
 const list=document.getElementById("pregames260Ledger");
 if(!button||!panel||!status||!list)return;
 const escapeHtml=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 let fixtures=[];
 function renderFixtures(){
  if(!fixtures.length){list.innerHTML='<div class="gp-trend-empty">Δεν βρέθηκαν επερχόμενοι αγώνες με διαθέσιμες αποδόσεις από OddsPapi. Δεν δημιουργούνται picks.</div>';return;}
  list.innerHTML=fixtures.map(f=>'<article class="gp-trend-empty" style="margin:8px 0"><strong>'+escapeHtml((f.home||"Άγνωστη ομάδα")+" – "+(f.away||"Άγνωστη ομάδα"))+'</strong><div>'+escapeHtml(f.league||"Άγνωστη διοργάνωση")+' · '+escapeHtml(f.country||"")+'</div><small>'+escapeHtml(f.startTime||"")+'</small><div><button type="button" data-pregames-fixture="'+escapeHtml(f.fixtureId)+'">ΠΡΟΒΟΛΗ ΠΡΑΓΜΑΤΙΚΩΝ ΑΠΟΔΟΣΕΩΝ</button></div><div data-pregames-odds="'+escapeHtml(f.fixtureId)+'"></div></article>').join("");
 }
 async function refresh(){
  status.textContent="Έλεγχος απομονωμένου Shadow Mode…";
  try{
   const healthResponse=await fetch("/api/pregames-260/health",{cache:"no-store"});
   const health=await healthResponse.json();
   if(!healthResponse.ok)throw new Error(health.error||"Health endpoint unavailable");
   status.textContent="PRE-GAMES 2.60+ · "+health.version+" · "+health.mode+" · Δημόσια alerts: ΑΝΕΝΕΡΓΑ · OddsPapi: "+(health.providerConfigured?"ρυθμισμένο":"έλεγχος κατά τη σύνδεση");
   const authResponse=await fetch("/api/pregames-260/auth/status",{cache:"no-store"});
   const auth=await authResponse.json().catch(()=>({}));
   if(!authResponse.ok || !auth.authenticated){
    list.innerHTML='<div class="gp-trend-empty">Ιδιωτική πρόσβαση PRE-GAMES. Συνδέσου με τον εγκεκριμένο λογαριασμό Google για να δεις αγώνες και πραγματικές αποδόσεις.</div><button type="button" id="pregames260GoogleLogin">ΣΥΝΔΕΣΗ ΜΕ GOOGLE</button>';
    document.getElementById("pregames260GoogleLogin")?.addEventListener("click",()=>{window.location.href="/api/pregames-260/auth/google";});
    return;
   }
   list.innerHTML='<div class="gp-trend-empty">Συνδεδεμένος: '+escapeHtml(auth.email)+' · ιδιωτική πρόσβαση</div><button type="button" id="pregames260LoadFixtures">ΦΟΡΤΩΣΗ ΕΠΕΡΧΟΜΕΝΩΝ ΑΓΩΝΩΝ</button> <button type="button" id="pregames260Logout">ΑΠΟΣΥΝΔΕΣΗ</button>';
   document.getElementById("pregames260LoadFixtures")?.addEventListener("click",loadFixtures);
   document.getElementById("pregames260Logout")?.addEventListener("click",async()=>{await fetch("/api/pregames-260/auth/logout",{method:"POST"});void refresh();});
  }catch(error){
   status.textContent="Η απομονωμένη υπηρεσία δεν είναι διαθέσιμη: "+String(error.message||error);
   list.innerHTML='<div class="gp-trend-empty">Δεν έγινε fallback σε παλαιά Pregame δεδομένα. Η ενότητα παραμένει απομονωμένη.</div>';
  }
 }
 async function authorizedFetch(path){
  const response=await fetch(path,{credentials:"same-origin",cache:"no-store"});
  const payload=await response.json().catch(()=>({}));
  if(response.status===401){await refresh();throw new Error("Χρειάζεται σύνδεση Google.");}
  if(!response.ok)throw new Error(payload.error||("HTTP "+response.status));
  return payload;
 }
 async function loadFixtures(){
  status.textContent="Φόρτωση επερχόμενων ποδοσφαιρικών αγώνων και πραγματικών αποδόσεων…";
  try{
   const payload=await authorizedFetch("/api/pregames-260/provider/fixtures");
   if(!payload)return;
   fixtures=Array.isArray(payload.fixtures)?payload.fixtures:[];
   status.textContent="OddsPapi · "+fixtures.length+" αγώνες · read-only · καμία πρόταση/ειδοποίηση δεν δημιουργήθηκε.";
   renderFixtures();
  }catch(error){status.textContent="Δεν φορτώθηκαν οι αποδόσεις: "+String(error.message||error);}
 }
 list.addEventListener("click",async event=>{
  const target=event.target.closest("[data-pregames-fixture]");
  if(!target)return;
  const fixtureId=target.getAttribute("data-pregames-fixture"),slot=list.querySelector('[data-pregames-odds="'+CSS.escape(fixtureId)+'"]');
  target.disabled=true;
  if(slot)slot.textContent="Φόρτωση αποδόσεων…";
  try{
   const payload=await authorizedFetch("/api/pregames-260/provider/fixtures/"+encodeURIComponent(fixtureId)+"/odds");
   if(!payload)return;
   if(slot){
    const quotes=Array.isArray(payload.quotes)?payload.quotes:[];
    slot.innerHTML=quotes.length?'<div>'+quotes.map(q=>'<p>'+escapeHtml(q.bookmaker)+' · '+escapeHtml(q.marketName||("Market "+q.marketId))+' · '+escapeHtml(q.outcomeName||("Outcome "+q.outcomeId))+' · <strong>'+escapeHtml(q.price)+'</strong></p>').join("")+'</div>':'<p>Δεν υπάρχουν ενεργές αποδόσεις για αυτόν τον αγώνα.</p>';
   }
  }catch(error){if(slot)slot.textContent="Σφάλμα αποδόσεων: "+String(error.message||error);}
  finally{target.disabled=false;}
 });
 button.addEventListener("click",()=>{
  panel.hidden=!panel.hidden;
  button.setAttribute("aria-expanded",String(!panel.hidden));
  if(!panel.hidden){panel.scrollIntoView({behavior:"smooth",block:"start"});void refresh();}
 });
 document.getElementById("pregames260Refresh")?.addEventListener("click",()=>void refresh());
 document.getElementById("pregames260Close")?.addEventListener("click",()=>{panel.hidden=true;button.setAttribute("aria-expanded","false");});
})();
