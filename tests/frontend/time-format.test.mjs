// Times in the panel follow the time format in the user's Home Assistant profile,
// and show in 24-hour form when that setting can't be read.
// Run: node --test "tests/frontend/*.test.mjs"   (needs Playwright with Chromium)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const PANEL = readFileSync(new URL("../../custom_components/magnolia_energy/frontend/magnolia-energy-panel.js", import.meta.url), "utf8");

test("clock times follow Home Assistant's time format, 24-hour by default", async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ locale:"en-GB", timezoneId:"America/Toronto" });
    await page.setContent("<!DOCTYPE html><html><body></body></html>");
    await page.addScriptTag({ content:PANEL });
    const fmt = locale => page.evaluate(locale => {
      const el = document.createElement("magnolia-energy-panel");
      el._hass = { language:locale?.language || "en", locale, config:{ time_zone:"America/Toronto" }, states:{} };
      const at = iso => el._time(new Date(iso));
      return [at("2026-12-24T05:00:00Z"), at("2026-12-24T18:30:00Z"), el._midnight];
    }, locale);
    assert.deepEqual(await fmt(undefined), ["00:00", "13:30", "00:00"]);
    assert.deepEqual(await fmt({ language:"en", time_format:"24" }), ["00:00", "13:30", "00:00"]);
    assert.deepEqual((await fmt({ language:"en", time_format:"12" })).map(s => s.replace(/\s/g, " ")), ["12:00 AM", "1:30 PM", "12:00 AM"]);
    // "As the language does": English uses AM/PM, German doesn't.
    assert.deepEqual((await fmt({ language:"en", time_format:"language" })).map(s => s.replace(/\s/g, " ")), ["12:00 AM", "1:30 PM", "12:00 AM"]);
    assert.deepEqual(await fmt({ language:"de", time_format:"language" }), ["00:00", "13:30", "00:00"]);
    // "As the system does": the browser here is en-GB, which uses 24-hour time.
    assert.deepEqual(await fmt({ language:"en", time_format:"system" }), ["00:00", "13:30", "00:00"]);
  } finally { await browser.close(); }
});
