// Supabase gateway verifies a project JWT. EquipHub separately verifies
// persistent application sessions and role checks on protected routes.
import express from "express";
import app from "./server.mjs";

const gateway=express();
gateway.disable("x-powered-by");
gateway.use((req,res,next)=>{
  req.url=req.url.replace(/^\/(?:functions\/v1\/)?equiphub-api(?=\/|$)/,"");
  if(!req.url.startsWith("/api/")) {res.status(404).json({error:"Not found"});return;}
  if(req.url.startsWith('/api/auth/desktop/') || req.url.split('?')[0]==='/api/auth/remember') {res.status(404).json({error:'Use email and password to sign in.'});return;}
  if(req.headers.origin){
    try {
      if(new URL(req.headers.origin).host!==req.headers.host){res.status(403).json({error:"Cross-origin request denied"});return;}
    } catch {res.status(403).json({error:"Invalid origin"});return;}
  }
  // The gateway JWT is not an EquipHub account credential. Application
  // authorization is exclusively the HttpOnly, revocable database session.
  delete req.headers.authorization;
  delete req.headers.apikey;
  res.set("Cache-Control","no-store");
  res.set("X-Content-Type-Options","nosniff");
  next();
});
gateway.use(app);
gateway.listen(3000,()=>console.log("EquipHub Supabase API ready"));
