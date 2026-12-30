// The graph's days and weeks, and updates that leave what the user is doing alone.
import test from "node:test";
import assert from "node:assert/strict";
import { open, $, addDevice } from "./harness.mjs";

async function meter(page, period, fields = {}) {
  await addDevice(page, "Fridge");
  await $(page, '[data-act="add-meter"]').first().click();
  await $(page, "#f-name").fill("Bill");
  await $(page, `[data-period="${period}"]`).click();
  for (const [id, v] of Object.entries(fields)) await $(page, id).fill(v);
  await $(page, '[data-act="save-meter"]').click();
  await page.waitForTimeout(150);
}
// The energy sensor reports a new reading.
const report = page => page.evaluate(() => {
  const id = "sensor.fridge_energy", h = window.__hass, st = h.states[id];
  window.__hass = { ...h, states:{ ...h.states, [id]:{ ...st, state:String(Number(st.state) + 1) } } };
  document.querySelector("magnolia-energy-panel").hass = window.__hass;
});
const slots = (page, start, end, now, period, days) => page.evaluate(({ start, end, now, period, days }) => {
  const el = document.querySelector("magnolia-energy-panel");
  return el._slots({ start:Date.parse(start), end:Date.parse(end), now:Date.parse(now) }, period,
    days.map(([d, change]) => ({ start:Date.parse(d), change })));
}, { start, end, now, period, days });

test("days keep their date after the clocks go back, and in the hour around midnight", async () => {
  const { browser, page, errors } = await open();
  try {
  const s = await slots(page, "2026-10-15T00:00:00-04:00", "2026-11-15T00:00:00-05:00", "2026-11-09T23:30:00-05:00", "day",
    [["2026-11-01T00:00:00-04:00", 1], ["2026-11-02T00:00:00-05:00", 2]]);
  assert.equal(s.length, 31);
  assert.equal(new Set(s.map(x => x.label)).size, 31);
  assert.deepEqual(s.filter(x => x.value).map(x => [x.label, x.value, x.weekend]), [["Sun, Nov 1", 1, true], ["Mon, Nov 2", 2, false]]);
  assert.equal(s.find(x => x.future).label, "Tue, Nov 10");
  const spring = await slots(page, "2026-03-01T00:00:00-05:00", "2026-04-01T00:00:00-04:00", "2026-03-31T12:00:00-04:00", "day", [["2026-03-31T00:00:00-04:00", 3]]);
  assert.equal(spring.length, 31);
  assert.equal(spring[30].value, 3);
  assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("weeks count from the cycle's first day, from daily statistics", async () => {
  const { browser, page, errors } = await open();
  try {
  // From a Friday, 90 days: 12 weeks and 6 days.
  const days = Array.from({ length:92 }, (_, i) => [new Date(Date.UTC(2026, 0, 1 + i, 12)).toISOString(), 1]);
  const s = await slots(page, "2026-01-02T00:00:00-05:00", "2026-04-02T00:00:00-04:00", "2026-04-01T12:00:00-04:00", "week", days);
  assert.deepEqual(s.map(x => x.value), [...Array(12).fill(7), 6]);
  assert.equal(s[0].label, "Week of Jan 2");
  assert.equal(s[12].label, "Week of Mar 27");
  await meter(page, "custom", { "#f-days":"90" });
  assert.match(await $(page, ".chead h3").textContent(), /per week/);
  const asked = await page.evaluate(() => window.__calls.filter(c => c.ws).map(c => c.ws.period));
  assert.deepEqual([...new Set(asked)], ["day"]);
  assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("a new reading keeps the focus, a click under way and the graph's tip", async () => {
  const { browser, page, errors } = await open();
  try {
  await meter(page, "daily");
  const focus = () => page.evaluate(() => document.querySelector("magnolia-energy-panel").shadowRoot.activeElement?.dataset.act);
  await $(page, '[data-act="edit-meter"]').focus();
  await page.evaluate(() => { document.querySelector("magnolia-energy-panel").shadowRoot.querySelector("#chart").firstElementChild.__same = true; });
  await report(page); await page.waitForTimeout(700);
  assert.equal(await focus(), "edit-meter");
  assert.equal(await page.evaluate(() => document.querySelector("magnolia-energy-panel").shadowRoot.querySelector("#chart").firstElementChild.__same), true);
  // The list shows the new reading.
  assert.match(await $(page, "#railList").textContent(), /1,236/);

  const b = await $(page, '[data-act="edit-meter"]').boundingBox();
  await page.mouse.move(b.x + 10, b.y + 10);
  await report(page); await page.waitForTimeout(400);
  await page.mouse.down(); await page.waitForTimeout(250); await page.mouse.up();
  assert.equal(await $(page, "#f-name").inputValue(), "Bill");
  assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("a meter that started partway counts its average from then; a disabled one says so", async () => {
  const { browser, page, errors } = await open();
  try {
  await meter(page, "custom", { "#f-days":"10" });
  const show = change => page.evaluate(change => {
    const el = document.querySelector("magnolia-energy-panel"), m = el._sources()[0].meters[0], h = window.__hass;
    const st = h.states[m.entity_id], states = { ...h.states };
    if (change.disabled) { m.disabled = true; delete states[m.entity_id]; }
    else {
      const now = Date.now();
      states[m.entity_id] = { ...st, state:"4", attributes:{ ...st.attributes, cycle_start:new Date(now - 6 * 864e5).toISOString(),
        next_reset:new Date(now + 4 * 864e5).toISOString(), counted_from:new Date(now - 2 * 864e5).toISOString() } };
    }
    window.__hass = el._hass = { ...h, states };
    el._render();
  }, change);
  await show({});
  const tiles = await $(page, ".tile .v").allTextContents();
  // 4 kWh in 2 days: 2 a day, and 8 more in the 4 days left.
  assert.match(tiles[0], /^2\.00/); assert.match(tiles[1], /^12\.00/);
  await show({ disabled:true });
  assert.match(await $(page, "#detail").textContent(), /disabled in Home Assistant/);
  assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
