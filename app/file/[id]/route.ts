import {db} from "../../../lib/db";
import {current,rate,digest} from "../../../lib/auth";
import {activeLink,issueScope} from "../../../lib/issues";
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}) {
 const {id}=await params;
 const access=new URL(request.url).searchParams.get("access");
 const user=access?null:await current();
 const link=access&&/^[a-f0-9]{64}$/.test(access)&&await rate("file:"+digest(access),120,300)?await activeLink(access):null;
 if(!user&&!link)return new Response(null,{status:404});
 const file=await db.file.findFirst({where:{id,...(link?{issueId:link.issueId}:{issue:issueScope(user!)})}});
 if(!file)return new Response(null,{status:404});
 return new Response(new Uint8Array(file.data),{headers:{"Content-Type":file.mime,"X-Content-Type-Options":"nosniff","Cache-Control":"private, no-store","Content-Disposition":"attachment; filename*=UTF-8''"+encodeURIComponent(file.name).replace(/['()*]/g,c=>"%"+c.charCodeAt(0).toString(16))}});
}
