// The Energy meters panel against a fake Home Assistant: adding devices (one, several
// or no energy sensors), the sidebar grouped by area, the meter form, and the meter page.
// Run: node --test "tests/frontend/*.test.mjs"   (needs Playwright with Chromium)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const PANEL = readFileSync(new URL("../../custom_components/magnolia_energy/frontend/magnolia-energy-panel.js", import.meta.url), "utf8");
// Set SHOTS=<dir> to save screenshots.
const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive:true });

const E = (id, name, value, unit = "kWh") => ({ entity_id:id, state:String(value), attributes:{ friendly_name:name, unit_of_measurement:unit, device_class:"energy" } });
const STATES = {
  "sensor.fridge_energy": E("sensor.fridge_energy", "Fridge energy", 1234.5),
  "sensor.washer_energy": E("sensor.washer_energy", "Washer energy", 88.2),
  "sensor.washer_energy_total": E("sensor.washer_energy_total", "Washer total", 512),
  "sensor.circuit_7": E("sensor.circuit_7", "Circuit 7 energy", 9050, "Wh"),
  "sensor.grid": E("sensor.grid", "Grid import", 40210),
  "sensor.taken": { entity_id:"sensor.taken", state:"1", attributes:{} },
};
const STATE = {
  sources: [], time_zone:"America/Toronto",
  areas: [{ area_id:"kitchen", name:"Kitchen" }, { area_id:"laundry", name:"Laundry" }, { area_id:"basement", name:"Basement" }],
  devices: [
    { id:"d-fridge", name:"Fridge", area_id:"kitchen", model:"Plug", energy:["sensor.fridge_energy"] },
    { id:"d-washer", name:"Washer", area_id:"laundry", model:null, energy:["sensor.washer_energy", "sensor.washer_energy_total"] },
    { id:"d-heater", name:"Water heater", area_id:"basement", model:null, energy:[] },
  ],
  energy_entities: [
    { entity_id:"sensor.circuit_7", name:"Circuit 7 energy", unit:"Wh", device_id:null, area_id:"basement" },
    { entity_id:"sensor.fridge_energy", name:"Fridge energy", unit:"kWh", device_id:"d-fridge", area_id:"kitchen" },
    { entity_id:"sensor.grid", name:"Grid import", unit:"kWh", device_id:null, area_id:null },
    { entity_id:"sensor.washer_energy", name:"Washer energy", unit:"kWh", device_id:"d-washer", area_id:"laundry" },
    { entity_id:"sensor.washer_energy_total", name:"Washer total", unit:"kWh", device_id:"d-washer", area_id:"laundry" },
  ],
};

async function open({ narrow = false, width = 1100 } = {}) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport:{ width, height:900 }, deviceScaleFactor: SHOTS ? 2 : 1, timezoneId:"America/Toronto" });
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.setContent("<!DOCTYPE html><html><body style='margin:0'></body></html>");
  await page.addScriptTag({ content:PANEL });
  await page.evaluate(({ states, state, narrow }) => {
    // A fake backend that behaves like the integration's API.
    const db = JSON.parse(JSON.stringify(state));
    window.__calls = [];
    let n = 0;
    const fail = (status, message, field) => Promise.reject({ status_code:status, body:{ message, field } });
    const now = Date.now();
    const meterState = (m, src) => {
      const st = window.__hass.states[src.entity_id];
      const start = new Date(); start.setHours(0, 0, 0, 0);
      const end = new Date(start); end.setDate(end.getDate() + 1);
      let s = start, e = end;
      if (m.period === "monthly") {
        s = new Date(start); if (s.getDate() < m.reset_day) s.setMonth(s.getMonth() - 1); s.setDate(m.reset_day);
        e = new Date(s); e.setMonth(e.getMonth() + 1);
      }
      if (m.period === "custom") { s = new Date(start); s.setDate(s.getDate() - 2); e = new Date(s); e.setDate(e.getDate() + m.every_days); }
      return { entity_id:m.entity_id, state:"12.34", attributes:{ unit_of_measurement:st.attributes.unit_of_measurement, friendly_name:`${src.name} ${m.name}`,
        cycle_start:s.toISOString(), next_reset:e.toISOString(), last_cycle:40.5, period:m.period } };
    };
    const publish = () => {
      const states = { ...window.__hass.states };
      for (const s of db.sources) for (const m of s.meters) states[m.entity_id] = meterState(m, s);
      window.__hass = { ...window.__hass, states };
      document.querySelector("magnolia-energy-panel").hass = window.__hass;
    };
    const api = async (method, path, body) => {
      window.__calls.push({ method, path, body });
      const [route, query] = path.replace(/^magnolia_energy\//, "").split("?");
      if (method === "GET" && route === "state") return JSON.parse(JSON.stringify(db));
      if (method === "GET" && route === "cycle") {
        const q = new URLSearchParams(query);
        if (q.get("period") === "monthly" && Number(q.get("reset_day")) > 28) return fail(400, "bad", "reset_day");
        return { start:"2026-12-01T00:00:00-05:00", end:"2027-01-01T00:00:00-05:00" };
      }
      if (method === "POST" && route === "sources") {
        const dev = db.devices.find(d => d.id === body.device_id);
        const src = { id:`s${++n}`, device_id:body.device_id, entity_id:body.entity_id, meters:[],
          name: dev ? dev.name : db.energy_entities.find(e => e.entity_id === body.entity_id).name,
          area_id: dev ? dev.area_id : db.energy_entities.find(e => e.entity_id === body.entity_id).area_id };
        db.sources.push(src);
        return { source:src };
      }
      if (method === "POST" && route === "meters") {
        if (window.__hass.states[`sensor.${body.object_id}`]) return fail(400, "taken", "object_id");
        const src = db.sources.find(s => s.id === body.source_id);
        const m = { id:`m${++n}`, source_id:src.id, name:body.name, period:body.period, reset_day:body.reset_day,
          every_days:body.every_days, start_date:body.start_date, entity_id:`sensor.${body.object_id}` };
        src.meters.push(m); publish();
        return { meter:m };
      }
      const pm = route.match(/^meters\/(.+)$/);
      if (pm && method === "PATCH") {
        for (const s of db.sources) { const m = s.meters.find(x => x.id === pm[1]); if (m) {
          const old = m.entity_id; Object.assign(m, body, { entity_id:`sensor.${body.object_id}` });
          if (old !== m.entity_id) delete window.__hass.states[old];
          publish(); return { meter:m }; } }
      }
      if (pm && method === "DELETE") { for (const s of db.sources) s.meters = s.meters.filter(m => m.id !== pm[1]); return {}; }
      const ps = route.match(/^sources\/(.+)$/);
      if (ps && method === "DELETE") { db.sources = db.sources.filter(s => s.id !== ps[1]); return {}; }
      if (ps && method === "PATCH") { const s = db.sources.find(x => x.id === ps[1]); s.entity_id = body.entity_id; return { source:s }; }
      return fail(404, "not found");
    };
    const ws = async msg => {
      window.__calls.push({ ws:msg });
      const start = Date.parse(msg.start_time), step = msg.period === "hour" ? 3600000 : 86400000;
      const rows = [];
      for (let t = start, i = 0; t + step <= Date.now(); t += step, i++) rows.push({ start:t, end:t + step, change:1 + (i % 4) * 0.5 });
      return { [msg.statistic_ids[0]]: rows };
    };
    window.__hass = { states, themes:{}, language:"en", config:{ time_zone:"America/Toronto" }, callApi:api, callWS:ws };
    const el = document.createElement("magnolia-energy-panel");
    el.style.display = "block"; el.style.height = "900px";
    document.body.appendChild(el);
    el.narrow = narrow;
    el.hass = window.__hass;
  }, { states:STATES, state:STATE, narrow });
  await page.waitForTimeout(100);
  return { browser, page, errors };
}

const $ = (page, sel) => page.locator("magnolia-energy-panel").locator(sel);
const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path:`${SHOTS}/${name}.png` }); };

async function addDevice(page, deviceName, pickEntity) {
  await $(page, '[data-act="add"]').first().click();
  await $(page, "#aq").fill(deviceName);
  await $(page, `#addList [data-act="add-device"]`).filter({ hasText:deviceName }).click();
  if (pickEntity) await $(page, `[data-act="add-entity"][data-id="${pickEntity}"]`).click();
  await $(page, '[data-act="save-source"]').click();
  await page.waitForTimeout(50);
}

test("a device with one energy sensor is added with it, and shows in its area", async () => {
  const { browser, page, errors } = await open();
  try {
    await $(page, '[data-act="add"]').first().click();
    await $(page, `[data-act="add-device"][data-id="d-fridge"]`).click();
    assert.match(await $(page, ".info").first().innerText(), /one energy sensor.*Fridge energy/s);
    await shot(page, "add-device-one-sensor");
    await $(page, '[data-act="save-source"]').click();
    await page.waitForTimeout(50);
    const call = (await page.evaluate(() => window.__calls)).find(c => c.path === "magnolia_energy/sources");
    assert.deepEqual(call.body, { entity_id:"sensor.fridge_energy", device_id:"d-fridge" });
    assert.equal(await $(page, ".dtitle h2").innerText(), "Fridge");
    assert.equal(await $(page, "#railList .sect").innerText(), "KITCHEN");
    assert.match(await $(page, "#railList .dsub").first().innerText(), /No meters yet · 1,235 kWh/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("a device with several energy sensors asks which one; one with none offers all of them", async () => {
  const { browser, page, errors } = await open();
  try {
    await $(page, '[data-act="add"]').first().click();
    await $(page, `[data-act="add-device"][data-id="d-washer"]`).click();
    assert.equal(await $(page, '[data-act="save-source"]').isDisabled(), true);
    assert.equal(await $(page, '[data-act="add-entity"]').count(), 2);
    await $(page, '[data-act="add-entity"][data-id="sensor.washer_energy_total"]').click();
    assert.equal(await $(page, '[data-act="save-source"]').isDisabled(), false);

    await $(page, '[data-act="change-device"]').click();
    await $(page, `[data-act="add-device"][data-id="d-heater"]`).click();
    assert.match(await $(page, ".info.warn").innerText(), /Water heater has no energy sensor/);
    assert.equal(await $(page, '[data-act="save-source"]').isDisabled(), true);
    await $(page, "#eq").fill("circuit");
    assert.equal(await $(page, '#addList2 [data-act="add-entity"]').count(), 1);
    await shot(page, "add-device-no-sensor");
    await $(page, '[data-act="add-entity"][data-id="sensor.circuit_7"]').click();
    await $(page, '[data-act="save-source"]').click();
    await page.waitForTimeout(50);
    const call = (await page.evaluate(() => window.__calls)).filter(c => c.path === "magnolia_energy/sources").at(-1);
    assert.deepEqual(call.body, { entity_id:"sensor.circuit_7", device_id:"d-heater" });
    assert.equal(await $(page, "#railList .sect").innerText(), "BASEMENT");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("an energy sensor can be added on its own", async () => {
  const { browser, page, errors } = await open();
  try {
    await $(page, '[data-act="add"]').first().click();
    await $(page, '[data-act="add-mode"][data-mode="entity"]').click();
    await $(page, "#aq").fill("grid");
    await $(page, '[data-act="add-entity"][data-id="sensor.grid"]').click();
    await $(page, '[data-act="save-source"]').click();
    await page.waitForTimeout(50);
    assert.equal(await $(page, ".dtitle h2").innerText(), "Grid import");
    assert.equal(await $(page, "#railList .sect").innerText(), "NO AREA");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("the meter form: name, entity ID, monthly reset day up to the 28th, then the meter page", async () => {
  const { browser, page, errors } = await open();
  try {
    await addDevice(page, "Fridge");
    await $(page, '.dact [data-act="add-meter"]').click();
    // The entity ID follows the name until it is typed.
    await $(page, "#f-name").fill("This month");
    assert.equal(await $(page, "#f-oid").inputValue(), "fridge_this_month");
    assert.equal(await $(page, '[data-act="period"][data-period="monthly"]').getAttribute("aria-pressed"), "true");
    const days = await $(page, "#f-day option").allInnerTexts();
    assert.equal(days.length, 28);
    assert.equal(days.at(-1), "28th");
    await $(page, "#f-day").selectOption("15");
    await page.waitForTimeout(50);
    assert.match(await $(page, "#preview").innerText(), /Current cycle/);
    // A taken entity ID is refused before saving.
    await $(page, "#f-oid").fill("taken");
    assert.match(await $(page, "#oidErr").innerText(), /sensor\.taken is already used/);
    await $(page, "#f-oid").fill("Fridge Bill");
    assert.equal(await $(page, "#f-oid").inputValue(), "fridge_bill");
    await shot(page, "meter-form");
    await $(page, '[data-act="save-meter"]').click();
    await page.waitForTimeout(150);
    const call = (await page.evaluate(() => window.__calls)).find(c => c.path === "magnolia_energy/meters");
    assert.deepEqual(call.body, { name:"This month", object_id:"fridge_bill", period:"monthly", reset_day:15, source_id:"s1", backfill:true });

    // The meter page: total, cycle progress, tiles and the graph.
    assert.equal(await $(page, ".dtitle h2").innerText(), "This month");
    assert.match(await $(page, ".big").innerText(), /12\.34\s*kWh/);
    assert.match(await $(page, ".pline").innerText(), /Day \d+ of (28|29|30|31) · \d+% of the cycle/);
    assert.match(await $(page, ".pline").innerText(), /Resets .* at midnight · in \d+ days?/);
    assert.match(await $(page, ".tiles").innerText(), /Last cycle\s*40\.50\s*kWh/i);
    await page.waitForTimeout(150);
    const ws = (await page.evaluate(() => window.__calls)).find(c => c.ws);
    assert.equal(ws.ws.period, "day");
    assert.deepEqual(ws.ws.statistic_ids, ["sensor.fridge_energy"]);
    assert.ok(await $(page, "#chart .bar").count() > 0 || (await $(page, "#chart").innerText()).includes("Nothing recorded"));
    // The rail lists the meter under its device.
    assert.match(await $(page, "#railList .dev.mtr").innerText(), /This month\s*12\.34 kWh · Monthly/);
    await shot(page, "meter-page");
    await $(page, '[data-act="chart-view"][data-view="table"]').click();
    assert.ok(await $(page, "#chart table").count() === 1 || (await $(page, "#chart").innerText()).includes("Nothing recorded"));
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("custom and daily meters; editing renames the entity; deleting returns to the device", async () => {
  const { browser, page, errors } = await open();
  try {
    await addDevice(page, "Washer", "sensor.washer_energy");
    await $(page, '.dact [data-act="add-meter"]').click();
    await $(page, "#f-name").fill("Fortnight");
    await $(page, '[data-act="period"][data-period="custom"]').click();
    await $(page, "#f-days").fill("0");
    await $(page, '[data-act="save-meter"]').click();
    assert.match(await $(page, "#e-every_days").innerText(), /from 1 to 366/);
    await $(page, "#f-days").fill("14");
    await $(page, "#f-backfill").uncheck();
    await $(page, '[data-act="save-meter"]').click();
    await page.waitForTimeout(150);
    let call = (await page.evaluate(() => window.__calls)).filter(c => c.path === "magnolia_energy/meters").at(-1);
    assert.equal(call.body.period, "custom");
    assert.equal(call.body.every_days, 14);
    assert.match(call.body.start_date, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(call.body.backfill, false);
    assert.match(await $(page, ".pline").innerText(), /Day 3 of 14/);

    await $(page, '[data-act="edit-meter"]').click();
    assert.equal(await $(page, "#f-oid").inputValue(), "washer_fortnight");
    await $(page, "#f-name").fill("Two weeks");
    // An entity ID that was set is not changed by the name.
    assert.equal(await $(page, "#f-oid").inputValue(), "washer_fortnight");
    await $(page, "#f-oid").fill("washer_two_weeks");
    await $(page, '[data-act="period"][data-period="daily"]').click();
    await $(page, '[data-act="save-meter"]').click();
    await page.waitForTimeout(150);
    call = (await page.evaluate(() => window.__calls)).filter(c => c.method === "PATCH").at(-1);
    assert.deepEqual(call.body, { name:"Two weeks", object_id:"washer_two_weeks", period:"daily" });
    assert.match(await $(page, ".dtitle p").innerText(), /sensor\.washer_two_weeks/);
    assert.match(await $(page, ".pline").innerText(), /h of (23|24|25) h/);
    const ws = (await page.evaluate(() => window.__calls)).filter(c => c.ws).at(-1);
    assert.equal(ws.ws.period, "hour");

    await $(page, '[data-act="edit-meter"]').click();
    await $(page, '[data-act="ask-delete-meter"]').click();
    await $(page, '[data-act="delete-meter"]').click();
    await page.waitForTimeout(100);
    assert.equal(await $(page, ".dtitle h2").innerText(), "Washer");
    assert.match(await $(page, ".card.empty").innerText(), /No meters yet/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("the graph shows as a curve, bars or a table, and the choice is kept", async () => {
  const { browser, page, errors } = await open();
  try {
    await addDevice(page, "Fridge");
    await $(page, '.dact [data-act="add-meter"]').click();
    await $(page, "#f-name").fill("Today");
    await $(page, '[data-act="period"][data-period="daily"]').click();
    await $(page, '[data-act="save-meter"]').click();
    await page.waitForTimeout(200);
    const pressed = async () => (await $(page, '[data-act="chart-view"][aria-pressed="true"]').innerText()).trim();
    const hasData = await $(page, "#chart svg").count() > 0;
    // Bars by default.
    assert.equal(await pressed(), "Bars");
    assert.equal(await $(page, '.seg [data-act="chart-view"]').allInnerTexts().then(t => t.join("|")), "Graph|Bars|Table");
    if (hasData) assert.ok(await $(page, "#chart .bar").count() > 0);

    await $(page, '[data-act="chart-view"][data-view="curve"]').click();
    assert.equal(await pressed(), "Graph");
    if (hasData) {
      assert.equal(await $(page, "#chart .bar").count(), 0);
      assert.equal(await $(page, "#chart path.curve").count(), 1);
      assert.match(await $(page, "#chart path.curve").getAttribute("d"), /^M[\d.]+,[\d.]+(C|$)/);
      // Hovering a point shows its value.
      await $(page, "#chart .hit").first().hover();
      assert.match(await $(page, "#chart .tip").innerText(), /kWh|Nothing recorded/);
      assert.equal(await $(page, "#chart .dot.hl").count(), 1);
    }
    await shot(page, "meter-curve");

    await $(page, '[data-act="chart-view"][data-view="table"]').click();
    assert.ok(await $(page, "#chart table").count() === 1 || !hasData);

    // A new panel (the sidebar entry opened again) shows the graph the same way.
    await $(page, '[data-act="chart-view"][data-view="curve"]').click();
    await page.evaluate(() => {
      document.querySelector("magnolia-energy-panel").remove();
      const el = document.createElement("magnolia-energy-panel");
      el.style.display = "block"; el.style.height = "900px";
      document.body.appendChild(el);
      el.hass = window.__hass;
    });
    await page.waitForTimeout(150);
    await $(page, '#railList [data-act="meter"]').click();
    await page.waitForTimeout(150);
    assert.equal(await pressed(), "Graph");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("devices group by area in the sidebar; search; removing a device", async () => {
  const { browser, page, errors } = await open();
  try {
    await addDevice(page, "Fridge");
    await addDevice(page, "Washer", "sensor.washer_energy");
    await addDevice(page, "Water heater", "sensor.circuit_7");
    assert.deepEqual(await $(page, "#railList .sect").allInnerTexts(), ["BASEMENT", "KITCHEN", "LAUNDRY"]);
    await $(page, "#q").fill("wash");
    assert.deepEqual(await $(page, "#railList .dname").allInnerTexts(), ["Washer"]);
    await $(page, "#q").fill("");
    // An added device is not offered again.
    await $(page, '[data-act="add"]').first().click();
    assert.equal(await $(page, '[data-act="add-device"][data-id="d-fridge"]').isDisabled(), true);
    await $(page, '[data-act="cancel-add"]').click();
    await $(page, '#railList [data-act="source"]').filter({ hasText:"Washer" }).click();
    await $(page, '[data-act="ask-remove-source"]').click();
    await $(page, '[data-act="remove-source"]').click();
    await page.waitForTimeout(100);
    assert.deepEqual(await $(page, "#railList .sect").allInnerTexts(), ["BASEMENT", "KITCHEN"]);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("on a phone the list and the pages take turns, with a back button", async () => {
  const { browser, page, errors } = await open({ narrow:true, width:390 });
  try {
    assert.equal(await $(page, "#rail").isVisible(), true);
    assert.equal(await $(page, "#detail").isVisible(), false);
    await addDevice(page, "Fridge");
    assert.equal(await $(page, "#rail").isVisible(), false);
    await $(page, '[data-act="back"]').click();
    assert.equal(await $(page, "#rail").isVisible(), true);
    await shot(page, "phone-list");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("opened again, the panel shows what it loaded before at once and fetches only the graph's newest rows", async () => {
  const { browser, page, errors } = await open();
  try {
    await addDevice(page, "Fridge");
    await $(page, '.dact [data-act="add-meter"]').click();
    await $(page, "#f-name").fill("This month");
    await $(page, '[data-act="save-meter"]').click();
    await page.waitForTimeout(200);
    const first = (await page.evaluate(() => window.__calls)).filter(c => c.ws);
    assert.equal(first.length, 1);

    // The sidebar entry is opened again: Home Assistant builds a new panel. The
    // graph's cache is made stale and the state request is slow.
    const lastRow = await page.evaluate(() => {
      const old = document.querySelector("magnolia-energy-panel");
      const entry = Object.values(old.S.stats)[0];
      entry.at = 0;
      old.remove();
      window.__calls = [];
      const api = window.__hass.callApi;
      window.__hass = { ...window.__hass, callApi:(...a) => new Promise(r => setTimeout(r, 1000)).then(() => api(...a)) };
      const el = document.createElement("magnolia-energy-panel");
      el.style.display = "block"; el.style.height = "900px";
      document.body.appendChild(el);
      el.hass = window.__hass;
      return entry.rows.at(-1)?.start ?? null;
    });
    await page.waitForTimeout(50);
    assert.match(await $(page, "#railList").innerText(), /Fridge[\s\S]*This month/);
    await $(page, '#railList [data-act="meter"]').click();
    assert.equal(await $(page, ".dtitle h2").innerText(), "This month");
    await page.waitForTimeout(100);
    const ws = (await page.evaluate(() => window.__calls)).filter(c => c.ws);
    assert.equal(ws.length, 1);
    if (lastRow != null) {
      // Only from the last cached row on (a cycle with no rows yet fetches it whole).
      assert.equal(Date.parse(ws[0].ws.start_time), lastRow);
      assert.ok(Date.parse(ws[0].ws.start_time) > Date.parse(first[0].ws.start_time) || lastRow === Date.parse(first[0].ws.start_time));
      assert.ok(await $(page, "#chart .bar").count() > 0);
    }
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("entity IDs have a copy button that says Copied", async () => {
  const { browser, page, errors } = await open();
  try {
    await addDevice(page, "Fridge");
    // The device page: in the header and on the energy sensor row.
    assert.equal(await $(page, '[data-act="copy"][data-id="sensor.fridge_energy"]').count(), 2);
    // The test page is not a secure context, like Home Assistant over http, so this
    // takes the fallback path. Catch what it copies.
    await page.evaluate(() => document.addEventListener("copy", e => { window.__copied = document.activeElement?.value; }));
    await $(page, '.dtitle [data-act="copy"]').click();
    await page.waitForTimeout(50);
    assert.equal(await page.evaluate(() => window.__copied), "sensor.fridge_energy");
    assert.match(await $(page, '.dtitle [data-act="copy"]').innerText(), /Copied/);
    await shot(page, "copy-entity-id");
    await page.waitForTimeout(1600);
    assert.equal(await $(page, '.dtitle [data-act="copy"]').innerText(), "");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("rooms and devices fold in the sidebar without opening anything, and stay folded", async () => {
  const { browser, page, errors } = await open();
  try {
    await addDevice(page, "Fridge");
    for (const name of ["Today", "This month"]) {
      await $(page, '.dact [data-act="add-meter"]').click();
      await $(page, "#f-name").fill(name);
      if (name === "Today") await $(page, '[data-act="period"][data-period="daily"]').click();
      await $(page, '[data-act="save-meter"]').click();
      await page.waitForTimeout(150);
      await $(page, '#railList [data-act="source"]').filter({ hasText:"Fridge" }).click();
    }
    await addDevice(page, "Washer", "sensor.washer_energy");
    await $(page, '#railList [data-act="source"]').filter({ hasText:"Fridge" }).click();
    await shot(page, "sidebar-tree");
    const names = () => $(page, "#railList .dname").allInnerTexts();
    assert.deepEqual((await names()).sort(), ["Fridge", "This month", "Today", "Washer"]);
    const title = () => $(page, ".dtitle h2").innerText();

    // Folding a device hides its meters and stays on the same page.
    const devFold = $(page, '#railList .drow [data-act="fold"]');
    assert.equal(await devFold.getAttribute("aria-expanded"), "true");
    await devFold.click();
    assert.deepEqual(await names(), ["Fridge", "Washer"]);
    assert.equal(await title(), "Fridge");
    assert.equal(await $(page, '#railList .drow [data-act="fold"]').getAttribute("aria-expanded"), "false");
    // Washer has no meters: nothing to fold.
    assert.equal(await $(page, '#railList .drow').filter({ hasText:"Washer" }).locator('[data-act="fold"]').count(), 0);

    // Folding a room hides its devices.
    await $(page, '#railList .sect').filter({ hasText:"Laundry" }).click();
    assert.deepEqual(await names(), ["Fridge"]);
    assert.equal(await title(), "Fridge");
    await shot(page, "sidebar-folded");

    // A search shows every match, folded or not.
    await $(page, "#q").fill("o");
    assert.deepEqual((await names()).sort(), ["Fridge", "This month", "Today"]);
    await $(page, "#q").fill("");

    // Opened again, the panel keeps what was folded.
    await page.evaluate(() => {
      document.querySelector("magnolia-energy-panel").remove();
      const el = document.createElement("magnolia-energy-panel");
      el.style.display = "block"; el.style.height = "900px";
      document.body.appendChild(el);
      el.hass = window.__hass;
    });
    await page.waitForTimeout(150);
    assert.deepEqual(await names(), ["Fridge"]);
    await $(page, '#railList .sect').filter({ hasText:"Laundry" }).click();
    await $(page, '#railList .drow [data-act="fold"]').first().click();
    assert.deepEqual((await names()).sort(), ["Fridge", "This month", "Today", "Washer"]);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
