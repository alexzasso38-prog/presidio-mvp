"use client";
import {useState} from "react";
import {Plus,Trash2} from "lucide-react";
import {categories,type Settings} from "../lib/domain";
import {configureSite} from "./actions";
import {Submit} from "./wizard";

type Person={email:string;name:string};
export default function SiteForm({site,initial,people}:{site?:{id:string;name:string;address:string;zone:string};initial:Settings;people:Person[]}) {
 const [equipment,setEquipment]=useState(initial.equipment);
 const [contacts,setContacts]=useState(initial.contacts);
 function save(form:FormData) {
  const values=Object.fromEntries(form);
  form.set("settings",JSON.stringify({
   opening:values.opening,services:String(values.services).split(/[,\s]+/).filter(Boolean),
   primary:values.primary,backup:values.backup,procedures:values.procedures,
   acceptance:Number(values.acceptance),update:Number(values.update),escalation:Number(values.escalation),
   highScore:Number(values.highScore),nearMinutes:Number(values.nearMinutes),approval:form.has("approval"),autoAlternate:form.has("autoAlternate"),
   equipment,contacts:contacts.map(c=>({...c,email:c.email||undefined})),
   reportKinds:form.getAll("reportKinds"),recipients:form.getAll("recipients"),reportHour:Number(values.reportHour)
  }));
  return configureSite(form);
 }
 const memberOptions=people.map(p=><option key={p.email} value={p.email}>{p.name} · {p.email}</option>);
 const categoryOptions=categories.map(c=><option key={c}>{c}</option>);
 return <form className="panel fields" action={save}>
  <input type="hidden" name="id" value={site?.id||""}/>
  <label>Nome sede<input name="name" required defaultValue={site?.name}/></label>
  <label>Fuso orario IANA<input name="zone" required defaultValue={site?.zone||"Europe/Rome"}/></label>
  <label className="wide">Indirizzo<input name="address" defaultValue={site?.address}/></label>
  <label>Orari di apertura<input name="opening" defaultValue={initial.opening}/></label>
  <label>Inizio servizi (HH:mm, separati da virgola)<input name="services" defaultValue={initial.services.join(", ")} required/></label>
  <label>Referente principale<select name="primary" defaultValue={initial.primary}>{memberOptions}</select></label>
  <label>Sostituto<select name="backup" defaultValue={initial.backup}>{memberOptions}</select></label>
  <label className="wide">Procedura approvata<textarea name="procedures" defaultValue={initial.procedures}/></label>
  <fieldset className="wide config-block"><legend>Attrezzature</legend>
   {equipment.map((e,i)=><div className="resource" key={i}>
    <label>Nome<input required value={e.name} onChange={x=>setEquipment(equipment.map((item,k)=>k===i?{...item,name:x.target.value}:item))}/></label>
    <label>Categoria<select value={e.category} onChange={x=>setEquipment(equipment.map((item,k)=>k===i?{...item,category:x.target.value as typeof e.category}:item))}>{categoryOptions}</select></label>
    <label>Marca<input value={e.brand||""} onChange={x=>setEquipment(equipment.map((item,k)=>k===i?{...item,brand:x.target.value}:item))}/></label>
    <label>Modello<input value={e.model||""} onChange={x=>setEquipment(equipment.map((item,k)=>k===i?{...item,model:x.target.value}:item))}/></label>
    <label className="check"><input type="checkbox" checked={e.essential} onChange={x=>setEquipment(equipment.map((item,k)=>k===i?{...item,essential:x.target.checked}:item))}/> Essenziale</label>
    <button type="button" className="iconbtn" aria-label="Rimuovi attrezzatura" onClick={()=>setEquipment(equipment.filter((_,k)=>k!==i))}><Trash2 size={16}/></button>
   </div>)}
   <button type="button" className="button" onClick={()=>setEquipment([...equipment,{name:"",category:categories[0],essential:false}])}><Plus size={16}/> Aggiungi attrezzatura</button>
  </fieldset>
  <fieldset className="wide config-block"><legend>Tecnici e fornitori autorizzati</legend>
   {contacts.map((c,i)=><div className="resource" key={i}>
    <label>Nome<input required value={c.name} onChange={x=>setContacts(contacts.map((item,k)=>k===i?{...item,name:x.target.value}:item))}/></label>
    <label>Categoria<select value={c.category} onChange={x=>setContacts(contacts.map((item,k)=>k===i?{...item,category:x.target.value as typeof c.category}:item))}>{categoryOptions}</select></label>
    <label>Email<input type="email" value={c.email||""} onChange={x=>setContacts(contacts.map((item,k)=>k===i?{...item,email:x.target.value}:item))}/></label>
    <label className="check"><input type="checkbox" checked={c.alternate} onChange={x=>setContacts(contacts.map((item,k)=>k===i?{...item,alternate:x.target.checked}:item))}/> Alternativo</label>
    <button type="button" className="iconbtn" aria-label="Rimuovi fornitore" onClick={()=>setContacts(contacts.filter((_,k)=>k!==i))}><Trash2 size={16}/></button>
   </div>)}
   <button type="button" className="button" onClick={()=>setContacts([...contacts,{name:"",category:categories[0],alternate:false}])}><Plus size={16}/> Aggiungi contatto</button>
  </fieldset>
  <fieldset className="wide config-block"><legend>Priorità e scadenze</legend><div className="fields">
   {([
    ["acceptance","Presa in carico (minuti)",1,10080],["update","Prossimo aggiornamento (minuti)",1,10080],
    ["escalation","Escalation dopo la scadenza (minuti)",1,10080],["highScore","Soglia di priorità alta",1,12],["nearMinutes","Prossimità del servizio (minuti)",0,1440]
   ] as const).map(([key,title,min,max])=><label key={key}>{title}<input type="number" name={key} min={min} max={max} required defaultValue={initial[key]}/></label>)}
   <label className="check"><input type="checkbox" name="approval" defaultChecked={initial.approval}/> Sospendi il lavoro in attesa di approvazione economica</label>
   <label className="check wide"><input type="checkbox" name="autoAlternate" defaultChecked={initial.autoAlternate}/> Passa all’alternativo autorizzato in caso di mancata accettazione</label>
  </div></fieldset>
  <fieldset className="wide config-block"><legend>Report programmati</legend><div className="fields">
   <label>Ora locale di generazione (0–23)<input type="number" name="reportHour" min={0} max={23} required defaultValue={initial.reportHour}/></label>
   <div><p>Frequenze</p>{([["daily","Giornaliero"],["weekly","Settimanale"],["monthly","Mensile"]] as const).map(([key,title])=><label className="check" key={key}><input type="checkbox" name="reportKinds" value={key} defaultChecked={initial.reportKinds.includes(key)}/> {title}</label>)}</div>
   <div className="wide"><p>Destinatari interni</p>{people.map(p=><label className="check" key={p.email}><input type="checkbox" name="recipients" value={p.email} defaultChecked={initial.recipients.includes(p.email)}/> {p.name}</label>)}</div>
  </div></fieldset>
  <div><Submit>Salva configurazione</Submit></div>
 </form>;
}
