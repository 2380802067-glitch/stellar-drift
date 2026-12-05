// The survey scan: one pulse that charts every site it reaches and surveys the ones
// close enough to read properly. Charting puts a site on the star map; surveying it
// pays credits and samples and writes the discovery into the log.
import { SCAN } from './config.js';
import { siteValue } from './world.js';
import { LOG_GOOD, LOG_INFO } from './log.js';

function burst(state, x, y, color, count) {
  for (let i = 0; i < count; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const speed = 30 + Math.random() * 90;
    state.sparkles.push({
      x, y, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed,
      life: 0.6 + Math.random() * 0.6, maxLife: 1.2, color,
    });
  }
}

/**
 * Fire a scan if one is ready. Returns what it found ({charted, surveyed}) or null
 * when the scanner is cooling down, out of fuel, or the mission is over.
 */
export function surveySite(state) {
  if (state.status !== 'playing' || state.scanCooldown > 0 || state.fuel < SCAN.cost) return null;
  state.scanCooldown = SCAN.cooldown;
  state.scanPulse = 0.001;
  state.fuel = Math.max(0, state.fuel - SCAN.cost);
  const found = { charted: [], surveyed: [] };
  for (const site of state.sites) {
    const d = Math.hypot(site.x - state.ship.x, site.y - state.ship.y);
    if (d > SCAN.radius + site.radius) continue;
    if (!site.charted) {
      site.charted = true;
      found.charted.push(site);
      state.log.add(`Charted: ${site.name} — ${site.type}.`, LOG_INFO, state.elapsed);
    }
    if (!site.surveyed && (site.kind === 'planet' || site.kind === 'anomaly') && d < SCAN.surveyRadius + site.radius) {
      site.surveyed = true;
      const value = siteValue(site);
      state.credits += value.credits;
      state.samples += value.samples;
      state.surveyedCount += 1;
      found.surveyed.push(site);
      burst(state, site.x, site.y, site.color, 14);
      state.log.add(
        `Surveyed ${site.name} — +${value.credits} cr, ${value.samples} samples. (${state.surveyedCount}/${state.totalSites})`,
        LOG_GOOD, state.elapsed,
      );
    }
  }
  return found;
}
