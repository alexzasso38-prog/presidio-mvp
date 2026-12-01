import { DateTime } from "luxon";
import type { Issue, Event } from "@prisma/client";
import { db } from "./db";
import { terminal } from "./domain";

export const reportNames:Record<string,string> = {daily:"Giornaliero",weekly:"Settimanale",monthly:"Mensile"};
export function period(kind:string,zone:string,now=new Date()) {
 const local=DateTime.fromJSDate(now,{zone});
 const start=local.startOf(kind==="monthly"?"month":kind==="weekly"?"week":"day");
 return {start:start.toJSDate(),end:local.toJSDate(),label:start.toFormat("dd/MM/yyyy"),zone};
}
export function metrics(issues:(Issue & {events:Event[]})[], start:Date,end:Date) {
 const within=(t:Date|null) => t!==null && t>=start && t<=end;
 const opened=issues.filter(i=>within(i.createdAt));
 const closed=issues.filter(i=>within(i.closedAt));
 const accepted=issues.filter(i=>within(i.acceptedAt));
 const resolved=issues.filter(i=>within(i.resolvedAt));
 const active=issues.filter(i=>!terminal.includes(i.status));
 const average=(items:Issue[],key:"acceptedAt"|"resolvedAt")=>items.length?Math.round(items.reduce((sum,i)=>sum+(+i[key]!-+i.createdAt)/60000,0)/items.length):null;
 const counts=(key:"category"|"equipment")=>Object.fromEntries([...new Set(opened.map(i=>i[key]).filter(Boolean))].map(k=>[k,opened.filter(i=>i[key]===k).length]));
 const tracking=issues.flatMap(i=>i.events.filter(e=>within(e.at)&&e.kind==="acceptance-sla"));
 const onTime=tracking.filter(e=>e.detail==="ON_TIME").length;
 const costs=issues.filter(i=>i.approved&&i.quoteCents!==null&&i.events.some(e=>e.kind==="approve"&&within(e.at)));
 const downtime=issues.filter(i=>i.downtime!==null&&i.events.some(e=>e.kind==="downtime"&&within(e.at)));
 const categories=counts("category");
 return {opened:opened.length,closed:closed.length,accepted:accepted.length,resolved:resolved.length,averageAcceptance:average(accepted,"acceptedAt"),averageResolution:average(resolved,"resolvedAt"),deadlineObservations:tracking.length,onTime,
 reopened:issues.filter(i=>i.events.some(e=>(e.kind==="reopened"||(e.kind==="NEW"&&e.detail.startsWith("CLOSED →")))&&within(e.at))).length,categories,equipment:counts("equipment"),missingEquipment:opened.filter(i=>!i.equipment).length,
 recurring:Object.entries(categories).filter(([,n])=>n>1).map(([name])=>name),costsCents:costs.length?costs.reduce((sum,i)=>sum+i.quoteCents!,0):null,costCount:costs.length,
 downtimeMinutes:downtime.length?downtime.reduce((sum,i)=>sum+i.downtime!,0):null,downtimeCount:downtime.length,
 attention:active.filter(i=>i.priority==="HIGH"||i.deadline<end||!i.acceptedAt).map(i=>({id:i.id,title:i.title,high:i.priority==="HIGH",overdue:i.deadline<end,unaccepted:!i.acceptedAt,action:i.action}))};
}
export async function makeReport(orgId:string,siteId:string,kind:string,zone:string,now=new Date()) {
 const p=period(kind,zone,now);
 const issues=await db.issue.findMany({where:{orgId,siteId},include:{events:true}});
 return {...p,start:p.start.toISOString(),end:p.end.toISOString(),...metrics(issues,p.start,p.end)};
}
export type ReportData = Awaited<ReturnType<typeof makeReport>>;
