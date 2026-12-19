"use strict";
(() => {
 const button=document.getElementById("pregames260Toggle");
 const panel=document.getElementById("pregames260Panel");
 const status=document.getElementById("pregames260Status");
 const list=document.getElementById("pregames260Ledger");
 if(!button||!panel||!status||!list)return;
 const escapeHtml=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
 async function refresh(){
  status.textContent="Έλεγχος απομονωμένου Shadow Mode…";
  try{
   const healthResponse=await fetch("/api/pregames-260/health",{cache:"no-store"});
   const health=await healthResponse.json();
   if(!healthResponse.ok)throw new Error(health.error||"Health endpoint unavailable");
   status.textContent="PRE-GAMES 2.60+ · "+health.version+" · "+health.mode+" · Δημόσια alerts: ΑΝΕΝΕΡΓΑ · Storage: "+(health.storageConfigured?"token-protected":"not configured");
   if(!health.storageConfigured){
    list.innerHTML='<div class="gp-trend-empty">Το Shadow Mode είναι ενεργό, αλλά η πρόσβαση στο ledger παραμένει κλειστή μέχρι να ρυθμιστεί το PREGAMES_260_ADMIN_TOKEN. Δεν εμφανίζονται ούτε δημιουργούνται δημόσιες προτάσεις.</div>';
    return;
   }
   list.innerHTML='<div class="gp-trend-empty">Το ιδιωτικό ledger απαιτεί εξουσιοδοτημένη πρόσβαση. Δεν φορτώνονται δημόσια δεδομένα.</div>';
  }catch(error){
   status.textContent="Η απομονωμένη υπηρεσία δεν είναι διαθέσιμη: "+String(error.message||error);
   list.innerHTML='<div class="gp-trend-empty">Δεν έγινε fallback σε παλαιά Pregame δεδομένα. Η ενότητα παραμένει απομονωμένη.</div>';
  }
 }
 button.addEventListener("click",()=>{
  panel.hidden=!panel.hidden;
  button.setAttribute("aria-expanded",String(!panel.hidden));
  if(!panel.hidden){panel.scrollIntoView({behavior:"smooth",block:"start"});void refresh();}
 });
 document.getElementById("pregames260Refresh")?.addEventListener("click",()=>void refresh());
 document.getElementById("pregames260Close")?.addEventListener("click",()=>{panel.hidden=true;button.setAttribute("aria-expanded","false");});
})();
