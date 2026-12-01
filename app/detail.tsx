import Link from "next/link";
import {ArrowLeft,AlertTriangle} from "lucide-react";
import {cookies} from "next/headers";
import {db} from "../lib/db";
import {activeLink,issueScope,type User} from "../lib/issues";
import {settingsSchema,states,priorities,terminal,transitions} from "../lib/domain";
import {summarize} from "../lib/summary";
import {Badge,Due,Files,Header,Operation,Timeline,date} from "./ui";
import {updateIssue} from "./actions";

export default async function Detail({id,user,showLink}:{id:string;user:User;showLink:boolean}) {
 const i=await db.issue.findFirst({where:{id,...issueScope(user)},include:{site:true,events:{orderBy:{at:"desc"}},files:{select:{id:true,name:true}}}});
 if(!i)return <p className="panel">Pratica non disponibile.</p>;
 const rules=settingsSchema.parse(i.site.settings);
 const reporter=await db.user.findFirst({where:{id:i.reporterId,orgId:user.orgId},select:{name:true}});
 const summary=await summarize(i);
 const manager=user.role==="MANAGER";
 const contacts=rules.contacts.filter(c=>c.category===i.category);
 const allowed=transitions[i.status].filter(x=>x!=="ASSIGNED");
 const flash=showLink?(await cookies()).get("presidio-link")?.value:undefined;
 const token=flash?.startsWith(id+":")?flash.split(":")[1]:undefined;
 const link=token&&await activeLink(token)?"/tecnico/"+token:null;
 const op={action:updateIssue,id};
 return <>
 <Link className="back" href="/?view=pratiche"><ArrowLeft size={16}/> Tutte le pratiche</Link>
 <Header eyebrow={i.site.name+" / "+i.category} title={i.title} subtitle={"Segnalata da "+(reporter?.name||"Utente sede")+" · "+date(i.createdAt,i.site.zone)}><Badge priority={i.priority}/></Header>
 {i.risk!=="NONE"&&<p className="alert"><AlertTriangle size={18}/> {i.risk==="DECLARED"?"Rischio dichiarato":"Rischio incerto"} · Verifica del referente necessaria.</p>}
 {link&&<p className="success">Accesso tecnico valido 24 ore. <a href={link}>Apri o copia l’indirizzo del portale</a>.</p>}
 <div className="split">
 <section className="panel"><h2>Prossima azione</h2><p className="next">{i.action}</p><Due deadline={i.deadline} zone={i.site.zone}/>
 {!terminal.includes(i.status)&&<p className="muted">Alla scadenza Presidio sollecita il referente. Dopo {rules.escalation} min senza aggiornamenti avvisa il sostituto{rules.autoAlternate&&i.status==="ASSIGNED"?" e può passare al fornitore alternativo autorizzato":""}.</p>}
 <dl className="metric-list"><div><dt>Stato</dt><dd>{states[i.status]}</dd></div><div><dt>Responsabile</dt><dd>{i.owner}</dd></div><div><dt>Ultimo aggiornamento</dt><dd>{date(i.updatedAt,i.site.zone)}</dd></div><div><dt>Motivazione della priorità</dt><dd>{i.rationale}</dd></div><div><dt>Referente suggerito</dt><dd>{contacts.find(c=>!c.alternate)?.name||rules.primary}</dd></div>
 {i.availability&&<div><dt>Disponibilità proposta</dt><dd>{i.availability}</dd></div>}
 {i.quoteCents!==null&&<div><dt>Preventivo</dt><dd>{(i.quoteCents/100).toLocaleString("it-IT",{style:"currency",currency:"EUR"})} · {i.approved?"Approvato":"Da approvare"}</dd></div>}</dl></section>
 <section className="panel"><h2>Riepilogo</h2><p>{summary.text}</p>{summary.ai&&<p className="muted">Riepilogo AI da verificare sui dati registrati.</p>}
 {summary.ai&&<details><summary>Dati originali</summary><p>{i.description||"Descrizione mancante"}</p></details>}
 {(!i.description||!i.area||!i.equipment)&&<p className="muted">Da precisare se disponibile · {[!i.description&&"descrizione",!i.area&&"area",!i.equipment&&"attrezzatura"].filter(Boolean).join(", ")}.</p>}
 <dl className="metric-list"><div><dt>Impatto sul servizio</dt><dd>{({NONE:"Nessuno segnalato",PARTIAL:"Parziale",BLOCKED:"Servizio bloccato"} as Record<string,string>)[i.impact]}</dd></div><div><dt>Alternativa temporanea</dt><dd>{i.alternative?"Disponibile":"Assente o sconosciuta"}</dd></div></dl>
 {rules.procedures&&<p><strong>Procedura della sede</strong><br/>{rules.procedures}</p>}
 <Files files={i.files}/></section>
 </div>
 <div className="split">
 <section className="panel"><h2>Cronologia</h2><Timeline events={i.events} zone={i.site.zone}/></section>
 <section className="panel"><h2>Aggiorna pratica</h2>
 {!terminal.includes(i.status)&&<Operation {...op} op="update" label="Registra aggiornamento"><label>Nota<textarea name="note"/></label>{manager&&<label>Prossima azione<input name="value"/></label>}<label>Allegato<input type="file" name="file"/></label></Operation>}
 {manager&&<>
 {contacts.length>0&&transitions[i.status].includes("ASSIGNED")&&<Operation {...op} op="assign" label="Assegna e genera accesso"><label>Tecnico o fornitore<select name="value">{contacts.map(c=><option key={c.name} value={c.name}>{c.name}{c.alternate?" · alternativo":""}</option>)}</select></label></Operation>}
 {i.assigned&&!terminal.includes(i.status)&&<div className="inline"><Operation {...op} op="link" label="Rinnova accesso"/><Operation {...op} op="revoke" label="Revoca accesso"/></div>}
 {!!allowed.length&&<Operation {...op} op="status" label="Salva stato"><label>Nuovo stato<select name="value">{allowed.map(s=><option key={s} value={s}>{s==="NEW"?"Riapri o rimetti in coda":s==="CLOSED"?"Conferma e chiudi":states[s]}</option>)}</select></label><label>Motivo o esito<textarea name="note"/></label></Operation>}
 {i.quoteCents!==null&&!i.approved&&!terminal.includes(i.status)&&<Operation {...op} op="approve" label="Approva il preventivo"/>}
 {["ACCEPTED","WORKING","SUPPLIER","APPROVAL"].includes(i.status)&&<Operation {...op} op="quote" label="Registra preventivo"><label>Importo in euro<input name="value" required inputMode="decimal"/></label></Operation>}
 <details><summary>Priorità e tempo di fermo</summary><Operation {...op} op="priority" label="Modifica priorità"><label>Priorità<select name="value" defaultValue={i.priority}>{Object.entries(priorities).map(([v,n])=><option key={v} value={v}>{n}</option>)}</select></label><label>Motivazione<input name="note" required/></label></Operation>
 <Operation {...op} op="downtime" label="Salva fermo"><label>Minuti registrati<input name="value" type="number" min="0" required defaultValue={i.downtime??""}/></label></Operation></details>
 </>}
 </section></div></>;
}
