import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { claimPayments, gaPayment } from "../lib/paid-conversions.ts";
import { exportRow, offlineSql, reportSql } from "../lib/attribution-report.ts";
import { captureAttribution, readAttribution } from "../lib/ad-attribution.ts";

const db = new PGlite();
try {
 await db.exec(`
 SET TIME ZONE 'UTC';
 CREATE TABLE "Booking" ("customerEmail" text, "customerPhone" text, id text, status text, "paymentStatus" text, "deletedAt" timestamp, attribution jsonb,
 currency text, country text, "createdAt" timestamp DEFAULT now(), "requestedAt" timestamp DEFAULT now(),
 "adultCount" int, "childCount" int, "totalPriceCents" int);
 CREATE TABLE "BookingPayment" (id text, "bookingId" text, kind text, "amountCents" int, currency text,
 "recordedAt" timestamp DEFAULT now(), "receivedAt" timestamp DEFAULT now());
 CREATE TABLE "ContactTap" (id text,kind text,attribution jsonb,"createdAt" timestamp);
 CREATE TABLE "ClosureBooking" ("blockKey" text, notes text, source text, country text, "totalPriceCents" int,
 "receivedCents" int,"createdAt" timestamp DEFAULT now(),adults int,children int);
 CREATE TABLE "InventoryAllocation" ("blockKey" text,"bookingRoomId" text,active boolean);
 INSERT INTO "Booking" (id,status,"paymentStatus",currency,attribution,"totalPriceCents") VALUES
 ('a','CONFIRMED','PARTIALLY_PAID','USD','{"measurement":"paid-match-v1","gaClient":"1.2","last":{"gclid":"ABC","fbclid":"test","ts":123}}',50000),
 ('b','REQUESTED','PENDING','USD','{"measurement":"paid-match-v1","gaClient":"1.2"}',50000),
 ('c','CONFIRMED','PAID','USD',null,50000),
 ('d','CANCELLED','PAID','USD','{"measurement":"paid-match-v1","gaClient":"1.2"}',50000);
 INSERT INTO "BookingPayment" (id,"bookingId",kind,"amountCents",currency) VALUES
 ('1','a','RECEIPT',10000,'USD'),('2','a','RECEIPT',5000,'USD'),('3','a','REFUND',500,'USD'),
 ('4','b','RECEIPT',5000,'USD'),('5','c','RECEIPT',50000,'USD'),('6','d','RECEIPT',50000,'USD');
 INSERT INTO "ContactTap" VALUES ('HTH-ABCD12345678','email','{"last":{"utm_source":"newsletter"}}',now());
 INSERT INTO "ClosureBooking" ("blockKey",notes,"receivedCents") VALUES ('manual','Message HTH-ABCD12345678',100);
 INSERT INTO "InventoryAllocation" VALUES ('manual',null,true);`);
 await db.exec(readFileSync("prisma/migrations/20261220120000_paid_tracking/migration.sql","utf8"));
 const claim = async () => (await db.query(claimPayments,[["ga","meta"],"lease"])).rows;
 const jobs = await claim();
 assert.deepEqual(jobs.map(j=>j.destination).sort(),["ga","meta"]);
 assert.ok(jobs.every(j=>j.event==="purchase" && j.bookingId==="a"));
 assert.equal(gaPayment(jobs[0]).events[0].params.value,100);
 assert.equal((await claim()).length,0);
 await db.exec("UPDATE hathor_reporting.delivery SET sent=now()");
 assert.deepEqual((await claim()).map(j=>j.event).sort(),["balance_payment","refund"]);
 assert.equal((await claim()).length,0);
 const report = (await db.query(reportSql)).rows;
 assert.equal(report.find(r=>r.kind==="manual").source,"newsletter");
 assert.equal(report.find(r=>r.source==="Google Ads").collected,14500);
 assert.deepEqual((await db.query(offlineSql)).rows.map(r=>r.cents),[10000]);
 const row=exportRow({click:"=BAD",email:"test@example.com",phone:"+12025550123",id:"a",paid:new Date(),cents:10000,currency:"USD"});
 assert.match(row,/^,[0-9a-f]{64},[0-9a-f]{64},Hathor paid booking,/);
 assert.ok(!row.includes("example.com") && !row.includes("12025550123"));
 const map = new Map();
 globalThis.window = {location:{pathname:"/",hostname:"example.com",search:"?gclid=ABC"},navigator:{language:"en"},
 localStorage:{getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)}};
 globalThis.document = {referrer:""};
 captureAttribution();
 window.location.search="";
 document.referrer="https://search.example.org";
 captureAttribution();
 assert.equal(readAttribution().first.gclid,"ABC");
 assert.equal(readAttribution().campaign.gclid,"ABC");
 assert.equal(readAttribution().last.referrer,"search.example.org");
 console.log("Payment leases, consent, first receipt, balance, refund, reports, manual match, export and attribution passed.");
} finally { await db.close(); }
