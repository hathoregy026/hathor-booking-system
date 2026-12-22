import assert from "node:assert/strict";
import { chromium } from "playwright";
import { build } from "esbuild";

const bundle = await build({ stdin: { contents: `
  import {rememberBookingConversion,reportBookingConversion} from "./lib/booking-conversion";
  import {captureAttribution,readAttribution} from "./lib/ad-attribution";
  Object.assign(window,{rememberBookingConversion,reportBookingConversion,captureAttribution,readAttribution});`,
  resolveDir:process.cwd() }, bundle:true, write:false, platform:"browser" });
const browser = await chromium.launch({channel:"chrome",headless:true});
try {
 const page = await browser.newPage();
 const errors=[];
 page.on("pageerror", e=>errors.push(e.message));
 await page.route("**/*",route=>route.fulfill({ contentType:"text/html", body:"<html></html>" }));
 await page.goto("https://example.test/booking?gclid=DEMO&utm_campaign=UK");
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 const events = await page.evaluate(()=>{
   const calls=[];
   window.gtag=(...args)=>calls.push(args[1]);
   window.fbq=(...args)=>calls.push(args[1]);
   window.captureAttribution();
   window.rememberBookingConversion("demo",400000);
   history.replaceState(null,"","/booking/success?token=demo");
   window.captureAttribution();
   window.reportBookingConversion("demo");
   window.reportBookingConversion("demo");
   return [window.readAttribution().campaign.utm_campaign,...calls];
 });
 assert.deepEqual(events,["UK","Purchase","booking_request"]);
 for (const prefix of ["","/de","/it","/ru"]) {
   const tab=await browser.newPage();
   tab.on("pageerror", e=>errors.push(e.message));
   await tab.route("**/*",route=>route.fulfill({ contentType:"text/html", body:"<html></html>" }));
   await tab.goto("https://example.test"+prefix+"/cruises-list?gad_campaignid=4242&utm_term=dahabiya&utm_content=creative&email=PRIVATE");
   await tab.addScriptTag({content:bundle.outputFiles[0].text});
   const result=await tab.evaluate(prefix=>{
     for(const key of ["localStorage","sessionStorage"]) {
       Object.defineProperty(window,key,{get(){throw Error("Unavailable")}});
     }
     history.replaceState(null,"",prefix+"/cruises-list");
     window.captureAttribution();
     history.pushState(null,"",prefix+"/booking");
     const initial=window.readAttribution();
     history.replaceState(null,"",prefix+"/booking?utm_id=22&utm_campaign=second");
     const changed=window.readAttribution();
     const calls=[];
     window.gtag=(...args)=>calls.push(args);
     window.rememberBookingConversion("blocked",500000);
     const beforeRedirect=calls.length;
     history.pushState(null,"",prefix+"/booking/success?token=PRIVATE");
     window.reportBookingConversion("blocked");
     window.rememberBookingConversion("blocked",500000);
     return {initial,changed,calls,beforeRedirect};
   },prefix);
   assert.equal(result.initial.campaign.gad_campaignid,"4242");
   assert.equal(result.initial.campaign.utm_term,"dahabiya");
   assert.equal(result.changed.first.utm_content,"creative");
   assert.equal(result.changed.campaign.utm_id,"22");
   assert.equal(result.beforeRedirect,1);
   assert.equal(result.calls.length,1);
   assert.equal(result.calls[0][1],"booking_request");
   assert.ok(!JSON.stringify(result).includes("PRIVATE"));
   await tab.close();
 }
 await page.goto("https://example.test/booking");
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 assert.deepEqual(await page.evaluate(()=>{
   window.rememberBookingConversion("delayed",null);
   const calls=[];
   window.gtag=(_,name)=>calls.push(name);
   window.reportBookingConversion("other");
   window.reportBookingConversion("delayed");
   window.reportBookingConversion("delayed");
   window.reportBookingConversion("demo");
   return [window.readAttribution().campaign.utm_campaign,...calls];
 }),["UK","booking_request"]);
 assert.deepEqual(errors,[]);
 console.log("Chrome passed: campaign retained, request once, no unpaid Google purchases and legacy Meta unchanged.");
} finally { await browser.close(); }
