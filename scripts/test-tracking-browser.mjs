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
 assert.deepEqual(errors,[]);
 console.log("Chrome passed: campaign retained, request once, no unpaid Google purchases and legacy Meta unchanged.");
} finally { await browser.close(); }
