import {notFound} from "next/navigation";
import {db} from "../../../lib/db";
import {digest,rate} from "../../../lib/auth";
import {activeLink} from "../../../lib/issues";
import {settingsSchema,states,transitions,terminal} from "../../../lib/domain";
import {technician} from "../../actions";
import {Badge,Brand,Due,Files,Header,Operation,Timeline} from "../../ui";

export default async function Portal({params,searchParams}:{params:Promise<{token:string}>;searchParams:Promise<{ok?:string;errore?:string}>}) {
 const {token}=await params;
 if(!/^[a-f0-9]{64}$/.test(token)||!await rate("tech-read:"+digest(token),120,300)) notFound();
 const link=await activeLink(token);
 if(!link) notFound();
 const {issue:i}=link;
 const q=await searchParams;
 const [files,events]=await Promise.all([db.file.findMany({where:{issueId:i.id},select:{id:true,name:true}}),db.event.findMany({where:{issueId:i.id},orderBy:{at:"desc"}})]);
 const rules=settingsSchema.parse(i.site.settings);
 const allowed=transitions[i.status].filter(s=>["ACCEPTED","NEW","WORKING","SUPPLIER","RESOLVED"].includes(s)&&(s!=="NEW"||i.status==="ASSIGNED"));
 const op={action:technician.bind(null,token)};
 return <main className="portal"><Brand/><Header eyebrow="Portale tecnico" title={i.title} subtitle={i.site.name+" · "+i.site.address}><Badge priority={i.priority}/></Header>
 {q.ok&&<p className="success">Aggiornamento registrato.</p>}{q.errore&&<p className="alert">{q.errore}</p>}
 <div className="split"><section className="panel"><h2>{states[i.status]}</h2><p>{i.description||"Descrizione da integrare."}</p><p>{i.action}</p><Due deadline={i.deadline} zone={i.site.zone}/>
 {i.risk!=="NONE"&&<p className="alert">Rischio segnalato o incerto · Il referente deve verificarlo.</p>}
 {i.availability&&<p>Disponibilità proposta · {i.availability}</p>}{i.quoteCents!==null&&<p>Preventivo · € {(i.quoteCents/100).toFixed(2)} · {i.approved?"Approvato":"In attesa di approvazione"}</p>}
 {rules.procedures&&<p>{rules.procedures}</p>}<Files files={files} token={token}/><h2>Cronologia</h2><Timeline events={events} zone={i.site.zone}/></section>
 <section className="panel"><h2>Aggiorna pratica</h2>
 {allowed.length>0&&<Operation {...op} op="status" label="Registra stato"><label>Nuovo stato<select name="value">{allowed.map(s=><option key={s} value={s}>{s==="NEW"?"Rifiuta incarico":s==="ACCEPTED"?"Accetta incarico":states[s]}</option>)}</select></label><label>Motivo o esito<textarea name="note"/></label><label>Esito allegato<input type="file" name="file"/></label></Operation>}
 {!terminal.includes(i.status)&&<><Operation {...op} op="availability" label="Proponi disponibilità"><label>Proposta di giorno e orario<input name="note" required/></label></Operation>
 {["ACCEPTED","WORKING","SUPPLIER","APPROVAL"].includes(i.status)&&<Operation {...op} op="quote" label="Carica preventivo"><label>Importo in euro<input name="value" required inputMode="decimal"/></label><label>Documento<input type="file" name="file"/></label></Operation>}
 <Operation {...op} op="update" label="Registra nota o allegato"><label>Nota<textarea name="note"/></label><label>Documento<input type="file" name="file"/></label></Operation></>}
 </section></div></main>;
}
