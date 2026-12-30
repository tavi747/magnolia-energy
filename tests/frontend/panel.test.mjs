// The Energy meters panel against a fake Home Assistant: adding devices (one, several
// or no energy sensors), the sidebar grouped by area, the meter form, and the meter page.
// Run: node --test "tests/frontend/*.test.mjs"   (needs Playwright with Chromium)
import { test } from "node:test";
import assert from "node:assert/strict";
import { open, $, shot, addDevice, SHOTS } from "./harness.mjs";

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
    // The default entity ID: me_{type}_{room}_{device}; the name does not change it, the type does.
    await page.waitForTimeout(50);
    assert.equal(await $(page, "#f-oid").inputValue(), "me_energy_monthly_kitchen_fridge");
    await $(page, "#f-name").fill("This month");
    assert.equal(await $(page, "#f-oid").inputValue(), "me_energy_monthly_kitchen_fridge");
    await $(page, '[data-act="period"][data-period="daily"]').click();
    await page.waitForTimeout(50);
    assert.equal(await $(page, "#f-oid").inputValue(), "me_energy_daily_kitchen_fridge");
    await $(page, '[data-act="period"][data-period="monthly"]').click();
    await page.waitForTimeout(50);
    assert.equal(await $(page, "#f-oid").inputValue(), "me_energy_monthly_kitchen_fridge");
    assert.equal(await $(page, '[data-act="period"][data-period="monthly"]').getAttribute("aria-pressed"), "true");
    // No provider meter reading day yet: no day is picked for the user (it used to be the 1st).
    assert.equal(await $(page, "#f-day").inputValue(), "");
    const days = await $(page, "#f-day option:not([hidden])").allInnerTexts();
    assert.equal(days.length, 29);
    assert.equal(days[0], "Set provider meter reading day…");
    assert.equal(days.at(-1), "28th");
    await $(page, '[data-act="save-meter"]').click();
    assert.match(await $(page, "#e-reset_day").innerText(), /Choose the day/);
    await $(page, "#f-day").selectOption("15");
    await page.waitForTimeout(50);
    assert.match(await $(page, "#preview").innerText(), /Current cycle/);
    // A taken entity ID is refused before saving.
    await $(page, "#f-oid").fill("taken");
    assert.match(await $(page, "#oidErr").innerText(), /sensor\.taken is already used/);
    // Reset to default puts the default ID back; copy copies the whole entity ID.
    await $(page, '[data-act="oid-default"]').click();
    await page.waitForTimeout(50);
    assert.equal(await $(page, "#f-oid").inputValue(), "me_energy_monthly_kitchen_fridge");
    // Not a secure context: the fallback path. Catch what it copies.
    await page.evaluate(() => document.addEventListener("copy", () => { window.__copied = document.activeElement?.value; }));
    await $(page, '[data-act="oid-copy"]').click();
    await page.waitForTimeout(50);
    assert.equal(await page.evaluate(() => window.__copied), "sensor.me_energy_monthly_kitchen_fridge");
    assert.equal(await $(page, ".eid.copied").count(), 1);
    await shot(page, "meter-form");
    await $(page, "#f-oid").fill("Fridge Bill");
    assert.equal(await $(page, "#f-oid").inputValue(), "fridge_bill");
    await $(page, '[data-act="save-meter"]').click();
    await page.waitForTimeout(150);
    const call = (await page.evaluate(() => window.__calls)).find(c => c.path === "magnolia_energy/meters");
    assert.deepEqual(call.body, { name:"This month", object_id:"fridge_bill", period:"monthly", reset_day:15, source_resets:true, source_net:false, source_delta:false, source_id:"s1", backfill:true });

    // The meter page: total, cycle progress, tiles and the graph.
    assert.equal(await $(page, ".dtitle h2").innerText(), "This month");
    assert.match(await $(page, ".big").innerText(), /12\.34\s*kWh/);
    assert.match(await $(page, ".pline").innerText(), /Day \d+ of (28|29|30|31) · \d+% of the cycle/);
    assert.match(await $(page, ".pline").innerText(), /Resets .* at 00:00 · in \d+ days?/);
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
    await $(page, "#f-resets").uncheck();
    await $(page, '[data-act="save-meter"]').click();
    await page.waitForTimeout(150);
    let call = (await page.evaluate(() => window.__calls)).filter(c => c.path === "magnolia_energy/meters").at(-1);
    assert.equal(call.body.period, "custom");
    assert.equal(call.body.every_days, 14);
    assert.match(call.body.start_date, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(call.body.backfill, false);
    assert.equal(call.body.source_resets, false);
    assert.match(await $(page, ".pline").innerText(), /Day 3 of 14/);

    await $(page, '[data-act="edit-meter"]').click();
    assert.equal(await $(page, "#f-oid").inputValue(), "me_energy_custom_laundry_washer");
    assert.equal(await $(page, "#f-resets").isChecked(), false);
    await $(page, "#f-name").fill("Two weeks");
    // A meter that exists keeps its entity ID, also when its type changes.
    await $(page, '[data-act="period"][data-period="daily"]').click();
    await page.waitForTimeout(50);
    assert.equal(await $(page, "#f-oid").inputValue(), "me_energy_custom_laundry_washer");
    // Reset to default gives the ID of its new type, and says that saving renames it.
    await $(page, '[data-act="oid-default"]').click();
    await page.waitForTimeout(50);
    assert.equal(await $(page, "#f-oid").inputValue(), "me_energy_daily_laundry_washer");
    assert.match(await $(page, "#oidErr").innerText(), /Saving renames sensor\.me_energy_custom_laundry_washer/);
    await $(page, "#f-oid").fill("washer_two_weeks");
    await $(page, '[data-act="save-meter"]').click();
    await page.waitForTimeout(150);
    call = (await page.evaluate(() => window.__calls)).filter(c => c.method === "PATCH").at(-1);
    assert.deepEqual(call.body, { name:"Two weeks", object_id:"washer_two_weeks", period:"daily", source_resets:false, source_net:false, source_delta:false });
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

// The panel as Home Assistant's phone app shows it: below a top inset, sized 100dvh by its own CSS.
async function underInset(page, inset = 90) {
  await page.evaluate(inset => {
    const el = document.querySelector("magnolia-energy-panel");
    el.style.height = "";
    document.body.style.paddingTop = `${inset}px`;
    dispatchEvent(new Event("resize"));
  }, inset);
  await page.waitForTimeout(50);
}
// Where the bars are, and whether the page itself (not the list) can scroll.
const bars = page => page.evaluate(() => {
  const r = document.querySelector("magnolia-energy-panel").shadowRoot;
  const box = sel => { const e = r.querySelector(sel); if (!e || !e.offsetParent) return null; const b = e.getBoundingClientRect(); return { top:Math.round(b.top), bottom:Math.round(b.bottom) }; };
  const scrollers = [...r.querySelectorAll("*")].filter(e => e.offsetParent && e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY));
  return { head:box(".rhead"), foot:box(".rfoot"), dhead:box(".dhead"), dfoot:box(".dfoot"), vh:innerHeight,
    pageScrolls:document.documentElement.scrollHeight > innerHeight + 1, scrollers:scrollers.map(e => e.id || e.className) };
});

test("on a phone below a top inset, the header and the Add device button stay put; only the list scrolls", async () => {
  const { browser, page, errors } = await open({ narrow:true, width:390, height:640, dark:true, scale:SHOTS ? 3 : 1 });
  try {
    for (const d of ["Fridge", "Washer"]) { await addDevice(page, d, d === "Washer" ? "sensor.washer_energy" : undefined); await $(page, '[data-act="back"]').click(); }
    for (const q of ["grid", "circuit"]) {
      await $(page, '[data-act="add"]').first().click();
      await $(page, '[data-act="add-mode"][data-mode="entity"]').click();
      await $(page, "#aq").fill(q);
      await $(page, '#addList [data-act="add-entity"]').first().click();
      await $(page, '[data-act="save-source"]').click(); await page.waitForTimeout(50);
      await $(page, '[data-act="back"]').click();
    }
    await underInset(page);
    const before = await bars(page);
    assert.equal(before.pageScrolls, false);
    assert.equal(before.foot.bottom, before.vh);
    assert.deepEqual(before.scrollers, ["railList"]);
    await $(page, "#railList").evaluate(e => { e.scrollTop = e.scrollHeight; });
    await page.mouse.wheel(0, 2000); await page.waitForTimeout(50);
    const after = await bars(page);
    assert.deepEqual([after.head, after.foot], [before.head, before.foot]);
    assert.equal(await page.evaluate(() => scrollY), 0);
    await shot(page, "phone-pinned-bars");

    // The meter form keeps Cancel and Save in a bar at the bottom.
    await $(page, '#railList .dev').first().click();
    await $(page, '.dact [data-act="add-meter"]').click();
    const form = await bars(page);
    assert.equal(form.dfoot.bottom, form.vh);
    assert.equal(form.dhead.top, 90);
    assert.equal(form.pageScrolls, false);
    assert.equal(await $(page, '.dfoot [data-act="save-meter"]').isVisible(), true);
    await shot(page, "phone-form-bar");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

for (const narrow of [false, true]) {
  test(`the sidebar list stays where it was scrolled when something in it is opened${narrow ? ", on a phone too" : ""}`, async () => {
    const sensors = Array.from({ length:14 }, (_, i) => ({ entity_id:`sensor.plug_${i}`, name:`Plug ${String(i).padStart(2, "0")}`, value:i }));
    const { browser, page, errors } = await open({ narrow, width:narrow ? 390 : 1100, height:560, sensors });
    try {
      for (const s of sensors) {
        await $(page, '[data-act="add"]').first().click();
        await $(page, '[data-act="add-mode"][data-mode="entity"]').click();
        await $(page, "#aq").fill(s.name);
        await $(page, '#addList [data-act="add-entity"]').first().click();
        await $(page, '[data-act="save-source"]').click(); await page.waitForTimeout(50);
        if (s === sensors.at(-1)) {
          await $(page, '.dact [data-act="add-meter"]').click();
          await $(page, '[data-act="period"][data-period="daily"]').click();
          await $(page, "#f-name").fill("Plug daily");
          await $(page, '[data-act="save-meter"]').click(); await page.waitForTimeout(50);
        }
        if (narrow) await $(page, '[data-act="back"]').click();
      }
      const list = $(page, "#railList");
      const top = () => list.evaluate(e => e.scrollTop);
      await list.evaluate(e => { e.scrollTop = e.scrollHeight; });
      const before = await top();
      assert.ok(before > 100);
      for (const sel of ['[data-act="meter"]', '[data-act="source"]']) {
        const item = $(page, `#railList ${sel}`).last();
        await item.click(); await page.waitForTimeout(50);
        if (narrow) await $(page, '[data-act="back"]').click();
        else assert.equal(await item.getAttribute("aria-current"), "true");
        assert.equal(await top(), before);
      }
      assert.deepEqual(errors, []);
    } finally { await browser.close(); }
  });
}

test("on a desktop the list and the page each scroll under fixed bars", async () => {
  const { browser, page, errors } = await open({ width:1100, height:560 });
  try {
    await addDevice(page, "Fridge");
    await $(page, '.dact [data-act="add-meter"]').click();
    const b = await bars(page);
    assert.equal(b.pageScrolls, false);
    assert.equal(b.foot.bottom, b.vh);
    assert.equal(b.dfoot.bottom, b.vh);
    assert.equal(b.head.top, 0);
    assert.equal(b.dhead.top, 0);
    await shot(page, "desktop-form-bar");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("opened again, the panel shows what it loaded before at once and fetches only the graph's newest rows", async () => {
  const { browser, page, errors } = await open();
  try {
    await addDevice(page, "Fridge");
    await $(page, '.dact [data-act="add-meter"]').click();
    await $(page, "#f-name").fill("This month");
    await $(page, "#f-day").selectOption("1");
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
      else await $(page, "#f-day").selectOption("1");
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
    // Every device shows its chevron on the left of its row; Washer has no meters, so its chevron is greyed out.
    for (const row of await $(page, "#railList .drow").all()) {
      const [fold, dev] = [await row.locator(".fold").boundingBox(), await row.locator(".dev").boundingBox()];
      assert.ok(fold && fold.x + fold.width <= dev.x + 1);
    }
    const washerFold = $(page, '#railList .drow').filter({ hasText:"Washer" }).locator(".fold");
    assert.equal(await washerFold.isDisabled(), true);
    assert.equal(await washerFold.getAttribute("data-act"), null);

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

test("settings: the accent color and the provider meter reading day, kept by the integration", async () => {
  const { browser, page, errors } = await open();
  try {
    await $(page, '[data-act="settings"]').click();
    assert.equal(await $(page, ".dtitle h2").innerText(), "Settings");
    assert.equal(await $(page, '[data-act="settings"]').getAttribute("aria-current"), "true");
    // The theme's color until one is picked.
    assert.equal(await $(page, '.sw[data-color=""]').getAttribute("aria-pressed"), "true");
    await $(page, '.sw[data-color="#ef6c17"]').click();
    await page.waitForTimeout(50);
    assert.equal(await $(page, '.sw[data-color="#ef6c17"]').getAttribute("aria-pressed"), "true");
    const accent = () => page.evaluate(() => getComputedStyle(document.querySelector("magnolia-energy-panel").shadowRoot.querySelector(".rfoot .btn.primary")).backgroundColor);
    assert.equal(await accent(), "rgb(239, 108, 23)");
    // A custom color.
    await $(page, "#s-color").evaluate(el => { el.value = "#123456"; el.dispatchEvent(new Event("change", { bubbles:true })); });
    await page.waitForTimeout(50);
    assert.equal(await accent(), "rgb(18, 52, 86)");
    assert.equal(await $(page, ".sw.custom").getAttribute("data-on"), "");

    await $(page, "#s-day").selectOption("18");
    await page.waitForTimeout(50);
    await shot(page, "settings");
    const patches = (await page.evaluate(() => window.__calls)).filter(c => c.path === "magnolia_energy/settings").map(c => c.body);
    assert.deepEqual(patches, [{ accent_color:"#ef6c17" }, { accent_color:"#123456" }, { reading_day:18 }]);

    // New monthly meters reset on that day; the settings option is gone.
    await addDevice(page, "Fridge");
    await $(page, '.dact [data-act="add-meter"]').click();
    assert.equal(await $(page, "#f-day").inputValue(), "18");
    assert.equal(await $(page, '#f-day option[value="settings"]').count(), 0);
    assert.match(await $(page, '#f-day option[value="18"]').innerText(), /18th \(meter reading day\)/);

    // Back to the theme's color.
    await $(page, '[data-act="settings"]').click();
    await $(page, '.sw[data-color=""]').click();
    await page.waitForTimeout(50);
    assert.equal(await accent(), "rgb(3, 169, 244)");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("weekend bars get their own color, which the settings can turn off", async () => {
  const { browser, page, errors } = await open();
  try {
    await addDevice(page, "Fridge");
    await $(page, '.dact [data-act="add-meter"]').click();
    await $(page, "#f-name").fill("Bill");
    // A monthly meter that reset at least 14 days ago, so the cycle so far holds two weekends.
    const day = Math.min(28, new Date(Date.now() - 14 * 864e5).getDate());
    await $(page, "#f-day").selectOption(String(day));
    await $(page, '[data-act="save-meter"]').click();
    await page.waitForTimeout(200);
    const weekendDays = () => page.evaluate(() => [...document.querySelector("magnolia-energy-panel").shadowRoot.querySelectorAll("#chart .bar")]
      .map(b => b.classList.contains("we")));
    const marks = await weekendDays();
    assert.ok(marks.length >= 10);
    // The weekend bars are the Saturdays and Sundays: 2 in every 7 days in a row.
    assert.ok(marks.filter(Boolean).length >= 4 && marks.filter(Boolean).length <= 10, String(marks));
    const fill = sel => $(page, sel).first().evaluate(el => getComputedStyle(el).fill);
    assert.notEqual(await fill("#chart .bar.we"), await fill("#chart .bar:not(.we)"));
    assert.match(await $(page, "#chart .clegend").innerText(), /Weekdays\s*Weekend/);
    await shot(page, "weekend-bars");

    // The curve has no weekend colors.
    await $(page, '[data-act="chart-view"][data-view="curve"]').click();
    assert.equal(await $(page, "#chart .clegend").count(), 0);
    await $(page, '[data-act="chart-view"][data-view="bars"]').click();

    // Off in the settings: every bar in the accent color.
    await $(page, '[data-act="settings"]').click();
    assert.equal(await $(page, "#s-weekend").isChecked(), true);
    await shot(page, "settings-weekend");
    await $(page, "#s-weekend").uncheck();
    await page.waitForTimeout(50);
    const patches = (await page.evaluate(() => window.__calls)).filter(c => c.path === "magnolia_energy/settings").map(c => c.body);
    assert.deepEqual(patches, [{ weekend_bars:false }]);
    assert.equal(await $(page, "#s-weekend").isChecked(), false);
    await $(page, '#railList [data-act="meter"]').click();
    await page.waitForTimeout(100);
    assert.ok(await $(page, "#chart .bar").count() >= 10);
    assert.equal(await $(page, "#chart .bar.we").count(), 0);
    assert.equal(await $(page, "#chart .clegend").count(), 0);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("with no meter reading day yet, the reset day list leads to the settings and back to the form", async () => {
  const { browser, page, errors } = await open();
  try {
    await addDevice(page, "Fridge");
    await $(page, '.dact [data-act="add-meter"]').click();
    await $(page, "#f-name").fill("Bill");
    await shot(page, "reset-day-unset");
    await $(page, "#f-day").selectOption("settings");
    assert.equal(await $(page, ".dtitle h2").innerText(), "Settings");
    assert.match(await $(page, ".info").first().innerText(), /go back to the meter Bill/);
    await $(page, "#s-day").selectOption("9");
    await page.waitForTimeout(50);
    await $(page, '[data-act="settings-back"]').click();
    await page.waitForTimeout(50);
    // The form is as it was, with the new day picked.
    assert.equal(await $(page, ".dtitle h2").innerText(), "Add meter");
    assert.equal(await $(page, "#f-name").inputValue(), "Bill");
    assert.equal(await $(page, "#f-day").inputValue(), "9");
    assert.match(await $(page, "#preview").innerText(), /Current cycle/);
    await $(page, '[data-act="save-meter"]').click();
    await page.waitForTimeout(150);
    const call = (await page.evaluate(() => window.__calls)).find(c => c.path === "magnolia_energy/meters");
    assert.equal(call.body.reset_day, 9);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("the dark theme with a light accent color keeps the button text readable", async () => {
  const { browser, page, errors } = await open({ dark:true, settings:{ accent_color:"#ffa000", reading_day:5 } });
  try {
    const btn = $(page, ".rfoot .btn.primary");
    assert.equal(await btn.evaluate(el => getComputedStyle(el).color), "rgb(26, 26, 26)");
    await $(page, '[data-act="settings"]').click();
    assert.equal(await $(page, "#s-day").inputValue(), "5");
    await shot(page, "settings-dark");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("settings: reset all entity IDs lists the renames, then makes them", async () => {
  const { browser, page, errors } = await open();
  try {
    await addDevice(page, "Fridge");
    await $(page, '.dact [data-act="add-meter"]').click();
    await $(page, "#f-name").fill("Bill");
    await $(page, "#f-day").selectOption("15");
    await $(page, "#f-oid").fill("fridge_bill");
    await $(page, '[data-act="save-meter"]').click();
    await page.waitForTimeout(150);
    await $(page, '[data-act="source"]').first().click();
    await $(page, '.dact [data-act="add-meter"]').click();
    await $(page, "#f-name").fill("Today");
    await $(page, '[data-act="period"][data-period="daily"]').click();
    await page.waitForTimeout(50);
    await $(page, '[data-act="save-meter"]').click();
    await page.waitForTimeout(150);

    await $(page, '[data-act="settings"]').click();
    await $(page, '[data-act="reset-ids-ask"]').click();
    await page.waitForTimeout(50);
    // Only the meter that is not on its default is listed; nothing is renamed yet.
    assert.equal(await $(page, ".renames li").count(), 1);
    assert.match(await $(page, ".renames li").innerText(), /Fridge Bill\s*sensor\.fridge_bill\s*→ sensor\.me_energy_monthly_kitchen_fridge/);
    assert.match(await $(page, ".confirm").innerText(), /Dashboards, automations and scripts that use the old IDs need updating/);
    assert.equal((await page.evaluate(() => window.__calls)).filter(c => c.path === "magnolia_energy/reset_entity_ids" && c.method === "POST").length, 0);
    await shot(page, "reset-entity-ids");
    await $(page, '[data-act="reset-ids-cancel"]').click();
    assert.equal(await $(page, ".renames").count(), 0);

    await $(page, '[data-act="reset-ids-ask"]').click();
    await page.waitForTimeout(50);
    await $(page, '[data-act="reset-ids-apply"]').click();
    await page.waitForTimeout(150);
    assert.match(await $(page, '.card [role="status"]').innerText(), /Renamed 1 meter/);
    assert.ok(await page.evaluate(() => !!window.__hass.states["sensor.me_energy_monthly_kitchen_fridge"]));
    assert.match(await $(page, "#railList").innerText(), /Bill/);

    // Again: nothing left to rename.
    await $(page, '[data-act="reset-ids-ask"]').click();
    await page.waitForTimeout(50);
    assert.match(await $(page, '.card [role="status"]').innerText(), /Every meter already has its default entity ID/);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("saving a meter goes back to its page without waiting for the full refresh", async () => {
  const { browser, page, errors } = await open();
  try {
    await addDevice(page, "Fridge");
    await $(page, '.dact [data-act="add-meter"]').click();
    await $(page, "#f-name").fill("Today");
    await $(page, '[data-act="period"][data-period="daily"]').click();
    await $(page, '[data-act="save-meter"]').click();
    await page.waitForTimeout(150);
    // From now on the full state takes 3 s to come back.
    await page.evaluate(() => { window.__stateDelay = 3000; });
    await $(page, '[data-act="edit-meter"]').click();
    await $(page, "#f-name").fill("Kitchen today");
    await $(page, "#f-oid").fill("fridge_today");
    await $(page, '[data-act="save-meter"]').click();
    await page.waitForTimeout(150);
    assert.equal(await $(page, ".dtitle h2").innerText(), "Kitchen today");
    assert.match(await $(page, ".dtitle p").innerText(), /sensor\.fridge_today/);
    assert.match(await $(page, "#railList").innerText(), /Kitchen today/);
    // The refresh behind it lands later and changes nothing on the page.
    await page.waitForTimeout(3100);
    assert.equal(await $(page, ".dtitle h2").innerText(), "Kitchen today");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("a net meter every few months; a day below zero hangs under the zero line", async () => {
  const { browser, page, errors } = await open({ values:{ "sensor.grid_net":"-3.5" }, change:i => i % 2 ? -4 : 2.5 });
  try {
    await addDevice(page, "Fridge");
    await $(page, '.dact [data-act="add-meter"]').click();
    await $(page, "#f-name").fill("Net");
    await $(page, "#f-oid").fill("grid_net");
    await $(page, '[data-act="period"][data-period="custom"]').click();
    await $(page, "#f-unit").selectOption("months");
    assert.equal(await $(page, "#f-days").inputValue(), "3");
    await $(page, "#f-days").fill("13");
    await $(page, '[data-act="save-meter"]').click();
    assert.match(await $(page, "#e-every_months").innerText(), /months from 1 to 12/);
    await $(page, "#f-days").fill("2");
    // Whether the sensor can reset means nothing for a net or delta sensor.
    await $(page, "#f-net").check();
    assert.equal(await $(page, "#f-resets").count(), 0);
    // What was typed is kept when the fields change.
    assert.equal(await $(page, "#f-name").inputValue(), "Net");
    assert.equal(await $(page, "#f-days").inputValue(), "2");
    await shot(page, "meter-form-net");
    await $(page, '[data-act="save-meter"]').click();
    await page.waitForTimeout(200);
    const call = (await page.evaluate(() => window.__calls)).filter(c => c.path === "magnolia_energy/meters").at(-1);
    assert.equal(call.body.every_unit, "months");
    assert.equal(call.body.every_months, 2);
    assert.equal("every_days" in call.body, false);
    assert.equal(call.body.source_net, true);
    assert.match(await $(page, ".since").innerText(), /Every 2 months, counted from/);
    assert.match(await $(page, ".big").innerText(), /-3\.50/);

    await $(page, '[data-act="chart-view"][data-view="bars"]').click();
    await page.waitForTimeout(100);
    const box = async sel => $(page, sel).evaluate(el => { const b = el.getBBox(); return [b.y, b.y + b.height]; });
    const [zero] = await box("#chart .base");
    const [up, down] = [await box('#chart .bar[data-i="0"]'), await box('#chart .bar[data-i="1"]')];
    assert.ok(up[0] < zero && Math.abs(up[1] - zero) < 1, `${up} above ${zero}`);
    assert.ok(down[1] > zero && Math.abs(down[0] - zero) < 1, `${down} below ${zero}`);
    await shot(page, "meter-net");

    await $(page, '[data-act="edit-meter"]').click();
    assert.equal(await $(page, "#f-net").isChecked(), true);
    assert.equal(await $(page, "#f-unit").inputValue(), "months");
    assert.equal(await $(page, "#f-days").inputValue(), "2");
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});

test("a delta meter graphs its own statistics unless the sensor has a last_reset", async () => {
  const { browser, page, errors } = await open();
  try {
    const stats = async () => (await page.evaluate(() => window.__calls)).filter(c => c.ws).at(-1).ws.statistic_ids;
    await addDevice(page, "Fridge");
    await $(page, '.dact [data-act="add-meter"]').click();
    await $(page, "#f-name").fill("Today");
    await $(page, "#f-oid").fill("fridge_today");
    await $(page, '[data-act="period"][data-period="daily"]').click();
    assert.equal(await $(page, "#f-backfill").count(), 1);
    await $(page, "#f-delta").check();
    assert.equal(await $(page, "#f-backfill").count(), 0);
    assert.match(await $(page, "main").innerText(), /starts at 0 now/);
    await $(page, '[data-act="save-meter"]').click();
    await page.waitForTimeout(200);
    assert.deepEqual(await stats(), ["sensor.fridge_today"]);
    assert.match(await $(page, ".cnote").innerText(), /sensor\.fridge_today/);
    await page.evaluate(() => {
      const st = window.__hass.states["sensor.fridge_energy"];
      window.__hass = { ...window.__hass, states:{ ...window.__hass.states, "sensor.fridge_energy":{ ...st, attributes:{ ...st.attributes, last_reset:"2026-12-30T00:00:00-05:00" } } } };
      document.querySelector("magnolia-energy-panel").hass = window.__hass;
    });
    await page.waitForTimeout(700);
    assert.deepEqual(await stats(), ["sensor.fridge_energy"]);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
});
