import Link from "next/link";
import {ArrowUpRight,CalendarDays,ChevronRight,Clock3,ShieldCheck} from "lucide-react";
import {DateTime} from "luxon";
import type {Issue,Site,Event,File} from "@prisma/client";
import {priorities,states} from "../lib/domain";
import {Submit} from "./wizard";
import type {ReportData} from "../lib/reports";

export const date=(d:Date|string,zone="Europe/Rome")=>DateTime.fromJSDate(new Date(d),{zone}).setLocale("it").toFormat("dd MMM · HH:mm");
export function Brand(){return <div className="brand"><div className="brandmark"><ShieldCheck size={24}/></div><div>Presidio<small>OPERAZIONI DI SEDE</small></div></div>;}
export function Badge({priority}:{priority:string}){return <span className={"pill "+priority.toLowerCase()}><i/>{priorities[priority]}</span>;}
export function Header({eyebrow,title,subtitle,children}:{eyebrow:string;title:string;subtitle:string;children?:React.ReactNode}) {
 return <header className="pagehead"><div><p className="eyebrow">{eyebrow}</p><h1>{title}</h1><p className="muted subtitle">{subtitle}</p></div>{children}</header>;
}
export function Table({issues}:{issues:(Issue&{site:Site})[]}) {
 if(!issues.length)return <div className="empty">Nessuna pratica corrisponde ai filtri.</div>;
 return <div className="scroll"><table><thead><tr><th>Segnalazione</th><th>Sede</th><th>Priorità</th><th>Stato</th><th>Scadenza</th><th aria-label="Apri"/></tr></thead><tbody>
 {issues.map(i=><tr key={i.id}><td><Link className="issue-title" href={"/?id="+i.id}>{i.title}</Link><small>{i.category}</small></td><td>{i.site.name}</td><td><Badge priority={i.priority}/></td><td><span className="state">{states[i.status]}</span></td><td><span className={!["CLOSED","CANCELLED"].includes(i.status)&&i.deadline<new Date()?"late":""}>{!["CLOSED","CANCELLED"].includes(i.status)?date(i.deadline,i.site.zone):"—"}</span></td><td><Link className="rowlink" href={"/?id="+i.id} aria-label={"Apri "+i.title}><ChevronRight size={17}/></Link></td></tr>)}
 </tbody></table></div>;
}
export function Timeline({events,zone}:{events:Event[];zone:string}) {
 return <div className="timeline">{events.map(e=><div key={e.id} className="event"><span className="dot"/><div><strong>{states[e.kind]||({reopened:"Pratica riaperta","acceptance-sla":"Scadenza di presa in carico",overdue:"Sollecito",escalation:"Escalation",approve:"Approvazione",quote:"Preventivo",update:"Aggiornamento",priority:"Priorità modificata",link:"Accesso rinnovato",revoke:"Accesso revocato",availability:"Disponibilità proposta",downtime:"Tempo di fermo"} as Record<string,string>)[e.kind]||e.kind}</strong><p>{e.kind==="acceptance-sla"?(e.detail==="ON_TIME"?"Rispettata.":"Superata."):e.detail}</p><small>{e.actor} · {date(e.at,zone)}</small></div></div>)}</div>;
}
export function Files({files,token}:{files:Pick<File,"id"|"name">[];token?:string}){
 return <ul className="files">{files.map(f=><li key={f.id}><a href={`/file/${f.id}${token?"?access="+token:""}`}>{f.name} <ArrowUpRight size={14}/></a></li>)}</ul>;
}
export function Operation({action,id,op,value,children,label}:{action:(form:FormData)=>Promise<void>;id?:string;op:string;value?:string;children?:React.ReactNode;label:string}) {
 return <form action={action} className="operation">{id&&<input type="hidden" name="id" value={id}/>}<input type="hidden" name="op" value={op}/>{value&&<input type="hidden" name="value" value={value}/>}
 {children}<Submit>{label}</Submit></form>;
}
export function ReportView({data,kind}:{data:ReportData;kind:string}) {
 return <>
  <p className="muted report-period"><CalendarDays size={16}/> {data.label} – {date(data.end,data.zone)} · {data.zone}</p>
  {kind==="daily"?<div className="attention">{data.attention.length?data.attention.map(i=><div key={i.id}><Link href={"/?id="+i.id}>{i.title}</Link><p>{i.action}</p><small>{[i.high&&"Priorità alta",i.overdue&&"Scaduta",i.unaccepted&&"Presa in carico mancante"].filter(Boolean).join(" · ")}</small></div>):<p>Nessuna criticità registrata.</p>}</div>:<>
   <dl className="metric-list">
    <div><dt>Aperte / chiuse</dt><dd>{data.opened} / {data.closed}</dd></div>
    <div><dt>Tempo medio di presa in carico</dt><dd>{data.averageAcceptance===null?"Dato mancante":data.averageAcceptance+" min"} · n={data.accepted}</dd></div>
    <div><dt>Tempo medio alla dichiarazione di risoluzione</dt><dd>{data.averageResolution===null?"Dato mancante":data.averageResolution+" min"} · n={data.resolved}</dd></div>
    <div><dt>Prese in carico nei tempi</dt><dd>{data.onTime} / {data.deadlineObservations}</dd></div>
    <div><dt>Pratiche riaperte</dt><dd>{data.reopened}</dd></div>
    {kind==="monthly"&&<><div><dt>Preventivi approvati registrati</dt><dd>{data.costsCents===null?"Dato mancante":(data.costsCents/100).toLocaleString("it-IT",{style:"currency",currency:"EUR"})} · n={data.costCount}</dd></div><div><dt>Fermo registrato</dt><dd>{data.downtimeMinutes===null?"Dato mancante":data.downtimeMinutes+" min"} · n={data.downtimeCount}</dd></div></>}
   </dl>
   <p><strong>Ricorrenze</strong> · {data.recurring.join(", ")||"Nessuna categoria ripetuta nel periodo."}</p>
   {kind==="monthly"&&<><p><strong>Categorie</strong> · {Object.entries(data.categories).map(([k,v])=>k+" ("+v+")").join(", ")||"Nessuna"}</p><p><strong>Attrezzature</strong> · {Object.entries(data.equipment).map(([k,v])=>k+" ("+v+")").join(", ")||"Nessuna"} · {data.missingEquipment} segnalazioni senza attrezzatura</p>{!!data.recurring.length&&<p>Da discutere con il responsabile · Verificare lo storico di {data.recurring.join(", ")}.</p>}</>}
  </>}
 </>;
}
export function Due({deadline,zone}:{deadline:Date;zone:string}){return <span className="due"><Clock3 size={15}/> {date(deadline,zone)}</span>;}
