// The Energy meters panel on a blank page, against a fake Home Assistant that behaves
// like the integration's API. Used by the panel tests and scripts/readme_screenshots.mjs.
import { readFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const PANEL = readFileSync(new URL("../../custom_components/magnolia_energy/frontend/magnolia-energy-panel.js", import.meta.url), "utf8");
// Set SHOTS=<dir> to save the tests' screenshots.
export const SHOTS = process.env.SHOTS;
if (SHOTS) mkdirSync(SHOTS, { recursive:true });

// Home Assistant's default dark theme, as it sets it on the page.
const DARK_THEME = {
  "--primary-color":"#03a9f4", "--text-primary-color":"#ffffff",
  "--primary-background-color":"#111111", "--secondary-background-color":"#282828",
  "--card-background-color":"#1c1c1c", "--primary-text-color":"#e1e1e1",
  "--secondary-text-color":"#9b9b9b", "--divider-color":"rgba(225, 225, 225, .12)",
  "--error-color":"#db4437", "--warning-color":"#ffa600",
};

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
  sources: [], time_zone:"America/Toronto", settings:{ accent_color:null, reading_day:null, weekend_bars:true },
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

// The panel on a blank page with a fake Home Assistant behind it.
// dark: Home Assistant's dark theme. values: meter entity ID -> its state (default 12.34);
// lastCycles: meter entity ID -> its last cycle (default 40.5).
// change: (row index, step in ms, entity ID, start, end) -> the energy in that row of the recorded
// statistics; with it, the day still going on has a row too, up to now.
// now: the time it is for the panel and the fake Home Assistant (default: the real time). Custom
// cycles are then counted from their start date; otherwise they started two days ago.
// sensors: energy sensors to add, as { entity_id, name, value, area_id }.
export async function open({ settings, narrow = false, width = 1100, height = 900, scale, dark = false, values = {}, lastCycles = {}, change, now, sensors = [] } = {}) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport:{ width, height }, deviceScaleFactor: scale ?? (SHOTS ? 2 : 1), timezoneId:"America/Toronto",
    colorScheme: dark ? "dark" : "light" });
  if (now) await page.clock.setFixedTime(now);
  const errors = [];
  page.on("pageerror", e => errors.push(e.message));
  const theme = dark ? Object.entries(DARK_THEME).map(([k, v]) => `${k}:${v}`).join(";") : "";
  await page.setContent(`<!DOCTYPE html><html style="${theme}"><body style='margin:0'></body></html>`);
  await page.addScriptTag({ content:PANEL });
  await page.evaluate(({ settings, states, state, narrow, height, dark, values, lastCycles, change, sensors, fixed }) => {
    const changeAt = change ? new Function(`return (${change})`)() : i => 1 + (i % 4) * 0.5;
    // A fake backend that behaves like the integration's API.
    const db = JSON.parse(JSON.stringify(state));
    if (settings) Object.assign(db.settings, settings);
    for (const { entity_id, name, value, area_id = null } of sensors) {
      db.energy_entities.push({ entity_id, name, unit:"kWh", device_id:null, area_id });
      states[entity_id] = { entity_id, state:String(value), attributes:{ friendly_name:name, unit_of_measurement:"kWh", device_class:"energy" } };
    }
    window.__calls = [];
    let n = 0;
    const fail = (status, message, field) => Promise.reject({ status_code:status, body:{ message, field } });
    const now = Date.now();
    // The custom cycle that holds today, counted from its start date.
    const customCycle = (from, months, days) => {
      const [y, mo, d] = from.split("-").map(Number);
      const at = k => months ? new Date(y, mo - 1 + k * months, d) : new Date(y, mo - 1, d + k * days);
      let k = 0;
      while (at(k + 1) <= new Date()) k++;
      while (at(k) > new Date()) k--;
      return [at(k), at(k + 1)];
    };
    const meterState = (m, src) => {
      const st = window.__hass.states[src.entity_id];
      const start = new Date(); start.setHours(0, 0, 0, 0);
      const end = new Date(start); end.setDate(end.getDate() + 1);
      let s = start, e = end;
      if (m.period === "monthly") {
        s = new Date(start); if (s.getDate() < m.reset_day) s.setMonth(s.getMonth() - 1); s.setDate(m.reset_day);
        e = new Date(s); e.setMonth(e.getMonth() + 1);
      }
      if (m.period === "custom") {
        if (fixed) [s, e] = customCycle(m.start_date, m.every_months, m.every_days);
        else { s = new Date(start); s.setDate(s.getDate() - 2); e = new Date(s); if (m.every_months) e.setMonth(e.getMonth() + m.every_months); else e.setDate(e.getDate() + m.every_days); }
      }
      return { entity_id:m.entity_id, state:values[m.entity_id] ?? "12.34", attributes:{ unit_of_measurement:st.attributes.unit_of_measurement, friendly_name:`${src.name} ${m.name}`,
        cycle_start:s.toISOString(), next_reset:e.toISOString(), last_cycle:lastCycles[m.entity_id] ?? 40.5, period:m.period } };
    };
    const publish = () => {
      const states = { ...window.__hass.states };
      for (const s of db.sources) for (const m of s.meters) states[m.entity_id] = meterState(m, s);
      window.__hass = { ...window.__hass, states };
      document.querySelector("magnolia-energy-panel").hass = window.__hass;
    };
    // Like the integration's default_meter_object_id: me_{type}_{room}_{device}, numbered when taken.
    const slug = v => String(v || "").normalize("NFKD").replace(/[^\x00-\x7f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "");
    const defaultOid = (src, period, own, isTaken) => {
      const room = slug(db.areas.find(a => a.area_id === src.area_id)?.name);
      let dev = slug(src.name);
      if (room && dev.startsWith(room + "_")) dev = dev.slice(room.length + 1);
      if (room && dev === room) dev = "";
      const base = ["me", `energy_${period}`, room, dev].filter(Boolean).join("_");
      const taken = id => isTaken ? isTaken(`sensor.${id}`) : `sensor.${id}` !== own && !!window.__hass.states[`sensor.${id}`];
      let id = base, k = 2;
      while (taken(id)) id = `${base}_${k++}`;
      return id;
    };
    const api = async (method, path, body) => {
      window.__calls.push({ method, path, body });
      const [route, query] = path.replace(/^magnolia_energy\//, "").split("?");
      if (method === "GET" && route === "state") {
        // window.__stateDelay (ms): a slow Home Assistant answering the full state.
        if (window.__stateDelay) await new Promise(r => setTimeout(r, window.__stateDelay));
        return JSON.parse(JSON.stringify(db));
      }
      if (method === "GET" && route === "cycle") {
        const q = new URLSearchParams(query);
        if (q.get("period") === "monthly" && Number(q.get("reset_day")) > 28) return fail(400, "bad", "reset_day");
        if (q.get("period") === "monthly") {
          // The cycle that holds today, from the reset day.
          const day = Number(q.get("reset_day") || 1), s = new Date(); s.setHours(0, 0, 0, 0);
          if (s.getDate() < day) s.setMonth(s.getMonth() - 1);
          s.setDate(day);
          const e = new Date(s); e.setMonth(e.getMonth() + 1);
          return { start:s.toISOString(), end:e.toISOString() };
        }
        if (q.get("period") === "custom") {
          const [s, e] = customCycle(q.get("start_date"), Number(q.get("every_months")), Number(q.get("every_days")));
          return { start:s.toISOString(), end:e.toISOString() };
        }
        const s = new Date(); s.setHours(0, 0, 0, 0);
        const e = new Date(s); e.setDate(e.getDate() + 1);
        return { start:s.toISOString(), end:e.toISOString() };
      }
      if (method === "GET" && route === "default_object_id") {
        const q = new URLSearchParams(query), src = db.sources.find(s => s.id === q.get("source_id"));
        const own = q.get("meter_id") && src.meters.find(m => m.id === q.get("meter_id"))?.entity_id;
        return { object_id:defaultOid(src, q.get("period"), own) };
      }
      if (route === "reset_entity_ids") {
        // Like the integration: the meters' own IDs are free for each other.
        const all = db.sources.flatMap(src => src.meters.map(m => ({ src, m })));
        const own = new Set(all.map(x => x.m.entity_id)), assigned = new Set();
        const plan = all.map(({ src, m }) => {
          const id = `sensor.${defaultOid(src, m.period, null, id => assigned.has(id) || (!own.has(id) && !!window.__hass.states[id]))}`;
          assigned.add(id);
          return { meter_id:m.id, name:m.name, source_name:src.name, old:m.entity_id, new:id, m };
        });
        const changes = plan.filter(c => c.old !== c.new);
        if (method === "POST") { for (const c of changes) { delete window.__hass.states[c.old]; c.m.entity_id = c.new; } publish(); }
        return { changes:changes.map(({ m, ...c }) => c) };
      }
      if (method === "PATCH" && route === "settings") {
        if ("reading_day" in body && body.reading_day != null && !(body.reading_day >= 1 && body.reading_day <= 28)) return fail(400, "bad", "reading_day");
        Object.assign(db.settings, body);
        return { settings:{ ...db.settings } };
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
        if (body.object_id && window.__hass.states[`sensor.${body.object_id}`]) return fail(400, "taken", "object_id");
        const src = db.sources.find(s => s.id === body.source_id);
        body = { ...body, object_id:body.object_id || defaultOid(src, body.period) };
        const m = { id:`m${++n}`, source_id:src.id, name:body.name, period:body.period, reset_day:body.reset_day,
          every_days:body.every_days, every_months:body.every_months, start_date:body.start_date,
          source_resets:body.source_resets, source_net:body.source_net, source_delta:body.source_delta,
          entity_id:`sensor.${body.object_id}` };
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
      const id = msg.statistic_ids[0], over = Date.now();
      for (let t = start, i = 0; change && step > 3600000 ? t < over : t + step <= over; t += step, i++) {
        rows.push({ start:t, end:t + step, change:changeAt(i, step, id, t, Math.min(t + step, over)) });
      }
      return { [id]: rows };
    };
    window.__hass = { states, themes:{ darkMode:dark }, language:"en", config:{ time_zone:"America/Toronto" }, callApi:api, callWS:ws };
    const el = document.createElement("magnolia-energy-panel");
    el.style.display = "block"; el.style.height = `${height}px`;
    document.body.appendChild(el);
    el.narrow = narrow;
    el.hass = window.__hass;
  }, { settings, states:STATES, state:STATE, narrow, height, dark, values, lastCycles, change:change?.toString(), sensors, fixed:!!now });
  await page.waitForTimeout(100);
  return { browser, page, errors };
}

export const $ = (page, sel) => page.locator("magnolia-energy-panel").locator(sel);
export const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path:`${SHOTS}/${name}.png` }); };

export async function addDevice(page, deviceName, pickEntity) {
  await $(page, '[data-act="add"]').first().click();
  await $(page, "#aq").fill(deviceName);
  await $(page, `#addList [data-act="add-device"]`).filter({ hasText:deviceName }).click();
  if (pickEntity) await $(page, `[data-act="add-entity"][data-id="${pickEntity}"]`).click();
  await $(page, '[data-act="save-source"]').click();
  await page.waitForTimeout(50);
}
