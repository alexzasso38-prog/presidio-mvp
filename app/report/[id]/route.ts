import {db} from "../../../lib/db";
import {current} from "../../../lib/auth";
import {makeReport,reportNames,type ReportData} from "../../../lib/reports";
function cell(value:unknown) {
 const text=typeof value==="object"?JSON.stringify(value):String(value??"");
 return '"'+(/^[=+\-@\t\r]/.test(text)?"'":"")+text.replaceAll('"','""')+'"';
}
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}) {
 const {id}=await params;
 const user=await current();
 if(user?.role!=="MANAGER")return new Response(null,{status:404});
 const site=await db.site.findFirst({where:{id,orgId:user.orgId}});
 if(!site)return new Response(null,{status:404});
 const query=new URL(request.url).searchParams;
 const kind=query.get("kind")||"daily";
 if(!Object.hasOwn(reportNames,kind))return new Response(null,{status:404});
 const key=query.get("snapshot");
 const snapshot=key?await db.report.findFirst({where:{key,kind,siteId:id,orgId:user.orgId}}):null;
 if(key&&!snapshot)return new Response(null,{status:404});
 const data=snapshot?snapshot.data as unknown as ReportData:await makeReport(user.orgId,site.id,kind,site.zone);
 const rows=[["Indicatore","Valore"],["Sede",site.name],...Object.entries(data).filter(([k])=>k!=="attention"),[],["Pratica","Priorità alta","Scaduta","Senza presa in carico","Prossima azione"],...data.attention.map(i=>[i.title,i.high,i.overdue,i.unaccepted,i.action])];
 return new Response("\uFEFF"+rows.map(row=>row.map(cell).join(";")).join("\r\n"),{headers:{"Content-Type":"text/csv; charset=utf-8","Cache-Control":"private, no-store","Content-Disposition":`attachment; filename="presidio-${kind}.csv"`}});
}
