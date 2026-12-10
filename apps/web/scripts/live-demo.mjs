#!/usr/bin/env node
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webDir = path.resolve(__dirname, "..");
const fixtureScript = path.join(webDir, "tests", "fixtures", "api-server.mjs");
const apiPort = process.env.DRIVECORE_DEMO_API_PORT || "4201";
const webPort = process.env.PORT || "3000";
const apiBaseUrl = `http://127.0.0.1:${apiPort}`;

const accounts = [
  ["System Administrator (Full Access · 2FA)", "sysadmin@drivecore.demo", "demo1234"],
  ["CEO (Executive & High-Exposure Approvals · 2FA)", "ceo@drivecore.demo", "demo1234"],
  ["General Manager (Discount/Commission/Disposal · 2FA)", "gm@drivecore.demo", "demo1234"],
  ["COO (Major Repair & Disposal Stage 2 · 2FA)", "coo@drivecore.demo", "demo1234"],
  ["Board Director (Disposal Stage 4 / Intl OEM · 2FA)", "board@drivecore.demo", "demo1234"],
  ["Finance Manager (AR/AP/GL/Commissions/Assets · 2FA)", "financemanager@drivecore.demo", "demo1234"],
  ["Credit Control Manager (KYC/Holds/Ageing · 2FA)", "creditcontrol@drivecore.demo", "demo1234"],
  ["Legal & Compliance (>15% & Custom Terms · 2FA)", "legal@drivecore.demo", "demo1234"],
  ["Internal Auditor (Read-Only All Modules · 2FA)", "auditor@drivecore.demo", "demo1234"],
  ["Operations Manager (Fleet/Rentals/Telematics)", "opsmanager@drivecore.demo", "demo1234"],
  ["Commercial Manager (<=5% Discounts & Quotes)", "commercial@drivecore.demo", "demo1234"],
  ["Business Accounts Manager (CRM Leads & Quotes)", "businessaccounts@drivecore.demo", "demo1234"],
  ["Maintenance Manager (CMMS/LOTO/RTS/Warranty)", "maintmanager@drivecore.demo", "demo1234"],
  ["Maintenance Planner (PM Schedules & Job Cards)", "planner@drivecore.demo", "demo1234"],
  ["Mechanic / Technician (Workshop Execution)", "mechanic@drivecore.demo", "demo1234"],
  ["HSE Officer (Safety, Medical & Inspections)", "hse@drivecore.demo", "demo1234"],
  ["Storekeeper (OEM Parts & Stock Movements)", "storekeeper@drivecore.demo", "demo1234"],
  ["HR / Admin Manager (Users & Driver Credentials)", "hradmin@drivecore.demo", "demo1234"],
  ["Driver — Cleared (Assigned Handovers/Returns)", "activedriver@drivecore.demo", "demo1234"],
  ["Driver — Expired Medical (HSE Gate UAT)", "kwaku.driver@drivecore.demo", "demo1234"],
];

console.log("\n======================================================================");
console.log("  DriveCore ERP/CMMS — Full Seeded Live Demo Workspace (M1–M20B)");
console.log("  Company : DriveCore Solutions Ghana Ltd (GHS)");
console.log("  Branches: Accra Airport HQ · Kumasi Branch");
console.log("======================================================================");
console.log(`  App URL : http://localhost:${webPort}/login (or http://127.0.0.1:${webPort}/login)`);
console.log(`  Demo API: ${apiBaseUrl} (in-memory seeded loopback, auto-reloads on edit)`);
console.log("----------------------------------------------------------------------");
console.log("  Demo Accounts (any password works, e.g. demo1234; 2FA code: 123456):");
for (const [label, email, pass] of accounts) {
  console.log(`    • ${email.padEnd(32)} (${pass}) — ${label}`);
}
console.log("======================================================================\n");

const apiProc = spawn(
  process.execPath,
  ["--watch", fixtureScript, "--seed=demo"],
  {
    cwd: webDir,
    env: {
      ...process.env,
      DRIVECORE_FIXTURE_PORT: apiPort,
    },
    stdio: "inherit",
  },
);

const nextCli = path.join(webDir, "node_modules", "next", "dist", "bin", "next");

const webProc = spawn(process.execPath, [nextCli, "dev", "-p", webPort], {
  cwd: webDir,
  env: {
    ...process.env,
    DRIVECORE_MODE: "live",
    DRIVECORE_API_ORIGIN: apiBaseUrl,
    DRIVECORE_APP_ORIGIN: `http://localhost:${webPort},http://127.0.0.1:${webPort}`,
    DRIVECORE_SESSION_COOKIE_NAME: "drivecore_test",
    DRIVECORE_API_TIMEOUT_MS: "15000",
  },
  stdio: "inherit",
});

function shutdown(code = 0) {
  if (!apiProc.killed) apiProc.kill();
  if (!webProc.killed) webProc.kill();
  process.exit(code);
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
apiProc.on("exit", (code) => {
  if (code && code !== 0) shutdown(code);
});
webProc.on("exit", (code) => shutdown(code ?? 0));
