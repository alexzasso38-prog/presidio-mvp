"use client";
import {useState} from "react";
import {useFormStatus} from "react-dom";
import {ArrowRight,ArrowLeft} from "lucide-react";
import {categories} from "../lib/domain";
import {openIssue} from "./actions";

export function Submit({children}:{children:React.ReactNode}) {
 const {pending}=useFormStatus();
 return <button className="button primary" disabled={pending}>{pending?"Salvataggio…":children}</button>;
}
export default function Wizard({sites,initialSite}:{sites:{id:string;name:string;equipment:string[]}[];initialSite?:string}) {
 const [step,setStep]=useState(0);
 const [title,setTitle]=useState("");
 const [description,setDescription]=useState("");
 const [site,setSite]=useState(initialSite||sites[0]?.id||"");
 const [risk,setRisk]=useState("NONE");
 if(!sites.length)return <p className="panel">Serve una sede configurata dal responsabile.</p>;
 return <form className="panel wizard" action={openIssue}>
  <div className="steps">{["Il problema","Impatto sul servizio","Allegato e invio"].map((item,i)=><span className={i===step?"current":""} key={item}>{i+1} {item}</span>)}</div>
  <div hidden={step!==0}>
   <h2>Cosa è successo?</h2>
   <div className="fields"><label>Sede<select name="siteId" value={site} onChange={e=>setSite(e.target.value)}>{sites.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label><label>Categoria<select name="category">{categories.map(c=><option key={c}>{c}</option>)}</select></label>
   <label className="wide">Titolo<input name="title" value={title} onChange={e=>setTitle(e.target.value)} required maxLength={200} placeholder="Es. La cella frigo non raffredda"/></label>
   <label className="wide">Descrizione<textarea name="description" value={description} onChange={e=>setDescription(e.target.value)} maxLength={5000} placeholder="Indica quando è iniziato e cosa hai osservato"/></label>
   <label>Area<input name="area" placeholder="Es. Cucina"/></label><label>Attrezzatura<select key={site} name="equipment"><option value="">Non indicata</option>{sites.find(s=>s.id===site)?.equipment.map(e=><option key={e}>{e}</option>)}</select></label></div>
  </div>
  <div hidden={step!==1}>
   <h2>Che impatto ha sul servizio?</h2>
   <div className="fields"><label>Impatto<select name="impact"><option value="NONE">Nessun impatto al momento</option><option value="PARTIAL">Servizio parzialmente compromesso</option><option value="BLOCKED">Servizio bloccato</option></select></label><label>Alternativa temporanea<select name="alternative"><option value="no">Nessuna o sconosciuta</option><option value="yes">Disponibile</option></select></label>
   <label className="wide">Rischio per le persone<select name="risk" value={risk} onChange={e=>setRisk(e.target.value)}><option value="NONE">Nessun rischio segnalato</option><option value="UNCERTAIN">Rischio incerto</option><option value="DECLARED">Rischio dichiarato</option></select></label></div>
   {risk!=="NONE"&&<p className="alert">Il referente riceverà subito una notifica interna. Puoi inviare anche con informazioni incomplete.</p>}
  </div>
  <div hidden={step!==2}>
   <h2>Vuoi aggiungere una foto?</h2>
   <label>Foto facoltativa · JPEG o PNG, fino a 2 MB<input type="file" name="photo" accept="image/jpeg,image/png"/></label>
   {!description.trim()&&<p className="muted">Una breve descrizione di ciò che hai osservato aiuta il referente. Puoi aggiungerla dopo l’invio.</p>}
  </div>
  <div className="formbar">{step>0&&<button type="button" className="button" onClick={()=>setStep(step-1)}><ArrowLeft size={16}/> Indietro</button>}{step<2&&<button type="button" className="button primary" disabled={!title.trim()} onClick={()=>setStep(step+1)}>Continua <ArrowRight size={16}/></button>}{(step===2||(step===1&&risk!=="NONE"))&&<Submit>Invia segnalazione</Submit>}</div>
 </form>;
}
