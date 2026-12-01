import { Prisma } from "@prisma/client";
import { randomBytes, createHash } from "node:crypto";
import { db } from "./db";
import { addMinutes, classify, inputSchema, nextAction, settingsSchema, states, terminal, transitions, UserError } from "./domain";

export const hashLink = (token:string) => createHash("sha256").update(token).digest("hex");
export const issueScope = (user:{orgId:string;id:string;role:string}) => ({orgId:user.orgId,...(user.role==="MANAGER"?{}:{reporterId:user.id})});
export type User = {orgId:string;id:string;role:string;name:string};
export type Actor = User | {token:string};
export async function activeLink(token:string, client:Prisma.TransactionClient=db) {
 if (!/^[\da-f]{64}$/.test(token)) return null;
 const link = await client.link.findFirst({where:{hash:hashLink(token),revoked:false,expires:{gt:new Date()}},include:{issue:{include:{site:true}}}});
 return link && link.issue.assigned===link.contact ? link : null;
}
export async function notify(tx:Prisma.TransactionClient, key:string, orgId:string, recipient:string, body:string) {
 await tx.notice.upsert({where:{key},update:{},create:{key,orgId,recipient,body}});
 if (process.env.DEMO_MODE==="true" && process.env.HOSTED_DEMO!=="true") await tx.job.upsert({where:{key:`mail:${key}`},update:{},create:{key:`mail:${key}`,orgId,target:key,kind:"MAIL"}});
}
export async function readFile(file:FormDataEntryValue|null, photo=false) {
 if (!file || typeof file==="string" || !file.size) return undefined;
 if (file.size>2_000_000) throw new UserError("Allegato oltre 2 MB.");
 const data = new Uint8Array(await file.arrayBuffer());
 const magic = Buffer.from(data.subarray(0,12));
 const mime = magic.subarray(0,3).toString("hex")==="ffd8ff" ? "image/jpeg" : magic.subarray(0,8).toString("hex")==="89504e470d0a1a0a" ? "image/png" : magic.subarray(0,5).toString()==="%PDF-" && !photo ? "application/pdf" : "";
 if (!mime || mime!==file.type) throw new UserError(photo?"Carica una foto JPEG o PNG.":"Carica un PDF, JPEG o PNG.");
 return {name:file.name.slice(0,160),mime,data};
}

export async function createIssue(user:User, values:unknown, file?:Awaited<ReturnType<typeof readFile>>) {
 const input = inputSchema.parse(values);
 const site = await db.site.findFirstOrThrow({where:{id:input.siteId,orgId:user.orgId}});
 const rules = settingsSchema.parse(site.settings);
 const priority = classify(input,rules,site.zone);
 return db.$transaction(async tx=>{
  const issue = await tx.issue.create({data:{...input,...priority,alternative:input.alternative==="yes",orgId:user.orgId,reporterId:user.id,owner:rules.primary,action:nextAction.NEW,deadline:addMinutes(new Date(),rules.acceptance),events:{create:{actor:user.name,kind:"NEW",detail:"Segnalazione aperta."}},...(file?{files:{create:file}}:{})}});
  if (issue.priority==="HIGH") for (const recipient of new Set([rules.primary,rules.backup])) await notify(tx,`high:${issue.id}:${recipient}`,user.orgId,recipient,`Priorità alta · ${issue.title}. ${issue.rationale}`);
  return issue;
 });
}

type Change = {op:string; note:string; value:string; file?:Awaited<ReturnType<typeof readFile>>};
export async function changeIssue(actor:Actor,id:string,change:Change) {
 return db.$transaction(async tx=>{
  await tx.$queryRaw`SELECT id FROM "Issue" WHERE id = ${id} FOR UPDATE`;
  const link = "token" in actor ? await activeLink(actor.token,tx) : null;
  const issue = "token" in actor ? (link?.issue.id===id?link.issue:null) : await tx.issue.findFirst({where:{id,...issueScope(actor)},include:{site:true}});
  if (!issue) throw new UserError("Pratica non disponibile.");
  const manager = "role" in actor && actor.role==="MANAGER";
  const name = "name" in actor ? actor.name : link!.contact;
  const rules = settingsSchema.parse(issue.site.settings);
  const {op,note,value,file} = change;
  const data:Prisma.IssueUpdateInput = {};
  let detail = note;
  let token: string|undefined;
  let notice: string|undefined;
  const now = new Date();
  const status = (to:string) => {
   if (!transitions[issue.status]?.includes(to)) throw new UserError("Transizione non consentita.");
   data.status=to;
   data.action=nextAction[to];
   data.deadline=addMinutes(now,to==="ASSIGNED"?rules.acceptance:rules.update);
  };
  if (op==="assign" && manager) {
   if (!rules.contacts.some(c=>c.name===value && c.category===issue.category)) throw new UserError("Contatto non autorizzato per questa categoria.");
   status("ASSIGNED");
   data.assigned=value;
   data.owner=value;
   detail=`Incarico proposto a ${value}.`;
   await tx.link.updateMany({where:{issueId:id},data:{revoked:true}});
   token=randomBytes(32).toString("hex");
   await tx.link.create({data:{issueId:id,contact:value,hash:hashLink(token),expires:addMinutes(now,1440)}});
  } else if (op==="link" && manager && issue.assigned && !terminal.includes(issue.status)) {
   token=randomBytes(32).toString("hex");
   await tx.link.updateMany({where:{issueId:id},data:{revoked:true}});
   await tx.link.create({data:{issueId:id,contact:issue.assigned,hash:hashLink(token),expires:addMinutes(now,1440)}});
   detail="Accesso tecnico rinnovato per 24 ore.";
  } else if (op==="revoke" && manager) {
   await tx.link.updateMany({where:{issueId:id},data:{revoked:true}});
   detail="Accessi tecnici revocati.";
  } else if (op==="priority" && manager && ["HIGH","MEDIUM","LOW"].includes(value) && note) {
   data.priority=value;
   data.rationale=note;
   if(value==="HIGH" && issue.priority!=="HIGH") await notify(tx,`manual-high:${id}:${+now}`,issue.orgId,rules.primary,`Priorità alta · ${issue.title}. ${note}`);
  } else if (op==="status") {
   if (link && !["ACCEPTED","NEW","WORKING","SUPPLIER","RESOLVED"].includes(value)) throw new UserError("Operazione riservata al responsabile.");
   if (!manager && !link) throw new UserError("Operazione riservata al responsabile o al tecnico incaricato.");
   if (value==="ASSIGNED") throw new UserError("Usa l’assegnazione a un contatto.");
   if (["CANCELLED","NEW","RESOLVED"].includes(value) && !note) throw new UserError("Inserisci una motivazione o un esito.");
   if (link && value==="NEW" && issue.status!=="ASSIGNED") throw new UserError("Rifiuto non disponibile.");
   if (value==="WORKING" && issue.status==="APPROVAL" && !issue.approved) throw new UserError("Serve approvazione esplicita.");
   if (value==="RESOLVED" && rules.approval && issue.quoteCents!==null && !issue.approved) throw new UserError("Serve approvazione esplicita.");
   status(value);
   detail=`${states[issue.status]} → ${states[value]}${note ? ` · ${note}` : ""}`;
   if (value==="ACCEPTED") {
    data.acceptedAt=now;
    await tx.event.create({data:{issueId:id,actor:name,kind:"acceptance-sla",detail:now<=issue.deadline?"ON_TIME":"LATE",at:now}});
   }
   if (value==="RESOLVED") { data.resolvedAt=now; notice="Verifica l’esito dichiarato"; }
   if (value==="CLOSED") data.closedAt=now;
   if (value==="NEW" && link) notice="Il tecnico ha rifiutato l’incarico";
   if (value==="NEW") Object.assign(data,{acceptedAt:null,resolvedAt:null,closedAt:null,assigned:null,owner:rules.primary,availability:null,quoteCents:null,approved:false});
   if (terminal.includes(value) || value==="NEW") await tx.link.updateMany({where:{issueId:id},data:{revoked:true}});
  } else if (op==="quote" && (manager||link) && /^\d{1,7}([.,]\d{1,2})?$/.test(value)) {
   if (!["ACCEPTED","WORKING","SUPPLIER","APPROVAL"].includes(issue.status)) throw new UserError("Preventivo non disponibile in questo stato.");
   if (rules.approval && issue.status!=="APPROVAL") status("APPROVAL");
   data.quoteCents=Math.round(Number(value.replace(",","."))*100);
   data.approved=false;
   detail=`Preventivo di € ${value} da approvare.`;
   notice="Preventivo da approvare";
  } else if (op==="approve" && manager && !terminal.includes(issue.status) && issue.quoteCents!==null && !issue.approved) {
   data.approved=true;
   if(issue.status==="APPROVAL") status("WORKING");
   detail=`Approvato preventivo di € ${(issue.quoteCents/100).toFixed(2)}.`;
  } else if (op==="availability" && link && !terminal.includes(issue.status) && note) {
   data.availability=note;
   detail=`Disponibilità proposta · ${note}`;
  } else if (op==="downtime" && manager && /^\d{1,6}$/.test(value)) {
   data.downtime=Number(value);
   detail=`Fermo registrato · ${value} minuti.`;
  } else if (op==="update" && !terminal.includes(issue.status) && (note || file)) {
   if (manager && value) data.action=value;
   if (!["NEW","ASSIGNED","APPROVAL","RESOLVED"].includes(issue.status)) data.deadline=addMinutes(now,rules.update);
   detail=note||"Allegato aggiunto.";
  } else throw new UserError("Operazione non consentita o dati incompleti.");
  if(file) data.files={create:file};
  await tx.issue.update({where:{id},data:{...data,events:{create:{actor:name,kind:op==="approve"?"approve":data.status==="NEW"&&terminal.includes(issue.status)?"reopened":typeof data.status==="string"?data.status:op,detail}}}});
  if(notice) await notify(tx,`event:${id}:${randomBytes(8).toString("hex")}`,issue.orgId,rules.primary,`${notice} · ${issue.title}`);
  return token;
 });
}
