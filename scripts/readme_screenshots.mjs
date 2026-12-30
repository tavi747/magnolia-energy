// Takes the README's screenshots of the Energy meters panel, against the fake Home
// Assistant of the panel tests, with Home Assistant's dark theme, into docs/images/.
// Run from the repository root: node scripts/readme_screenshots.mjs   (needs Playwright with Chromium)
// OUT=<dir> saves elsewhere; ONLY=<name>,<name> takes only those (the keys of SHOTS below).
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { open, $, addDevice } from "../tests/frontend/harness.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const OUT = process.env.OUT || join(ROOT, "docs/images");
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const want = name => !ONLY || ONLY.includes(name);
await mkdir(OUT, { recursive:true });

// A Tuesday afternoon in summer, so that every run gives the same pictures.
const NOW = new Date("2026-07-28T15:40:00-04:00");

// The energy in each hour or day (part of a day for the one still going on), per sensor.
// Runs in the page too, so it uses nothing from outside.
const change = (i, step, id, t, end) => {
  const HOUR = 3600000;
  const hour = t => {
    const d = new Date(t - 4 * HOUR), h = d.getUTCHours(), n = Math.floor(t / HOUR), day = Math.floor((t - 4 * HOUR) / (24 * HOUR));
    const wander = Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1, dayWander = Math.abs(Math.sin(day * 78.233) * 43758.5453) % 1;
    const weekend = d.getUTCDay() % 6 === 0;
    // Solar on the roof: the house uses energy at night and gives it back on sunny days.
    if (id === "sensor.grid_net") return 0.55 + 0.5 * wander + (h >= 17 && h < 22 ? 1.1 : 0) - (h >= 8 && h < 18 ? 5.6 * dayWander * Math.sin((h - 7.5) / 10.5 * Math.PI) : 0);
    // A washer: a load or two in the evening on some days, more on weekends.
    if (id.startsWith("sensor.washer")) return (weekend ? h === 10 || h === 13 : h === 19 && dayWander > 0.45) ? 0.7 + 0.5 * wander : 0.002;
    // A fridge: a little all day, more when it is opened, more on weekends and hot days.
    return (0.035 + 0.04 * wander + (h === 7 || h === 12 || (h >= 17 && h < 20) ? 0.045 : 0)) * (weekend ? 1.3 : 1) * (0.55 + 0.4 * dayWander);
  };
  let sum = 0;
  for (let x = t; x < end; x += HOUR) sum += hour(x) * Math.min(1, (end - x) / HOUR);
  return +sum.toFixed(3);
};
// A meter's total from the start of its cycle, the sum of what its graph shows.
const total = (id, from, to = NOW) => change(0, 0, id, Date.parse(from), +to).toFixed(2);
const at = date => `${date}T00:00:00-04:00`;
const FRIDGE = "sensor.fridge_energy", WASHER = "sensor.washer_energy", GRID = "sensor.grid_net";
const METERS = {
  "sensor.me_energy_daily_kitchen_fridge": [FRIDGE, "2026-07-28", "2026-07-27"],
  "sensor.me_energy_monthly_kitchen_fridge": [FRIDGE, "2026-07-03", "2026-06-03"],
  "sensor.me_energy_custom_kitchen_fridge": [FRIDGE, "2026-06-01", "2026-03-01"],
  "sensor.me_energy_custom_laundry_washer": [WASHER, "2026-07-20", "2026-07-06"],
  "sensor.me_energy_monthly_home_grid": [GRID, "2026-07-03", "2026-06-03"],
};
const values = {}, lastCycles = {};
for (const [id, [source, start, before]] of Object.entries(METERS)) {
  values[id] = total(source, at(start));
  lastCycles[id] = Number(total(source, at(before), Date.parse(at(start))));
}
const sensors = [{ entity_id:GRID, name:"Home grid", value:"4127.6" }];
const panel = (opts = {}) => open({ dark:true, scale:2, width:1100, height:860, now:NOW, settings:{ reading_day:3 }, values, lastCycles, change, sensors, ...opts });

const settle = page => page.waitForTimeout(400);
// of: only this part of the panel.
async function save(page, name, of) {
  await settle(page);
  await (of ? $(page, of) : page).screenshot({ path:`${OUT}/${name}.png`, animations:"disabled" });
  console.log("saved", name);
}

async function addMeter(page, name, period, extra) {
  await $(page, '.dact [data-act="add-meter"]').click();
  await $(page, "#f-name").fill(name);
  if (period) await $(page, `[data-act="period"][data-period="${period}"]`).click();
  if (extra) await extra();
  await $(page, '[data-act="save-meter"]').click();
  await page.waitForTimeout(150);
}
const source = (page, name) => $(page, '#railList [data-act="source"]').filter({ hasText:name }).click();
const meter = async (page, name, view) => {
  await $(page, '#railList [data-act="meter"]').filter({ has:page.locator(".dname").getByText(name, { exact:true }) }).click();
  await page.waitForTimeout(200);
  if (view) await $(page, `[data-act="chart-view"][data-view="${view}"]`).click();
};

// A few rooms, devices and meters, the sidebar's tree unfolded.
async function home(page) {
  await addDevice(page, "Fridge");
  await addMeter(page, "Today", "daily");
  await source(page, "Fridge");
  await addMeter(page, "This month");
  await addDevice(page, "Washer", WASHER);
  await addMeter(page, "Two weeks", "custom", async () => {
    await $(page, "#f-days").fill("14");
    await $(page, "#f-start").fill("2026-07-06");
  });
  await addDevice(page, "Water heater", "sensor.circuit_7");
  await $(page, '[data-act="add"]').first().click();
  await $(page, '[data-act="add-mode"][data-mode="entity"]').click();
  await $(page, `[data-act="add-entity"][data-id="${GRID}"]`).click();
  await $(page, '[data-act="save-source"]').click();
  await page.waitForTimeout(50);
  await addMeter(page, "Net this month", null, () => $(page, "#f-net").check());
}
// The form of a new meter for the fridge.
async function form(page, name) {
  await addDevice(page, "Fridge");
  await $(page, '.dact [data-act="add-meter"]').click();
  await $(page, "#f-name").fill(name);
  await $(page, "#f-name").blur();
}

const SHOTS = {
  "meter-page": async (page, name) => {
    await home(page);
    await meter(page, "This month", "curve");
    await $(page, "#chart .hit").nth(9).hover();
    await save(page, name);
  },
  "meter-bars": async (page, name) => {
    await home(page);
    await meter(page, "Today", "bars");
    await save(page, name);
  },
  "meter-weekend": async (page, name) => {
    await home(page);
    await meter(page, "This month", "bars");
    await save(page, name, "#detail .card:has(#chart)");
  },
  "meter-table": async (page, name) => {
    await home(page);
    await meter(page, "Two weeks", "table");
    await save(page, name, "#detail .card:has(#chart)");
  },
  "meter-net": async (page, name) => {
    await home(page);
    await meter(page, "Net this month", "bars");
    await save(page, name);
  },
  "device-page": async (page, name) => {
    await home(page);
    await source(page, "Fridge");
    await addMeter(page, "This season", "custom", async () => {
      await $(page, "#f-unit").selectOption("months");
      await $(page, "#f-days").fill("3");
      await $(page, "#f-start").fill("2026-06-01");
    });
    await source(page, "Fridge");
    await save(page, name);
  },
  "add-device": async (page, name) => {
    await addDevice(page, "Fridge");
    await $(page, '[data-act="add"]').first().click();
    await save(page, name);
  },
  "add-device-no-sensor": async (page, name) => {
    await page.setViewportSize({ width:1100, height:620 });
    await addDevice(page, "Fridge");
    await $(page, '[data-act="add"]').first().click();
    await $(page, `[data-act="add-device"][data-id="d-heater"]`).click();
    await $(page, "#eq").fill("circuit");
    await save(page, name, "#detail");
  },
  "meter-form": async (page, name) => {
    await page.setViewportSize({ width:1100, height:960 });
    await form(page, "This month");
    await save(page, name, "#detail");
  },
  "meter-form-custom": async (page, name) => {
    await page.setViewportSize({ width:1100, height:930 });
    await form(page, "This season");
    await $(page, '[data-act="period"][data-period="custom"]').click();
    await $(page, "#f-unit").selectOption("months");
    await $(page, "#f-days").fill("3");
    await $(page, "#f-start").fill("2026-06-01");
    await $(page, "#f-start").blur();
    await save(page, name, "#detail");
  },
  "settings": async (page, name) => {
    await home(page);
    await $(page, '[data-act="settings"]').click();
    await $(page, '[data-act="accent"]').nth(3).click();
    await save(page, name);
  },
  "reset-entity-ids": async (page, name) => {
    await addDevice(page, "Fridge");
    await addMeter(page, "Today", "daily", () => $(page, "#f-oid").fill("fridge_today"));
    await source(page, "Fridge");
    await addMeter(page, "This month", null, () => $(page, "#f-oid").fill("fridge_this_month"));
    await $(page, '[data-act="settings"]').click();
    await $(page, '[data-act="reset-ids-ask"]').click();
    await save(page, name, "#detail .card:has(.renames)");
  },
};
const PHONE = { narrow:true, width:390, height:844 };
// On a phone the list and the pages take turns: back to the list between steps.
async function phoneHome(page) {
  await page.evaluate(() => { document.querySelector("magnolia-energy-panel").narrow = false; });
  await page.setViewportSize({ width:1100, height:844 });
  await home(page);
}
const toPhone = async page => {
  await page.setViewportSize({ width:390, height:844 });
  await page.evaluate(() => { document.querySelector("magnolia-energy-panel").narrow = true; });
};
SHOTS["phone-meter"] = async (page, name) => {
  await phoneHome(page);
  await meter(page, "This month", "curve");
  await toPhone(page);
  await save(page, name);
};
SHOTS["phone-list"] = async (page, name) => {
  await phoneHome(page);
  await toPhone(page);
  await $(page, '[data-act="back"]').click();
  await page.mouse.move(385, 600);
  await save(page, name);
};

// Each picture in a browser of its own, a few at a time.
const queue = Object.entries(SHOTS).filter(([name]) => want(name));
await Promise.all(Array.from({ length:4 }, async () => {
  for (let next; (next = queue.shift());) {
    const [name, take] = next;
    const { browser, page, errors } = await panel(name.startsWith("phone") ? PHONE : {});
    await take(page, name);
    if (errors.length) throw new Error(`${name}: ${errors.join("; ")}`);
    await browser.close();
  }
}));
