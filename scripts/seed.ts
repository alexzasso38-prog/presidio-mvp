import {hash} from "bcryptjs";
import {db} from "../lib/db";
import {addMinutes,nextAction,settingsSchema,categories} from "../lib/domain";
import {createIssue} from "../lib/issues";

if(process.env.DEMO_MODE!=="true") throw Error("Seed disponibile solo con DEMO_MODE=true.");
const hosted=process.env.HOSTED_DEMO==="true";
const credentials={
 responsabile:process.env.DEMO_MANAGER_PASSWORD,
 turno:process.env.DEMO_STAFF_PASSWORD,
 locanda:process.env.DEMO_SECOND_ORG_PASSWORD
};
if(hosted && (Object.values(credentials).some(value=>!value || value.length<20 || value.length>72) ||
 new Set(Object.values(credentials)).size!==3)) throw Error("Configura tre password demo distinte da 20 a 72 caratteri.");
const localPassword=hosted?undefined:await hash("Presidio-demo-26!",12);
const now=new Date();
try {
 for(const [orgId,name,people,locations] of [
  ["quercia","Ristorante Quercia Demo",[["responsabile","Ada Demo","MANAGER"],["turno","Lino Demo","STAFF"]],[["centro","Quercia Centro"],["borgo","Quercia Borgo"]]],
  ["giglio","Locanda Giglio Demo",[["locanda","Iva Demo","MANAGER"]],[["locanda-sede","Giglio Foresteria"]]]
 ] as const) {
  await db.org.upsert({where:{id:orgId},update:{},create:{id:orgId,name}});
  for(const [id,userName,role] of people) {
   const email=id+"@example.test";
   const password=localPassword??await hash(credentials[id]!,12);
   await db.user.upsert({where:{email},update:hosted?{password}:{},create:{id,email,name:userName,role,password,orgId}});
  }
  for(const [id,siteName] of locations) {
   const email=people[0][0]+"@example.test";
   const settings=settingsSchema.parse({primary:email,backup:(people[1]?.[0]||people[0][0])+"@example.test",recipients:[email],reportHour:0,procedures:"Avvisa il referente di turno e annota nella pratica le osservazioni e l’impatto sul servizio.",
    equipment:[{name:"Cella fredda A",category:categories[0],essential:true,brand:"Marca Demo",model:"Serie A"},{name:"Lavastoviglie 1",category:categories[1],essential:true}],
    contacts:categories.flatMap((category,i)=>[{name:"Officina Demo "+(i+1),email:"tecnico@example.test",category,alternate:false},{name:"Servizi Demo "+(i+1),email:"alternativo@example.test",category,alternate:true}])});
   await db.site.upsert({where:{id},update:{},create:{id,orgId,name:siteName,address:"Via Fittizia 1 · Città Demo",settings}});
  }
 }
 const reporter=await db.user.findUniqueOrThrow({where:{id:"turno"}});
 if(!await db.issue.findFirst({where:{title:"Perdita vicino al quadro di servizio",orgId:"quercia"}})) {
  await createIssue(reporter,{siteId:"borgo",title:"Perdita vicino al quadro di servizio",description:"Umidità osservata durante il turno demo.",category:categories[2],area:"Locale tecnico",equipment:"",impact:"PARTIAL",alternative:"no",risk:"DECLARED"});
 }
 const examples=[
  ["Cella fredda non mantiene la temperatura","WORKING","HIGH",0],
  ["Lavastoviglie si ferma a metà ciclo","APPROVAL","HIGH",1],
  ["Fornitura bicchieri incompleta","ASSIGNED","MEDIUM",4],
  ["Pressione acqua bassa al lavello","SUPPLIER","MEDIUM",2],
  ["Ritiro materiali pulizia da verificare","NEW","LOW",3],
  ["Porta magazzino bloccata","RESOLVED","MEDIUM",2],
  ["Rumore anomalo dalla cella fredda","CLOSED","MEDIUM",0],
  ["Ciclo macchina lavaggio interrotto","ACCEPTED","MEDIUM",1],
  ["Consegna tessili del turno serale","CANCELLED","LOW",4],
  ["Ripresa della perdita in retrocucina","NEW","MEDIUM",2],
  ["Pulizia area carico da completare","CLOSED","LOW",3],
  ["Problema refrigerazione risolto","CLOSED","HIGH",0],
  ["Scorta detergente in esaurimento","NEW","LOW",4]
 ] as const;
 for(const [idx,[title,status,priority,c]] of examples.entries()) {
  const createdAt=addMinutes(now,-90-idx*20);
  const accepted=["ACCEPTED","WORKING","SUPPLIER","APPROVAL","CLOSED","RESOLVED"].includes(status);
  const resolved=["RESOLVED","CLOSED"].includes(status);
  const reporterId=idx%3===0?"responsabile":"turno";
  await db.issue.upsert({where:{id:"demo-"+idx},update:{},create:{
   id:"demo-"+idx,siteId:idx<10?"borgo":"centro",orgId:"quercia",reporterId,title,description:"Segnalazione fittizia registrata durante il turno di prova.",category:categories[c],area:"Area operativa",equipment:c===0?"Cella fredda A":c===1?"Lavastoviglie 1":"",
   impact:priority==="HIGH"?"BLOCKED":priority==="MEDIUM"?"PARTIAL":"NONE",alternative:false,risk:"NONE",priority,rationale:priority==="HIGH"?"Servizio bloccato · Attrezzatura essenziale":"Impatto registrato nel turno demo",status,action:nextAction[status],owner:accepted?"Officina Demo "+(c+1):"responsabile@example.test",
   assigned:accepted||status==="ASSIGNED"?"Officina Demo "+(c+1):null,deadline:addMinutes(now,idx<4?-30-idx:40+idx*10),createdAt,updatedAt:addMinutes(now,-idx*5),
   acceptedAt:accepted?addMinutes(createdAt,18+idx):null,resolvedAt:resolved?addMinutes(createdAt,60+idx):null,closedAt:status==="CLOSED"?addMinutes(createdAt,75+idx):null,
   quoteCents:idx===1?18400:idx===6?9200:null,approved:idx===6,downtime:idx===6?45:null,
   events:{create:[{actor:"Lino Demo",kind:"NEW",at:createdAt,detail:"Segnalazione aperta."},...(accepted?[{actor:"Officina Demo",kind:"ACCEPTED",at:addMinutes(createdAt,18+idx),detail:"Incarico accettato."},{actor:"Presidio",kind:"acceptance-sla",at:addMinutes(createdAt,18+idx),detail:idx%3===0?"LATE":"ON_TIME"}]:[]),
    {actor:"Ada Demo",kind:status,at:addMinutes(now,-idx*5),detail:idx===9?"CLOSED → NEW · La perdita è ricomparsa.":"Aggiornamento della pratica demo."},
    ...(idx===6?[{actor:"Ada Demo",kind:"approve",at:addMinutes(createdAt,40),detail:"Preventivo approvato."},{actor:"Ada Demo",kind:"downtime",at:addMinutes(createdAt,75),detail:"Fermo registrato · 45 minuti."}]:[])]}
  }});
 }
 if(!await db.issue.findFirst({where:{orgId:"giglio"}})) {
  const user=await db.user.findUniqueOrThrow({where:{id:"locanda"}});
  await createIssue(user,{siteId:"locanda-sede",title:"Segnalazione privata Giglio Demo",description:"Pratica della seconda organizzazione.",category:categories[3],equipment:"",area:"Ingresso",impact:"NONE",alternative:"yes",risk:"NONE"});
 }
 console.log("Dati demo disponibili.");
} finally { await db.$disconnect(); }
