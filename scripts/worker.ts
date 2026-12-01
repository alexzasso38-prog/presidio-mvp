import { DateTime } from "luxon";
import nodemailer from "nodemailer";
import { db } from "../lib/db";
import { addMinutes,classify,settingsSchema,terminal,nextAction } from "../lib/domain";
import { notify } from "../lib/issues";
import { makeReport,period,reportNames } from "../lib/reports";

const smtp = nodemailer.createTransport({host:process.env.DEMO_SMTP_HOST||"localhost",port:Number(process.env.DEMO_SMTP_PORT||1125),secure:false,connectionTimeout:5000,socketTimeout:8000});
export async function tick(now=new Date()) {
 const issues=await db.issue.findMany({where:{status:{notIn:terminal},deadline:{lte:now}},include:{site:true}});
 for(const item of issues) {
  await db.$transaction(async tx=>{
   await tx.$queryRaw`SELECT id FROM "Issue" WHERE id = ${item.id} FOR UPDATE`;
   const issue=await tx.issue.findUniqueOrThrow({where:{id:item.id}});
   if(terminal.includes(issue.status)||issue.deadline>now)return;
   const rules=settingsSchema.parse(item.site.settings);
   const escalated=+now>=+addMinutes(issue.deadline,rules.escalation);
   const key=`due:${issue.id}:${+issue.deadline}${escalated?":escalation":""}`;
   if(await tx.notice.findUnique({where:{key}})) return;
   const overdue=classify({...issue,alternative:issue.alternative?"yes":"no"} as Parameters<typeof classify>[0],rules,item.site.zone,now,true);
   const rank=["LOW","MEDIUM","HIGH"];
   const raise=rank.indexOf(overdue.priority)>rank.indexOf(issue.priority);
   await notify(tx,key,issue.orgId,escalated?rules.backup:rules.primary,`${issue.acceptedAt?"Aggiornamento atteso":"Presa in carico attesa"} · ${issue.title}${escalated?" · Escalation":""}`);
   if(raise && overdue.priority==="HIGH") await notify(tx,`raised:${key}`,issue.orgId,rules.primary,`Priorità alta · ${issue.title}. ${overdue.rationale}`);
   const alternate=rules.contacts.find(c=>c.category===issue.category&&c.alternate&&c.name!==issue.assigned);
   const reassign=escalated&&rules.autoAlternate&&issue.status==="ASSIGNED"&&alternate;
   if(reassign) await tx.link.updateMany({where:{issueId:issue.id},data:{revoked:true}});
   await tx.issue.update({where:{id:issue.id},data:{updatedAt:issue.updatedAt,...(raise?overdue:{}),...(reassign?{assigned:alternate.name,owner:alternate.name,action:"Generare l’accesso per il referente alternativo",deadline:addMinutes(now,rules.acceptance)}:{}),events:{create:{actor:"Presidio",kind:escalated?"escalation":"overdue",detail:reassign?`Assegnata a ${alternate.name} secondo le regole della sede.`:escalated?"Escalation al sostituto.":nextAction[issue.status]+" · Scadenza superata."}}}});
  });
 }
 for(const site of await db.site.findMany()) {
  const rules=settingsSchema.parse(site.settings);
  const local=DateTime.fromJSDate(now,{zone:site.zone});
  for(const kind of rules.reportKinds) {
   if(local.hour<rules.reportHour || (kind==="weekly" && local.weekday!==1) || (kind==="monthly" && local.day!==1)) continue;
   const previous=local.startOf(kind==="monthly"?"month":kind==="weekly"?"week":"day").minus({milliseconds:1}).toJSDate();
   const end=kind==="daily"?now:previous;
   const key=`report:${site.id}:${kind}:${period(kind,site.zone,end).label}`;
   if(await db.report.findUnique({where:{key}})) continue;
   const data=await makeReport(site.orgId,site.id,kind,site.zone,end);
   await db.$transaction(async tx=>{
    await tx.report.upsert({where:{key},update:{},create:{key,orgId:site.orgId,siteId:site.id,kind,data}});
    for(const email of new Set(rules.recipients)) await notify(tx,`${key}:${email}`,site.orgId,email,`Report ${reportNames[kind].toLowerCase()} · ${site.name}. Aperte: ${data.opened}, chiuse: ${data.closed}, da verificare: ${data.attention.length}.`);
   });
  }
 }
 if(process.env.DEMO_MODE==="true" && process.env.HOSTED_DEMO!=="true") {
  const jobs=await db.job.findMany({where:{kind:"MAIL",done:false,attempts:{lt:4},due:{lte:now}},take:25,orderBy:{due:"asc"}});
  for(const job of jobs) await db.$transaction(async tx=>{
   const live=await tx.job.findFirst({where:{key:job.key,done:false,attempts:job.attempts}});
   if(!live) return;
   const claim=await tx.job.updateMany({where:{key:job.key,done:false,attempts:job.attempts},data:{attempts:{increment:1}}});
   if(!claim.count)return;
   const notice=await tx.notice.findUniqueOrThrow({where:{key:job.target}});
   try {
    await smtp.sendMail({from:"Presidio Demo <presidio@example.test>",to:"demo@example.test",messageId:`<${Buffer.from(job.key).toString("base64url")}@example.test>`,subject:"[DEMO] Presidio",text:notice.body});
    await tx.job.update({where:{key:job.key},data:{done:true}});
   } catch {
    await tx.job.update({where:{key:job.key},data:{due:addMinutes(now,2**job.attempts)}});
   }
  },{timeout:15000});
 }
 await db.rate.deleteMany({where:{expires:{lt:now}}});
}
if(process.argv[1]?.endsWith("worker.ts")) {
 let stopping=false;
 process.once("SIGTERM",()=>{stopping=true;});
 process.once("SIGINT",()=>{stopping=true;});
 while(!stopping) {
  try { await tick(); } catch { console.error("Ciclo worker non riuscito; nuovo tentativo tra 5 secondi."); }
  if(!stopping) await new Promise(resolve=>setTimeout(resolve,5000));
 }
 await db.$disconnect();
}
