"use server";

import { compare } from "bcryptjs";
import { z } from "zod";
import { cookies,headers } from "next/headers";
import { redirect } from "next/navigation";
import { DateTime } from "luxon";
import { begin,digest,rate,requireUser } from "../lib/auth";
import { db } from "../lib/db";
import { settingsSchema,UserError } from "../lib/domain";
import { activeLink,changeIssue,createIssue,readFile } from "../lib/issues";

function fail(path:string,error:unknown):never {
 const msg=error instanceof z.ZodError?"Controlla i campi obbligatori e il formato dei dati.":error instanceof UserError?error.message:"Operazione non riuscita.";
 redirect(path+(path.includes("?")?"&":"?")+"errore="+encodeURIComponent(msg.slice(0,200)));
}
const get=(form:FormData,key:string)=>String(form.get(key)??"").trim();
export async function login(form:FormData) {
 const email=get(form,"email").toLowerCase();
 const password=get(form,"password");
 const ip=(await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim()||"local";
 if(!await rate("login-ip:"+digest(ip),40,900)||!await rate("login-user:"+digest(email),8,900)) redirect("/?errore=Troppi+tentativi.+Riprova+più+tardi.");
 const user=email.length<=254&&password.length<=128?await db.user.findUnique({where:{email}}):null;
 if(!user||!await compare(password,user.password)) redirect("/?errore=Credenziali+non+valide.");
 await begin(user.id);
 redirect("/");
}
export async function logout() { (await cookies()).delete("presidio"); redirect("/"); }
export async function openIssue(form:FormData) {
 const user=await requireUser();
 let id:string;
 try {
  if(!await rate("open:"+user.id,30,3600)) throw new UserError("Limite di segnalazioni raggiunto.");
  const issue=await createIssue(user,Object.fromEntries(form),await readFile(form.get("photo"),true));
  id=issue.id;
 } catch(error) {fail("/?view=nuova",error);}
 redirect("/?id="+id);
}
export async function updateIssue(form:FormData) {
 const user=await requireUser();
 const id=z.string().regex(/^[a-z0-9-]+$/).parse(get(form,"id"));
 const path="/?id="+id;
 let token:string|undefined;
 try {
  token=await changeIssue(user,id,{op:get(form,"op"),note:get(form,"note").slice(0,2000),value:get(form,"value").slice(0,200),file:await readFile(form.get("file"))});
 } catch(error) {fail(path,error);}
 if(token) (await cookies()).set("presidio-link",id+":"+token,{httpOnly:true,sameSite:"strict",secure:process.env.DEMO_MODE!=="true"||process.env.HOSTED_DEMO==="true",path:"/",maxAge:120});
 redirect(path+"&ok=1"+(token?"&link=1":""));
}
export async function technician(token:string, form:FormData) {
 const path="/tecnico/"+token;
 try {
  if(!await rate("tech-write:"+digest(token),50,3600)) throw new UserError("Limite aggiornamenti raggiunto.");
  const link=await activeLink(token);
  if(!link) throw new UserError("Accesso non disponibile.");
  await changeIssue({token},link.issueId,{op:get(form,"op"),note:get(form,"note").slice(0,2000),value:get(form,"value").slice(0,200),file:await readFile(form.get("file"))});
 } catch(error) {fail(path,error);}
 redirect(path+"?ok=1");
}
export async function configureSite(form:FormData) {
 const user=await requireUser();
 const id=get(form,"id");
 const path="/?view=config"+(id?"&sede="+encodeURIComponent(id):"");
 if(user.role!=="MANAGER") redirect("/");
 try {
  const name=z.string().min(1).max(120).parse(get(form,"name"));
  const address=z.string().max(250).parse(get(form,"address"));
  const zone=get(form,"zone");
  if(!DateTime.now().setZone(zone).isValid) throw new UserError("Usa un fuso IANA, per esempio Europe/Rome.");
  const parsed=settingsSchema.parse(JSON.parse(get(form,"settings")));
  const recipients=[parsed.primary,parsed.backup,...parsed.recipients];
  const users=await db.user.findMany({where:{orgId:user.orgId,email:{in:recipients}},select:{email:true}});
  if(recipients.some(email=>!users.some(u=>u.email===email))) throw new UserError("Referenti e destinatari devono essere utenti dell’organizzazione.");
  await db.$transaction(async tx=>{
   let target=id;
   if(id) {
    const changed=await tx.site.updateMany({where:{id,orgId:user.orgId},data:{name,address,zone,settings:parsed}});
    if(!changed.count) throw new UserError("Sede non disponibile.");
   } else target=(await tx.site.create({data:{orgId:user.orgId,name,address,zone,settings:parsed}})).id;
   await tx.adminAudit.create({data:{orgId:user.orgId,actorId:user.id,kind:id?"SITE_CHANGED":"SITE_CREATED",target}});
  });
 } catch(error) {fail(path,error);}
 redirect(path+"&ok=1");
}
export async function organization(form:FormData) {
 const user=await requireUser();
 if(user.role!=="MANAGER") redirect("/");
 try {
  const name=z.string().min(1).max(120).parse(get(form,"name"));
  await db.$transaction([
   db.org.update({where:{id:user.orgId},data:{name}}),
   db.adminAudit.create({data:{orgId:user.orgId,actorId:user.id,kind:"ORG_CHANGED",target:user.orgId}})
  ]);
 } catch(error) {fail("/?view=org",error);}
 redirect("/?view=org&ok=1");
}
export async function member(form:FormData) {
 const user=await requireUser();
 if(user.role!=="MANAGER") redirect("/");
 try {
  const id=get(form,"id");
  const role=z.enum(["MANAGER","STAFF"]).parse(get(form,"role"));
  if(id===user.id) throw new UserError("Non puoi modificare il tuo ruolo.");
  const newUser=id?null:{
   orgId:user.orgId,name:z.string().min(1).max(120).parse(get(form,"name")),
   email:z.email().parse(get(form,"email").toLowerCase()),
   password:await (await import("bcryptjs")).hash(z.string().min(12).max(72).parse(get(form,"password")),12),role
  };
  await db.$transaction(async tx=>{
   let target=id;
   if(newUser) target=(await tx.user.create({data:newUser})).id;
   else if(!(await tx.user.updateMany({where:{id,orgId:user.orgId},data:{role}})).count) throw new UserError("Utente non disponibile.");
   await tx.adminAudit.create({data:{orgId:user.orgId,actorId:user.id,kind:id?"ROLE_CHANGED":"USER_CREATED",target}});
  });
 } catch(error) {fail("/?view=org",error);}
 redirect("/?view=org&ok=1");
}
