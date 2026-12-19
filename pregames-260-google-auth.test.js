"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("node:crypto");

function setup() {
  process.env.PREGAMES_260_GOOGLE_CLIENT_ID="client-id";
  process.env.PREGAMES_260_GOOGLE_CLIENT_SECRET="client-secret";
  process.env.PREGAMES_260_GOOGLE_REDIRECT_URI="https://example.test/api/pregames-260/auth/google/callback";
  process.env.PREGAMES_260_ALLOWED_EMAIL="owner@example.com";
  process.env.PREGAMES_260_SESSION_SECRET="s".repeat(48);
}
function signedSession(email="owner@example.com", exp=Math.floor(Date.now()/1000)+3600) {
  const payload=Buffer.from(JSON.stringify({email,exp})).toString("base64url");
  const sig=crypto.createHmac("sha256",process.env.PREGAMES_260_SESSION_SECRET).update(payload).digest("base64url");
  return payload+"."+sig;
}
test("Google auth requires complete configuration and a strong session secret",()=>{
  setup();
  const auth=require("./pregames-260-google-auth");
  assert.equal(auth.configured(),true);
  process.env.PREGAMES_260_SESSION_SECRET="short";
  assert.equal(auth.configured(),false);
});
test("session accepts only signed, unexpired, allowlisted owner cookie",()=>{
  setup();
  const auth=require("./pregames-260-google-auth");
  assert.equal(auth.readSession({headers:{cookie:"pregames260_session="+signedSession()}}).email,"owner@example.com");
  assert.equal(auth.readSession({headers:{cookie:"pregames260_session="+signedSession("intruder@example.com")}}),null);
  assert.equal(auth.readSession({headers:{cookie:"pregames260_session="+signedSession("owner@example.com",1)}}),null);
  assert.equal(auth.readSession({headers:{cookie:"pregames260_session=forged.payload"}}),null);
});
test("Google sign-in start sets secure HttpOnly state cookie and redirects to Google",async()=>{
  setup();
  const auth=require("./pregames-260-google-auth");
  let headers;
  const res={writeHead:(status,value)=>{headers={status,...value};},end:()=>{}};
  const handled=await auth.handle({method:"GET",headers:{}},res,new URL("https://example.test/api/pregames-260/auth/google"),()=>{});
  assert.equal(handled,true);
  assert.equal(headers.status,302);
  assert.match(headers.Location,/accounts\.google\.com/);
  assert.match(headers["Set-Cookie"],/HttpOnly; Secure; SameSite=Lax/);
});
