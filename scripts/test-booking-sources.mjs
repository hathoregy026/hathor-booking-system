/** Exercise the real guards, page, export, booking handler and SQL with isolated fake sessions and receipts. */
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { PGlite } from "@electric-sql/pglite";

const modules = {
  "next/headers": "export const cookies=async()=>({get:()=>({value:'fixture'})})",
  "next/navigation": "export function redirect(){throw Error('unauthorized')} export function notFound(){throw Error('missing')}",
  "next/server": "export const NextResponse=Response;export const after=fn=>globalThis.mock.after.push(fn)",
  "react": "export const cache=fn=>fn",
  "@/lib/admin-auth": "export const ADMIN_SESSION_COOKIE='fixture';export const getAdminIdentity=async()=>globalThis.mock.identity",
  "@/lib/booking-database": "export const bookingQuery=(sql,vals)=>globalThis.mock.query(sql,vals)",
  "@/lib/api": "export const handleRouteError=()=>new Response(null,{status:400})",
  "@/lib/meta-capi": "export const sendMetaServerEvent=async()=>{}",
  "@/lib/turnstile": "export const verifyTurnstile=async()=>{}",
  "@/lib/booking-engine": "export const submitBookingRequest=async p=>globalThis.mock.submit(p)",
  "@/lib/booking-access-token": "export const verifyBookingAccessToken=(_,token)=>token==='test-only'",
  "@/lib/public-api-security": "export const assertTrustedPublicJsonRequest=()=>{},enforceKeyedRateLimit=()=>{},enforcePublicRateLimit=()=>{},readPublicJsonBody=r=>r.json(),requireIdempotencyKey=()=>'fixture',PublicRequestError=Error",
  "@/lib/booking-guest-mail": "export const sendRequestEmails=async()=>{globalThis.mock.mail++}",
  "@/lib/admin-bookings-fetch": "export const fetchAdminBookingById=async()=>({paidCents:0}),fetchBookingDetailExtras=async()=>({schedule:[]})",
  "@/lib/booking-code": "export const paymentPlan=()=>[]",
  "@/components/admin/bookings/BookingDetailView": "export const BookingDetailView='detail'",
  "@/components/admin/AdminErrorBoundary": "export const AdminErrorBoundary='boundary'",
  "@/components/admin/AnalyticsDashboard": "export const AnalyticsDashboard='analytics'",
  "@/components/admin/BookingOutcomes": "export const BookingOutcomes='restricted'",
};
await build({
  stdin: { contents: [
    'export {GET} from "./app/api/admin/analytics/offline/route"',
    'export {POST} from "./app/api/bookings/confirm/route"',
    'export {default as dashboard} from "./app/admin/(panel)/analytics/page"',
    'export {default as details} from "./app/admin/(panel)/bookings/[id]/page"',
    'export {discoveryCopy,discoverySources} from "./lib/discovery-source"',
  ].join("\n"), resolveDir: process.cwd(), loader:"tsx" },
  bundle:true, outfile:".next/test-sources.cjs", platform:"node", packages:"external", format:"cjs", jsx:"automatic",
  plugins:[{name:"isolated-fixtures",setup(ctx) {
    ctx.onResolve({filter:/.*/}, args => Object.hasOwn(modules,args.path) ? {path:args.path,namespace:"test"} : null);
    ctx.onLoad({filter:/.*/,namespace:"test"}, ({path})=>({contents:modules[path]}));
  }}],
});
const { GET, POST, dashboard, details, discoveryCopy, discoverySources } =
  createRequire(import.meta.url)("../.next/test-sources.cjs");
for (const copy of Object.values(discoveryCopy)) assert.equal(copy.length, discoverySources.length + 2);
const db = new PGlite();
const mock = globalThis.mock = {
  identity: null, queries:0, mail:0, after:[], replay:false,
  async query(sql,args) {
    this.queries++;
    if (sql.includes("AS email")) return [];
    return (await db.query(sql,args)).rows;
  },
  submit(body) {
    for (const k of ["discovery","attribution","measurement"]) assert.ok(!(k in body));
    return {booking:{id:body.bookingId,status:"REQUESTED"},replay:this.replay};
  },
};
const payload = {
  bookingId:"demo", accessToken:"test-only", firstName:"Guest",lastName:"Example",
  country:"US", phone:"+12025550123", email:"test@example.invalid",paymentMethod:"BANK_TRANSFER",
  termsAccepted:true,passengers:[{fullName:"Guest Example",roomIndex:0,isChild:false}],
};
const origin="https://test.invalid";
const post = (body,ref="/booking")=>POST({
  nextUrl:new URL(origin+"/api/bookings/confirm"),headers:new Headers({referer:new URL(ref,origin).href}),
  cookies:{get:()=>({value:"GA1.1.123.456"})},json:async()=>({...payload,...body}),
});
const read = async id => (await db.query('SELECT attribution FROM "Booking" WHERE id=$1',[id])).rows[0].attribution;
try {
  await db.exec('CREATE TABLE "Booking" (id text PRIMARY KEY, "requestedAt" timestamp DEFAULT now(), "deletedAt" timestamp, attribution jsonb)');
  for (const id of ["demo","direct","fallback","empty"]) await db.query('INSERT INTO "Booking" (id) VALUES ($1)',[id]);
  const ts=Date.now();
  assert.equal((await post({accessToken:"wrong"})).status,400);
  assert.equal(mock.queries,0);
  assert.equal((await post({discovery:"google",attribution:{measurement:"forged",gaClient:"forged",
    first:{ts,gclid:"private-demo",utm_term:"dahabiya",utm_content:"<bad>",landing:"/cruises-list"},
    last:{ts,referrer:"travel.example",landing:"/booking"}}})).status,200);
  const a=await read("demo");
  assert.equal(a.discovery,"google");
  assert.equal(a.campaign.gclid,"private-demo");
  assert.equal(a.campaign.utm_content,undefined);
  assert.ok(!a.measurement && !a.gaClient);
  mock.replay=true;
  await post({measurement:true,discovery:"social"});
  assert.deepEqual(await read("demo"),a);
  assert.equal(mock.mail,1);
  mock.replay=false;
  await post({bookingId:"fallback",measurement:true},"/it/booking?gad_campaignid=4242&utm_content=10&email=private");
  const b=await read("fallback");
  assert.equal(b.gaClient,"123.456");
  assert.equal(b.campaign.gad_campaignid,"4242");
  assert.ok(!JSON.stringify(b).includes("private"));
  await post({bookingId:"direct",discovery:"recommendation"});
  const direct=await read("direct");
  assert.equal(direct.first.landing,"/booking");
  assert.ok(!direct.campaign);
  assert.equal(direct.discovery,"recommendation");
  await post({bookingId:"empty",discovery:"<bad>"},"https://outside.invalid/booking?gclid=invalid");
  assert.deepEqual(Object.keys(await read("empty")),["recordedAt"]);
  const allowed="owner@example.invalid";
  process.env.HATHOR_OUTCOMES_EMAIL=allowed;
  for (const [email,isOwner,status] of [[null,false,401],["staff@example.invalid",false,403],
      ["other@example.invalid",true,403],[allowed,false,403],[allowed.toUpperCase(),true,200],[allowed+"x",true,403]]) {
    mock.identity=email?{email,isOwner,permissions:["analytics.view","bookings.view"]}:null;
    mock.queries=0;
    const response=await GET();
    assert.equal(response.status,status);
    assert.match(response.headers.get("cache-control"),/no-store/);
    if (!email) { await assert.rejects(dashboard()); continue; }
    const panel=(await dashboard()).props.children;
    assert.equal(panel[1].type,"analytics");
    assert.equal(panel[0]?.type==="restricted",status===200);
    const detail=await details({params:Promise.resolve({id:"demo"})});
    assert.equal(!!detail.props.source,status===200);
    if(status===200) {
      assert.match(detail.props.source.observed,/Google Ads click/);
      assert.equal(detail.props.source.reported,"Google search");
      assert.ok(!JSON.stringify(detail.props.source).includes("private-demo"));
    } else assert.equal(mock.queries,0);
  }
  mock.identity={email:allowed,isOwner:true,permissions:[]};
  delete process.env.HATHOR_OUTCOMES_EMAIL;
  assert.equal((await GET()).status,403);
  console.log("Passed booking confirmation, replay, fallback, consent, four locales, report access, detail data and direct CSV guard.");
} finally { await db.close(); }
