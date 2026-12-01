import Link from "next/link";
import {Activity, Bell, Building2, ClipboardList, Flag, LayoutGrid, LogOut, Plus, Settings2, Timer, CircleCheck, ChartNoAxesCombined, ChevronRight} from "lucide-react";
import {current} from "../lib/auth";
import {db} from "../lib/db";
import {issueScope} from "../lib/issues";
import {categories,priorities,settingsSchema,states,terminal} from "../lib/domain";
import {makeReport,reportNames,type ReportData} from "../lib/reports";
import {login,logout,organization,member} from "./actions";
import Detail from "./detail";
import SiteForm from "./site-form";
import Wizard,{Submit} from "./wizard";
import {Badge,Brand,Header,Table,date,ReportView} from "./ui";

type Query = Record<string,string|string[]|undefined>;
export default async function Home({searchParams}:{searchParams:Promise<Query>}) {
 const q=Object.fromEntries(Object.entries(await searchParams).map(([key,value])=>[key,Array.isArray(value)?value[0]:value]));
 const user=await current();
 if(!user)return <div className="login-page"><section className="login-art"><Brand/><h1>Le operazioni di sede,<br/>sotto controllo.</h1><p>Dalla prima segnalazione alla risoluzione confermata.</p></section><main className="login-form"><form className="panel" action={login}><p className="eyebrow">Area riservata</p><h1>Accedi</h1>{q.errore&&<p className="alert">{q.errore}</p>}<label>Email<input name="email" type="email" required autoComplete="username"/></label><label>Password<input name="password" type="password" required autoComplete="current-password"/></label><Submit>Accedi a Presidio</Submit>{process.env.DEMO_MODE==="true"&&<p className="muted">Ambiente demo · contatti e dati fittizi</p>}</form></main></div>;
 const manager=user.role==="MANAGER";
 const view=q.view||"home";
 const sites=await db.site.findMany({where:{orgId:user.orgId},orderBy:{name:"asc"}});
 const site=sites.find(s=>s.id===q.sede)||sites[0];
 const base=issueScope(user);
 const now=new Date();
 const core=[
  {id:"home",label:"Panoramica",icon:LayoutGrid},{id:"pratiche",label:"Segnalazioni",icon:ClipboardList},
  {id:"notifiche",label:"Notifiche",icon:Bell}
 ];
 const management=[{id:"config",label:"Sedi e risorse",icon:Building2},{id:"report",label:"Report",icon:ChartNoAxesCombined},{id:"org",label:"Organizzazione",icon:Settings2}];
 const link=(v:string,s=site?.id)=>"/?view="+v+(s?"&sede="+s:"");
 const nav=(items:typeof core)=>items.map(n=><Link className={(!q.id&&view===n.id)||(q.id&&n.id==="pratiche")?"active":""} key={n.id} href={link(n.id)}><n.icon size={18}/>{n.label}</Link>);
 const visibleSites=sites.map(s=>({id:s.id,name:s.name,equipment:settingsSchema.parse(s.settings).equipment.map(e=>e.name)}));
 const config=site?settingsSchema.parse(site.settings):undefined;
 let content:React.ReactNode;
 if(q.id) content=<Detail id={q.id} user={user} showLink={q.link==="1"}/>;
 else if(view==="nuova")content=<><Header eyebrow="Segnalazioni" title="Nuova segnalazione" subtitle="Descrivi il problema e il suo impatto sul servizio."/><Wizard sites={visibleSites} initialSite={site?.id}/></>;
 else if(view==="notifiche") {
  const notices=await db.notice.findMany({where:{orgId:user.orgId,recipient:user.email},orderBy:{createdAt:"desc"},take:100});
  content=<><Header eyebrow="Operazioni" title="Notifiche" subtitle="Priorità alte, solleciti, escalation e report."/><section className="panel attention">{notices.length?notices.map(n=><div key={n.key}><strong>{n.body}</strong><p>{date(n.createdAt,site?.zone)}</p></div>):<div className="empty">Nessuna notifica per il tuo account.</div>}</section></>;
 } else if(view==="report"&&manager) {
  const kind=q.periodo&&Object.hasOwn(reportNames,q.periodo)?q.periodo:"daily";
  const reports=site?await db.report.findMany({where:{orgId:user.orgId,siteId:site.id,kind},orderBy:{createdAt:"desc"},take:12}):[];
  const archived=reports.find(r=>r.key===q.snapshot);
  const data=site?(archived?archived.data as unknown as ReportData:await makeReport(user.orgId,site.id,kind,site.zone)):null;
  content=<><Header eyebrow="Analisi" title="Report operativi" subtitle="Indicatori calcolati dallo storico delle pratiche."/>
  {data?<section className="panel"><div className="tabs">{Object.entries(reportNames).map(([k,n])=><Link className={kind===k?"selected":""} key={k} href={link("report")+"&periodo="+k}>{n}</Link>)}</div>
  <div className="inline spaced"><h2>{archived?"Report salvato":"Periodo in corso"}</h2><a className="button" href={`/report/${site.id}?kind=${kind}${archived?"&snapshot="+encodeURIComponent(archived.key):""}`}>Esporta CSV</a></div>
  <ReportView data={data} kind={kind}/>
  <h3>Report programmati</h3>{reports.length?<div className="inline">{reports.map(r=><Link className="button" key={r.key} href={link("report")+"&periodo="+kind+"&snapshot="+encodeURIComponent(r.key)}>{(r.data as unknown as ReportData).label}</Link>)}</div>:<p className="muted">Nessun report programmato salvato.</p>}</section>:<p className="panel">Configura una sede per consultare i report.</p>}</>;
 } else if(view==="config"&&manager) {
  const editing=q.nuova==="1"?undefined:site;
  const settings=editing?config!:settingsSchema.parse({primary:user.email,backup:user.email});
  const people=await db.user.findMany({where:{orgId:user.orgId},select:{name:true,email:true},orderBy:{name:"asc"}});
  content=<><Header eyebrow="Configurazione" title="Sedi e risorse" subtitle="Orari, attrezzature, fornitori, procedure, regole e report."><Link className="button" href="/?view=config&nuova=1"><Plus size={16}/> Nuova sede</Link></Header>
  <SiteForm key={editing?.id||"new"} site={editing?{id:editing.id,name:editing.name,address:editing.address,zone:editing.zone}:undefined} initial={settings} people={people}/></>;
 } else if(view==="org"&&manager) {
  const members=await db.user.findMany({where:{orgId:user.orgId},select:{id:true,name:true,email:true,role:true}});
  const audit=await db.adminAudit.findMany({where:{orgId:user.orgId},orderBy:{at:"desc"},take:20});
  const auditLabels:Record<string,string>={SITE_CHANGED:"Configurazione sede modificata",SITE_CREATED:"Sede aggiunta",ORG_CHANGED:"Nome organizzazione modificato",ROLE_CHANGED:"Ruolo aggiornato",USER_CREATED:"Utente creato"};
  content=<><Header eyebrow="Configurazione" title="Organizzazione" subtitle="Gestisci il nome e gli accessi interni."/><div className="split"><section className="panel"><h2>Informazioni</h2><form action={organization} className="operation"><label>Nome<input name="name" defaultValue={user.org.name} required/></label><Submit>Salva nome</Submit></form><h2>Utenti interni</h2>{members.map(m=><div className="member" key={m.id}><strong>{m.name}</strong><small>{m.email}</small>{m.id===user.id?<span className="state">Tu · Responsabile</span>:<form className="inline" action={member}><input type="hidden" name="id" value={m.id}/><select aria-label={"Ruolo "+m.name} name="role" defaultValue={m.role}><option value="STAFF">Collaboratore</option><option value="MANAGER">Responsabile</option></select><button className="button">Salva</button></form>}</div>)}</section>
  <form className="panel operation" action={member}><h2>Aggiungi utente</h2><label>Nome<input name="name" required/></label><label>Email<input name="email" type="email" required/></label><label>Password iniziale<input name="password" type="password" minLength={12} required/></label><label>Ruolo<select name="role"><option value="STAFF">Collaboratore</option><option value="MANAGER">Responsabile</option></select></label><Submit>Crea utente</Submit></form></div>
  <section className="panel"><h2>Registro amministrativo</h2>{audit.length?audit.map(a=><div className="member" key={a.id}><strong>{auditLabels[a.kind]}</strong><small>{members.find(m=>m.id===a.actorId)?.name||"Utente"} · {date(a.at,site?.zone)}</small></div>):<p className="muted">Nessuna modifica amministrativa registrata.</p>}</section></>;
 } else {
  const list=view==="pratiche";
  const scope={...base,...(site?{siteId:site.id}:{})};
  const all=await db.issue.findMany({where:{...scope,...(list&&q.priorita&&Object.hasOwn(priorities,q.priorita)?{priority:q.priorita}:{}),...(list&&q.stato&&Object.hasOwn(states,q.stato)?{status:q.stato}:{}),...(list&&q.categoria&&(categories as readonly string[]).includes(q.categoria)?{category:q.categoria}:{}),...(list&&q.cerca?{title:{contains:q.cerca.slice(0,100),mode:"insensitive" as const}}:{})},include:{site:true},orderBy:{updatedAt:"desc"}});
  const active=all.filter(i=>!terminal.includes(i.status));
  const high=active.filter(i=>i.priority==="HIGH");
  const overdue=active.filter(i=>i.deadline<now);
  const attention=[...active].filter(i=>i.priority==="HIGH"||i.deadline<now).sort((a,b)=>Number(b.risk!=="NONE")-Number(a.risk!=="NONE")||+a.deadline-+b.deadline).slice(0,4);
  const stats=[{label:"Pratiche aperte",value:active.length,icon:ClipboardList,theme:"blue",note:"In gestione"},{label:"Priorità alta",value:high.length,icon:Flag,theme:"red",note:"Richiedono attenzione"},{label:"Aggiornamenti scaduti",value:overdue.length,icon:Timer,theme:"amber",note:"Da sollecitare"},{label:"Risoluzioni confermate",value:all.filter(i=>i.status==="CLOSED").length,icon:CircleCheck,theme:"green",note:"Pratiche chiuse"}];
  content=<><Header eyebrow={list?"Registro operativo":"Centro operativo"} title={list?"Segnalazioni":"Panoramica operativa"} subtitle={list?"Filtra e consulta le pratiche della sede.":"Pratiche aperte, priorità e prossime azioni della sede."}><Link className="button primary" href={link("nuova")}><Plus size={18}/> Nuova segnalazione</Link></Header>
  {!list&&<><div className="stats">{stats.map(s=><div className="panel stat" key={s.label}><div className={"stat-icon "+s.theme}><s.icon size={20}/></div><p>{s.label}</p><strong>{s.value}</strong><small>{s.note}</small></div>)}</div>
  <section className="panel focus"><div className="section-head"><div className="inline"><span className="stat-icon amber"><Activity size={17}/></span><h2>Richiede attenzione</h2></div><Link href={link("pratiche")} className="textlink">Tutte le segnalazioni <ChevronRight size={16}/></Link></div>
  <div className="attention">{attention.length?attention.map(i=><Link className="focus-row" href={"/?id="+i.id} key={i.id}><div><strong>{i.title}</strong><small>{i.action}</small></div><div className="inline">{i.deadline<now&&<span className="late">Scaduta</span>}<Badge priority={i.priority}/><ChevronRight size={17}/></div></Link>):<div className="empty">Nessuna pratica urgente o scaduta.</div>}</div></section></>}
  <section className="panel table-panel"><div className="section-head"><h2>{list?"Pratiche della sede":"Segnalazioni recenti"}</h2><span className="muted">{all.length} pratiche</span></div>
  {list&&<form className="filters"><input type="hidden" name="view" value="pratiche"/><input type="hidden" name="sede" value={site?.id||""}/><input name="cerca" aria-label="Cerca per titolo" placeholder="Cerca per titolo" defaultValue={q.cerca}/><select aria-label="Priorità" name="priorita" defaultValue={q.priorita}><option value="">Tutte le priorità</option>{Object.entries(priorities).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><select aria-label="Stato" name="stato" defaultValue={q.stato}><option value="">Tutti gli stati</option>{Object.entries(states).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select><select aria-label="Categoria" name="categoria" defaultValue={q.categoria}><option value="">Tutte le categorie</option>{categories.map(c=><option key={c}>{c}</option>)}</select><button className="button">Filtra</button></form>}
  <Table issues={list?all:all.slice(0,6)}/></section></>;
 }
 return <div className="shell">
  <aside className="sidebar"><Brand/><nav><p>OPERAZIONI</p>{nav(core)}{manager&&<><p>GESTIONE</p>{nav(management)}</>}</nav><div className="account"><span className="avatar">{user.name.split(" ").map(w=>w[0]).slice(0,2).join("")}</span><div><strong>{user.name}</strong><small>{manager?"Responsabile":"Collaboratore"}</small></div><form action={logout}><button className="iconbtn" title="Esci" aria-label="Esci"><LogOut size={17}/></button></form></div></aside>
  <div className="workspace"><div className="topbar"><div className="inline orgname"><Building2 size={17}/>{user.org.name}</div><div className="inline">{process.env.DEMO_MODE==="true"&&<span className="demo">Ambiente demo</span>}{!!sites.length&&<form method="get" className="site-switch"><input name="view" type="hidden" value={view}/><select aria-label="Sede" name="sede" defaultValue={site?.id}>{sites.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select><button className="button" aria-label="Cambia sede"><ChevronRight size={16}/></button></form>}<Link className="iconbtn" href={link("notifiche")} aria-label="Notifiche"><Bell size={19}/></Link></div></div>
  <main className="main">{q.errore&&<p className="alert">{q.errore}</p>}{q.ok&&<p className="success">Modifiche salvate.</p>}{content}</main></div>
 </div>;
}
