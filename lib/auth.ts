import { db } from "./db";
import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import { redirect } from "next/navigation";
import { createHash } from "node:crypto";

export const digest = (value:string) => createHash("sha256").update(value).digest("hex");
function secret() {
 const value = process.env.SESSION_SECRET;
 if (!value || value.length < 32) throw new Error("SESSION_SECRET deve contenere almeno 32 caratteri.");
 return new TextEncoder().encode(value);
}
export async function begin(id:string) {
 const value = await new SignJWT({}).setProtectedHeader({alg:"HS256"}).setSubject(id).setAudience("presidio").setIssuedAt().setExpirationTime("8h").sign(secret());
 (await cookies()).set("presidio",value,{httpOnly:true,sameSite:"lax",secure:process.env.DEMO_MODE!=="true"||process.env.HOSTED_DEMO==="true",path:"/",maxAge:28800});
}
export async function current() {
 const value = (await cookies()).get("presidio")?.value;
 if (!value) return null;
 const token = await jwtVerify(value,secret(),{audience:"presidio",algorithms:["HS256"]}).catch(()=>null);
 if (!token?.payload.sub) return null;
 return db.user.findUnique({where:{id:token.payload.sub},select:{id:true,orgId:true,email:true,name:true,role:true,org:{select:{name:true}}}});
}
export async function requireUser() {
 const user = await current();
 if (!user) redirect("/");
 return user;
}
export async function rate(key:string, max:number, seconds:number) {
 const bucket = Math.floor(Date.now()/(seconds*1000));
 const record = await db.rate.upsert({where:{key:`${key}:${bucket}`},create:{key:`${key}:${bucket}`,expires:new Date((bucket+1)*seconds*1000)},update:{count:{increment:1}}});
 return record.count <= max;
}
