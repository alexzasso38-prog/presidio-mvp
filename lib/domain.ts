import { DateTime } from "luxon";
import { z } from "zod";

export class UserError extends Error {}

export const categories = ["Refrigerazione","Lavaggio e attrezzature","Idraulica e locali","Pulizie","Forniture incomplete o errate","Altro"] as const;
export const states: Record<string,string> = {
 NEW:"Nuova", ASSIGNED:"In attesa di accettazione", ACCEPTED:"Presa in carico", WORKING:"In lavorazione", APPROVAL:"In attesa di approvazione", SUPPLIER:"In attesa di ricambio o fornitore", RESOLVED:"Risoluzione dichiarata", CLOSED:"Chiusa", CANCELLED:"Annullata"
};
export const priorities: Record<string,string> = {HIGH:"Alta", MEDIUM:"Media", LOW:"Bassa"};
const label = z.string().trim().min(1).max(200);
export const settingsSchema = z.object({
 opening: z.string().max(200).default("09:00–23:00"), services: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).min(1).default(["12:30","19:30"]),
 primary: z.email(), backup: z.email(), acceptance: z.number().int().min(1).max(10080).default(30),
 update: z.number().int().min(1).max(10080).default(120), escalation: z.number().int().min(1).max(10080).default(60),
 approval: z.boolean().default(true), autoAlternate: z.boolean().default(false),
 highScore: z.number().int().min(1).max(12).default(5), nearMinutes: z.number().int().min(0).max(1440).default(120),
 equipment: z.array(z.object({name:label,category:z.enum(categories),essential:z.boolean(), brand:z.string().optional(), model:z.string().optional()})).max(100).default([]),
 contacts: z.array(z.object({name:label,category:z.enum(categories),email:z.email().optional(),alternate:z.boolean()})).max(100).default([]),
 procedures: z.string().max(5000).default(""),
 reportKinds: z.array(z.enum(["daily","weekly","monthly"])).default(["daily","weekly","monthly"]),
 recipients: z.array(z.email()).max(50).default([]),
 reportHour: z.number().int().min(0).max(23).default(9)
});
export type Settings = z.infer<typeof settingsSchema>;
export const inputSchema = z.object({
 siteId:label, title:label, description:z.string().max(5000), category:z.enum(categories),
 area:z.string().max(200), equipment:z.string().max(200), impact:z.enum(["NONE","PARTIAL","BLOCKED"]),
 alternative:z.enum(["yes","no"]), risk:z.enum(["NONE","UNCERTAIN","DECLARED"])
});
export type Input = z.infer<typeof inputSchema>;
export function classify(input: Input, settings: Settings, zone: string, now = new Date(), overdue = false) {
 if (input.risk !== "NONE") return {priority:"HIGH", rationale:input.risk === "DECLARED" ? "Rischio dichiarato. Avvisare subito il referente." : "Rischio incerto. Serve subito una verifica umana."};
 const reasons: string[] = [];
 let score = 0;
 const add = (points: number, reason: string) => { score += points; reasons.push(reason); };
 if (input.impact === "BLOCKED") add(3,"Servizio bloccato");
 if (input.impact === "PARTIAL") add(2,"Servizio parzialmente compromesso");
 if (input.impact !== "NONE" && settings.equipment.some(x=>x.name===input.equipment && x.essential)) add(2,"Attrezzatura essenziale coinvolta");
 if (input.alternative === "no" && input.impact !== "NONE") add(1,"Alternativa assente");
 const local = DateTime.fromJSDate(now,{zone});
 const minute = local.hour * 60 + local.minute;
 if (input.impact !== "NONE" && settings.services.some(t=> { const [h,m] = t.split(":").map(Number); return (h*60+m-minute+1440)%1440 <= settings.nearMinutes; })) add(1,"Prossimo servizio vicino");
 if (overdue) add(2,"Scadenza superata");
 return {priority:score >= settings.highScore ? "HIGH" : score >= 2 ? "MEDIUM" : "LOW", rationale:reasons.join(" · ") || "Nessun impatto sul servizio segnalato"};
}

export const transitions: Record<string,string[]> = {
 NEW:["ASSIGNED","CANCELLED"], ASSIGNED:["ACCEPTED","NEW","ASSIGNED","CANCELLED"], ACCEPTED:["WORKING","APPROVAL","SUPPLIER","RESOLVED","ASSIGNED","CANCELLED"],
 WORKING:["APPROVAL","SUPPLIER","RESOLVED","ASSIGNED","CANCELLED"], APPROVAL:["WORKING","ASSIGNED","CANCELLED"], SUPPLIER:["WORKING","APPROVAL","RESOLVED","ASSIGNED","CANCELLED"],
 RESOLVED:["CLOSED","NEW","CANCELLED"], CLOSED:["NEW"], CANCELLED:["NEW"]
};
export const nextAction: Record<string,string> = {
 NEW:"Verificare i dati e scegliere il referente", ASSIGNED:"Attendere risposta del tecnico", ACCEPTED:"Concordare la prossima azione", WORKING:"Richiedere aggiornamento sul lavoro", APPROVAL:"Il responsabile deve decidere sul preventivo", SUPPLIER:"Verificare l’avanzamento della fornitura", RESOLVED:"Il responsabile deve verificare l’esito", CLOSED:"Risoluzione confermata", CANCELLED:"Pratica annullata"
};
export const terminal = ["CLOSED","CANCELLED"];
export const addMinutes = (date: Date, count: number) => new Date(+date + count*60_000);
