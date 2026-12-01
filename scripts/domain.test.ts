import test from "node:test";
import assert from "node:assert/strict";
import {classify,settingsSchema,categories} from "../lib/domain";
import {metrics,period} from "../lib/reports";
import type {Issue,Event} from "@prisma/client";

const rules=settingsSchema.parse({primary:"one@example.test",backup:"two@example.test",services:["19:00"],equipment:[{name:"A",category:categories[0],essential:true}]});
const input={siteId:"site",title:"Test",description:"",category:categories[0],area:"",equipment:"A",impact:"PARTIAL",alternative:"yes",risk:"NONE"} as const;

test("il rischio incerto o dichiarato ha precedenza su soglia e impatto",()=>{
 for(const risk of ["DECLARED","UNCERTAIN"] as const) {
  const result=classify({...input,risk,impact:"NONE"},{...rules,highScore:12},"Europe/Rome");
  assert.equal(result.priority,"HIGH");
  assert.match(result.rationale,/Rischio/);
 }
});

test("l'orario locale e il superamento della scadenza concorrono alla priorità",()=>{
 const now=new Date("2026-07-14T16:30:00Z");
 assert.equal(classify(input,rules,"Europe/Rome",now).priority,"HIGH");
 assert.equal(classify(input,rules,"America/New_York",now).priority,"MEDIUM");
 assert.equal(classify(input,rules,"America/New_York",now,true).priority,"HIGH");
});

test("il giorno e la settimana rispettano mezzanotte locale e ora legale",()=>{
 const after=new Date("2026-03-30T00:30:00Z");
 assert.equal(period("daily","Europe/Rome",after).start.toISOString(),"2026-03-29T22:00:00.000Z");
 assert.equal(period("weekly","Europe/Rome",after).start.toISOString(),"2026-03-29T22:00:00.000Z");
 assert.equal(period("daily","America/New_York",after).start.toISOString(),"2026-03-29T04:00:00.000Z");
});

test("i KPI usano i denominatori osservati e mantengono assenti costi e fermo",()=>{
 const createdAt=new Date("2026-11-01T10:00:00Z");
 const acceptedAt=new Date("2026-11-01T10:15:00Z");
 const closedAt=new Date("2026-11-01T11:00:00Z");
 const entry={id:"test",title:"test",category:"Altro",equipment:"",status:"CLOSED",createdAt,acceptedAt,resolvedAt:closedAt,closedAt,quoteCents:null,approved:false,downtime:null,events:[{issueId:"test",kind:"acceptance-sla",detail:"ON_TIME",at:acceptedAt}]} as Issue & {events:Event[]};
 const m=metrics([entry],createdAt,closedAt);
 assert.deepEqual([m.opened,m.closed,m.accepted,m.averageAcceptance,m.averageResolution,m.onTime,m.deadlineObservations,m.missingEquipment],[1,1,1,15,60,1,1,1]);
 assert.equal(m.costsCents,null);
 assert.equal(m.downtimeMinutes,null);
});
