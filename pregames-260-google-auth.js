"use strict";
const crypto = require("node:crypto");
const COOKIE = "pregames260_session";
const STATE_COOKIE = "pregames260_oauth_state";
const MAX_AGE = 8 * 60 * 60;
let googleKeys = null;
let googleKeysExpiresAt = 0;
function config() {
  return {
    clientId: String(process.env.PREGAMES_260_GOOGLE_CLIENT_ID || ""),
    clientSecret: String(process.env.PREGAMES_260_GOOGLE_CLIENT_SECRET || ""),
    redirectUri: String(process.env.PREGAMES_260_GOOGLE_REDIRECT_URI || ""),
    allowedEmail: String(process.env.PREGAMES_260_ALLOWED_EMAIL || "").trim().toLowerCase(),
    signingSecret: String(process.env.PREGAMES_260_SESSION_SECRET || "")
  };
}
function sign(value, secret) { return crypto.createHmac("sha256", secret).update(value).digest("base64url"); }
function safeEqual(a,b) { const x=Buffer.from(String(a)); const y=Buffer.from(String(b)); return x.length===y.length && crypto.timingSafeEqual(x,y); }
function cookies(req) {
  return Object.fromEntries(String(req.headers.cookie||"").split(";").map(v=>v.trim()).filter(Boolean).map(v=>{
    const i=v.indexOf("="); return i<0?[v,""]:[v.slice(0,i),decodeURIComponent(v.slice(i+1))];
  }));
}
function cookie(name,value,age) { return name+"="+encodeURIComponent(value)+"; Path=/; Max-Age="+age+"; HttpOnly; Secure; SameSite=Lax"; }
function clearCookie(name) { return name+"=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax"; }
function configured(c=config()) { return Boolean(c.clientId && c.clientSecret && c.redirectUri && c.allowedEmail && c.signingSecret.length>=32); }
function readSession(req) {
  const c=config(); if(!configured(c)) return null;
  const raw=cookies(req)[COOKIE]||""; const i=raw.lastIndexOf("."); if(i<1) return null;
  const payload=raw.slice(0,i);
  if(!safeEqual(raw.slice(i+1),sign(payload,c.signingSecret))) return null;
  try { const data=JSON.parse(Buffer.from(payload,"base64url").toString("utf8")); if(data.exp<Date.now()/1000 || data.email!==c.allowedEmail) return null; return {email:data.email,expiresAt:data.exp}; } catch { return null; }
}

async function verifyGoogleIdToken(token,clientId) {
  try {
    const parts=String(token||"").split(".");
    if(parts.length!==3) return null;
    const header=JSON.parse(Buffer.from(parts[0],"base64url").toString("utf8"));
    const claims=JSON.parse(Buffer.from(parts[1],"base64url").toString("utf8"));
    if(header.alg!=="RS256" || !header.kid || !["accounts.google.com","https://accounts.google.com"].includes(claims.iss) ||
      claims.aud!==clientId || !Number.isFinite(Number(claims.exp)) || Number(claims.exp)<=Date.now()/1000 ||
      !Number.isFinite(Number(claims.iat)) || Number(claims.iat)>Date.now()/1000+60) return null;
    if(!googleKeys || Date.now()>googleKeysExpiresAt) {
      const response=await fetch("https://www.googleapis.com/oauth2/v3/certs");
      if(!response.ok) return null;
      const body=await response.json();
      googleKeys=Array.isArray(body.keys)?body.keys:[];
      googleKeysExpiresAt=Date.now()+60*60*1000;
    }
    const jwk=googleKeys.find(key=>key.kid===header.kid && key.alg==="RS256" && key.use==="sig");
    if(!jwk) return null;
    const publicKey=crypto.createPublicKey({key:jwk,format:"jwk"});
    const valid=crypto.verify("RSA-SHA256",Buffer.from(parts[0]+"."+parts[1]),publicKey,Buffer.from(parts[2],"base64url"));
    return valid?claims:null;
  } catch { return null; }
}

async function handle(req,res,url,send) {
  if(!url.pathname.startsWith("/api/pregames-260/auth/")) return false;
  const c=config();
  if(!configured(c)) { send(res,503,{error:"Google sign-in is not configured"}); return true; }
  if(url.pathname==="/api/pregames-260/auth/status" && req.method==="GET") { const session=readSession(req); send(res,200,{authenticated:Boolean(session),email:session?.email||null}); return true; }
  if(url.pathname==="/api/pregames-260/auth/logout" && req.method==="POST") { res.setHeader("Set-Cookie",clearCookie(COOKIE)); send(res,200,{ok:true}); return true; }
  if(url.pathname==="/api/pregames-260/auth/google" && req.method==="GET") {
    const state=crypto.randomBytes(32).toString("base64url"), nonce=crypto.randomBytes(32).toString("base64url");
    const payload=Buffer.from(JSON.stringify({state,nonce,exp:Math.floor(Date.now()/1000)+600})).toString("base64url");
    const target=new URL("https://accounts.google.com/o/oauth2/v2/auth");
    target.searchParams.set("client_id",c.clientId); target.searchParams.set("redirect_uri",c.redirectUri);
    target.searchParams.set("response_type","code"); target.searchParams.set("scope","openid email");
    target.searchParams.set("state",state); target.searchParams.set("nonce",nonce); target.searchParams.set("prompt","select_account");
    res.writeHead(302,{Location:target.toString(),"Set-Cookie":cookie(STATE_COOKIE,payload+"."+sign(payload,c.signingSecret),600),"Cache-Control":"no-store"}); res.end(); return true;
  }
  if(url.pathname==="/api/pregames-260/auth/google/callback" && req.method==="GET") {
    const q=url.searchParams, stateRaw=cookies(req)[STATE_COOKIE]||"", dot=stateRaw.lastIndexOf(".");
    res.setHeader("Set-Cookie",clearCookie(STATE_COOKIE));
    if(q.get("error") || !q.get("code") || dot<1) { res.writeHead(302,{Location:"/?pregamesLogin=failed","Cache-Control":"no-store"}); res.end(); return true; }
    const payload=stateRaw.slice(0,dot);
    if(!safeEqual(stateRaw.slice(dot+1),sign(payload,c.signingSecret))) { send(res,400,{error:"Invalid OAuth state signature"}); return true; }
    let saved; try { saved=JSON.parse(Buffer.from(payload,"base64url").toString("utf8")); } catch {}
    if(!saved || saved.exp<Date.now()/1000 || !safeEqual(saved.state,q.get("state")||"")) { send(res,400,{error:"OAuth state validation failed"}); return true; }
    const tokenResponse=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({code:q.get("code"),client_id:c.clientId,client_secret:c.clientSecret,redirect_uri:c.redirectUri,grant_type:"authorization_code"})});
    const tokenData=await tokenResponse.json().catch(()=>({}));
    if(!tokenResponse.ok || !tokenData.id_token) { send(res,502,{error:"Google token exchange failed"}); return true; }
    const identity=await verifyGoogleIdToken(tokenData.id_token,c.clientId);
    if(!identity || identity.email_verified!=="true" || String(identity.email||"").toLowerCase()!==c.allowedEmail || !safeEqual(identity.nonce||"",saved.nonce)) {
      res.writeHead(302,{Location:"/?pregamesLogin=denied","Cache-Control":"no-store"}); res.end(); return true;
    }
    const sessionPayload=Buffer.from(JSON.stringify({email:c.allowedEmail,exp:Math.floor(Date.now()/1000)+MAX_AGE})).toString("base64url");
    res.setHeader("Set-Cookie",[clearCookie(STATE_COOKIE),cookie(COOKIE,sessionPayload+"."+sign(sessionPayload,c.signingSecret),MAX_AGE)]);
    res.writeHead(302,{Location:"/?pregamesLogin=success","Cache-Control":"no-store"}); res.end(); return true;
  }
  send(res,404,{error:"Unknown PRE-GAMES auth route"}); return true;
}
module.exports={handle,readSession,configured};
