// Takes the README's screenshots of the Energy meters panel, against the fake Home
// Assistant of the panel tests, with Home Assistant's dark theme, into docs/images/.
// Run from the repository root: node scripts/readme_screenshots.mjs   (needs Playwright with Chromium)
// OUT=<dir> saves elsewhere; ONLY=<name>,<name> takes only those (names in SHOTS below).
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { open, $, addDevice } from "../tests/frontend/harness.mjs";

const ROOT = new URL("..", import.meta.url).pathname;
const OUT = process.env.OUT || join(ROOT, "docs/images");
const ONLY = process.env.ONLY ? process.env.ONLY.split(",") : null;
const want = name => !ONLY || ONLY.includes(name);
await mkdir(OUT, { recursive:true });

// A fridge's energy: a few kWh a day that wander, and a daily rhythm per hour.
const change = (i, step) => step < 86400000
  ? +(0.04 + 0.05 * Math.max(0, Math.sin((i % 24 - 6) / 24 * 2 * Math.PI)) + 0.015 * ((i * 7) % 5)).toFixed(3)
  : +(1.25 + 0.35 * Math.sin(i * 0.9) + 0.2 * Math.cos(i * 2.3) + 0.12 * ((i * 5) % 3)).toFixed(2);
const values = { "sensor.me_energy_monthly_kitchen_fridge":"38.62", "sensor.me_energy_daily_kitchen_fridge":"0.86", "sensor.me_energy_custom_laundry_washer":"9.41" };
const lastCycles = { "sensor.me_energy_daily_kitchen_fridge":1.74, "sensor.me_energy_monthly_kitchen_fridge":40.5, "sensor.me_energy_custom_laundry_washer":11.2 };
const panel = (opts = {}) => open({ dark:true, scale:2, width:1100, height:900, values, lastCycles, change, ...opts });

const settle = page => page.waitForTimeout(400);
async function save(page, name) {
  await settle(page);
  await page.screenshot({ path:`${OUT}/${name}.png`, animations:"disabled" });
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

// A few rooms, devices and meters, the sidebar's tree unfolded.
async function home(page) {
  await addDevice(page, "Fridge");
  await addMeter(page, "Today", "daily");
  await source(page, "Fridge");
  await addMeter(page, "This month", null, () => $(page, "#f-day").selectOption("15"));
  await addDevice(page, "Washer", "sensor.washer_energy");
  await addMeter(page, "Fortnight", "custom", () => $(page, "#f-days").fill("14"));
  await addDevice(page, "Water heater", "sensor.circuit_7");
}

const SHOTS = [
  ["meter-page", async () => {
    const { page } = await panel();
    await home(page);
    await $(page, '#railList [data-act="meter"]').filter({ hasText:"This month" }).click();
    await page.waitForTimeout(200);
    await $(page, '[data-act="chart-view"][data-view="curve"]').click();
    await $(page, "#chart .hit").nth(20).hover();
    await save(page, "meter-page");
    return page;
  }],
  ["meter-bars", async () => {
    const { page } = await panel();
    await home(page);
    await $(page, '#railList [data-act="meter"]').filter({ hasText:"Today" }).click();
    await page.waitForTimeout(200);
    await $(page, '[data-act="chart-view"][data-view="bars"]').click();
    await save(page, "meter-bars");
    return page;
  }],
  ["add-device-no-sensor", async () => {
    const { page } = await panel();
    await addDevice(page, "Fridge");
    await $(page, '[data-act="add"]').first().click();
    await $(page, `[data-act="add-device"][data-id="d-heater"]`).click();
    await $(page, "#eq").fill("circuit");
    await save(page, "add-device-no-sensor");
    return page;
  }],
  ["meter-form", async () => {
    const { page } = await panel();
    await addDevice(page, "Fridge");
    await addMeter(page, "Today", "daily");
    await source(page, "Fridge");
    await $(page, '.dact [data-act="add-meter"]').click();
    await $(page, "#f-name").fill("This month");
    await $(page, "#f-day").selectOption("15");
    // The default entity ID, with its reset and copy buttons.
    await $(page, "#f-name").blur();
    await save(page, "meter-form");
    return page;
  }],
];

for (const [name, take] of SHOTS) {
  if (!want(name)) continue;
  const page = await take();
  await page.context().browser().close();
}
