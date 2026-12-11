// Backlog replay: v3 vs v4 on a state export with synthetic grades.
// Usage: node tools/recommendation-backlog-replay.js <state.json> <start YYYY-MM-DD> <days> <repsPerDay> <v3|v4>
// Env: RG = repair green rate (default 0.5), SHOW=1 prints the first picks.
const fs=require("fs");const root=require("path").resolve(__dirname,"..");
const engine=require(root+"/recommendation-engine.js");const S=require(root+"/state-v5.js");
const kinds=require(root+"/data/problem-kinds.js");
const {loadStudyCatalog}=require(root+"/study-catalog.js");const {problemSlug}=require(root+"/catalog-memberships.js");
const catalog=loadStudyCatalog();
const raw=JSON.parse(fs.readFileSync(process.argv[2],"utf8"));
const start=process.argv[3], days=+process.argv[4], perDay=+process.argv[5], which=process.argv[6];
const rec= which==="v4"?engine.recommendNextRepV4:engine.recommendNextRepV3;
const state=S.migrateStateToV5(raw.state||raw,{catalog});
const add=(d,n)=>{const x=new Date(d+"T12:00:00Z");x.setUTCDate(x.getUTCDate()+n);return x.toISOString().slice(0,10)};
const diff=(a,b)=>Math.round((new Date(b+"T12:00:00Z")-new Date(a+"T12:00:00Z"))/864e5);
const slugOf=p=>(catalog.match(p)?.slug)||problemSlug(p);
function snap(today){let dDrill=[],dRep=[],dOther=[];const topicLast=new Map();
 for(const p of state.problems){const h=(p.reviewHistory||[]).filter(e=>["red","yellow","green"].includes(e.grade)&&e.date<=today).sort((a,b)=>a.date<b.date?-1:1);if(!h.length)continue;
  const pl=catalog.match(p);const t=pl?.topic||p.topic;topicLast.set(t,h.at(-1).date>(topicLast.get(t)||"")?h.at(-1).date:topicLast.get(t));
  const last=h.at(-1);if(!p.nextReview||p.nextReview>today)continue;const od=diff(p.nextReview,today);
  const struggled=h.some(e=>e.grade!=="green");const missN=h.filter(e=>e.grade!=="green").length;const redo=!last.blocker||["implementation","syntax-api","edge-cases","explanation","unknown"].includes(last.blocker)||missN>=2||kinds.kindFor(slugOf(p))==="drill";if(last.grade!=="green"){if(which!=="v4"||redo)dRep.push(od);}else if(kinds.kindFor(slugOf(p))==="drill"&&(which!=="v4"||struggled))dDrill.push(od);else dOther.push(od);}
 if(which==="v4"){let dLong=[];dRep=[];for(const p of state.problems){const k=kinds.kindFor(slugOf(p));if(k==="drill")continue;const sc=engine.v4ProblemSchedule(p,today,{launchDate:start});if(!sc||sc.dueDate>today)continue;const od=diff(sc.dueDate,today);(sc.lane==="long"?dLong:dRep).push(od);}
  return {dDrill:dDrill.length,maxDrill:Math.max(0,...dDrill),dRep:dRep.length,maxRep:Math.max(0,...dRep),dLong:dLong.length,maxLong:Math.max(0,...dLong),topics:topicLast.size};}
 const stale=[...topicLast.values()].filter(d=>diff(d,today)>14).length;
 return {dDrill:dDrill.length,maxDrill:Math.max(0,...dDrill),dRep:dRep.length,maxRep:Math.max(0,...dRep),dOtherGreen:dOther.length,topics:topicLast.size,staleTopics14d:stale};}
let i=0;const lanes={},diffs={},titles=new Set();let fresh=0,freshGreen=0;
const rows=[];
for(let d=0;d<days;d++){const today=add(start,d);
 for(let k=0;k<perDay;k++){const now=`${today}T${String(12+k*3).padStart(2,"0")}:00:00.000Z`;
  const r=rec({today,now,state,catalog:catalog.catalog,studyListScope:"auto",v4LaunchDate:start});if(!r.public)break;
  const lane=r.private.v4Lane||r.private.lane;lanes[lane]=(lanes[lane]||0)+1;if(d>=days/2)(global.l2=global.l2||{})[lane]=((global.l2||{})[lane]||0)+1;diffs[r.public.difficulty]=(diffs[r.public.difficulty]||0)+1;titles.add(r.public.title);
  i++;const u=((i*2654435761)%1000)/1000;const isFresh=["fresh","learn","transfer"].includes(lane);
  const g= lane==="repair"?(u<(+process.env.RG||0.5)?"green":u<0.8?"yellow":"red"): (lane==="retention"||lane==="drill"||lane==="long")?(u<0.85?"green":"yellow"):(u<0.6?"green":u<0.85?"yellow":"red");
  if(isFresh){fresh++;if(g==="green")freshGreen++;}
  if(rows.length<16)rows.push(`${today} ${lane} ${r.public.difficulty} ${r.public.title} -> ${g}`);
  let p=state.problems.find(x=>x.id===r.public.problemId||slugOf(x)===slugOf(r.public));
  if(!p){const pl=catalog.match(r.public);p={id:String(r.public.problemId),title:r.public.title,titleSlug:pl?.slug||problemSlug(r.public),url:r.public.url||"",topic:pl?.topic||"",difficulty:r.public.difficulty,patternId:pl?.patternId||"",stage:0,nextReview:"",completionCount:0,reviewHistory:[],listMemberships:pl?.listMemberships||[]};state.problems.push(p);}
  const sq=g==="green"?"expected":g==="yellow"?"suboptimal":"not-applicable";
  const t=S.getGradeTransition(g,Number(p.stage)||0,today,p.nextReview,{solutionQuality:sq});
  p.reviewHistory.push({id:"sim"+i,date:today,occurredAt:now,createdAt:now,grade:g,taskType:r.private.taskType,attemptType:"review",assistance:g==="yellow"?"hint":"none",blocker:g==="green"?null:(((i*40503)%100)<50?"wrong-approach":((i*40503)%100)<85?"implementation":"time"),solutionQuality:sq,nextReview:t.nextReview,elapsedMinutes:20});
  p.stage=t.newStage;p.nextReview=t.nextReview;p.lastGrade=g;p.lastReviewedAt=today;}
 if((d+1)%14===0)console.log("day",d+1,JSON.stringify(snap(add(start,d+1))));
}
console.log("lanes",JSON.stringify(lanes),"difficulty",JSON.stringify(diffs),"uniqueTitles",titles.size,"of",i,"freshGreenRate",(freshGreen/fresh).toFixed(2));
console.log("second half lanes",JSON.stringify(global.l2));
if(process.env.SHOW)console.log(rows.join("\n"));
