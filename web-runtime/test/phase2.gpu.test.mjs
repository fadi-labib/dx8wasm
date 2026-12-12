// SPDX-License-Identifier: GPL-3.0-or-later
// Headless GPU smoke: build the wasm smokes, load each in Chromium (SwiftShader),
// assert the read-back pixel. Ordered gl -> platform -> d3d8 to isolate failures.
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { resolveUnder } from '../../scripts/lib/static-path.mjs';
import { statSync, existsSync, writeFileSync, createReadStream } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, '..', '..');
const buildDir = join(repo, 'build', 'emscripten');
const MIME = { '.js': 'text/javascript', '.wasm': 'application/wasm', '.html': 'text/html' };

// Build (sources emsdk, runs cmake). Fails the test loudly if the toolchain is missing.
execFileSync('bash', [join(repo, 'scripts', 'build-wasm.sh')], { stdio: 'inherit' });

// Each smoke: [ jsFile, expectedRGBA ]. Only run those that built.
const SMOKES = [
  ['gl_smoke', [51, 102, 153, 255]],
  ['platform_smoke', [51, 102, 153, 255]],
  ['d3d8_smoke', [51, 102, 204, 255]],   // 0xFF3366CC -> R=51 G=102 B=204
  ['abi_smoke', [1, 0, 0, 255]],         // full-ABI vtable dispatch (low/mid/high slots)
  ['lit_tex_smoke', [128, 128, 128, 255]], // lit + textured (modulate): litColor(0.5,1,1)*tex(1,0.5,0.5)
  ['drawup_smoke', [255, 0, 255, 255]],       // DrawPrimitiveUP (user-pointer strip), no VB
  ['surface_smoke', [255, 0, 0, 255]],         // texture upload via surface path (CreateImageSurface+CopyRects+GetSurfaceLevel)
  ['dxt_smoke', [255, 0, 0, 255]],             // DXT1 (S3TC) compressed texture decode
  ['texfmt_smoke', [255, 0, 0, 255]],          // 16-bit A4R4G4B4 texture decode (terrain rainbow-noise fix)
  ['draw_smoke', [51, 204, 102, 255]],   // FVF quad, 0xFF33CC66 -> R=51 G=204 B=102
  ['draw_tex_smoke', [128, 128, 64, 255]], // diffuse(.502,1,1) * texel(1,.502,.251) modulate
  // The ONLY cover for Unlock's partial-range upload (glBufferSubData). Every other smoke here
  // locks a whole buffer and so takes the glBufferData respecify branch -- which is why all 24 of
  // them stayed byte-identical across the change that introduced the sub-range path (GT-09; the
  // GT-nn / AB-nn IDs are lessons in the Generals integration repo's results docs).
  // Internally checked: a full-buffer write of red, then a sub-range write of green over the right
  // half only. Left must stay red (bytes outside the lock survived) and right must be green (the
  // locked range landed at the right offset). A zeroed offset inverts the halves; a lost remainder
  // kills the red. Reports the [1,0,0,255] pass sentinel, or report_error with which half failed.
  ['buffer_range_smoke', [1, 0, 0, 255]],
  // The gauges OVER that path (GT-11: "validated" is not "gated"). Asserts a real once-per-
  // second emission drained in-process: a correct whole+sub-range window must read
  // gl.buf_waste_ratio exactly 1.0, and a fresh buffer whose FIRST lock is a sub-range must
  // read exactly 2.0 -- the first upload is whole-buffer by correctness (AB-13), so the
  // "gauge can report waste" half can never rot into vacuity. Spends ~2.2 s busy-waiting
  // across two emission windows; that is the price of testing the emission path rather than
  // a hook that would duplicate its math. Internally checked, [1,0,0,255] pass sentinel.
  ['buffer_gauge_smoke', [1, 0, 0, 255]],
  // Slots (0-based): [0] rsTopTss = RS(3, same D3DRS_FILLMODE token hit 3x to
  // exercise telemetry coalescing) + TOP(1) + TSS(1) = 5; [1] formats = 1;
  // [2] cbCount = 4 (once per distinct token, dedup unaffected by the repeat);
  // [3] sawCoalescedTelemetry = 1 — independently asserted; coverage_smoke.cpp
  // fails loudly via report_error before reaching this tuple unless the drained
  // NDJSON contains exactly one counter record for the repeated token carrying
  // delta 3 (not three records of delta 1), so this slot cannot pass on a false
  // coalescing report by riding another slot's value or the ±2 tolerance below.
  ['coverage_smoke', [5, 1, 4, 1]],
  ['accepted_states_smoke', [1, 0, 0, 255]],   // accepted-without-acting states don't count; unexpressible ones still do
  ['vertexblend_smoke', [1, 0, 0, 255]],       // D3DFVF_XYZB1-5 is now instrumented (was unmeasurable)
  ['fogmode_smoke', [1, 1, 1, 1]],             // fog-mode transitions are recorded; coverage untouched
  ['caps_query_smoke', [1, 0, 0, 255]],        // capability queries agree with the texture path
  ['honest_stubs_smoke', [1, 0, 0, 255]],      // unimplemented entry points refuse, never lie
  ['telemetry_smoke', [4, 1, 1, 1]],           // ring: 4 lines (log/counter/span/gauge), span ms exact, post-flood drain exact+dropped>0, fully drained after
  ['render_state_smoke', [153, 51, 102, 191]], // 50% red over blue bg (depth/cull/alpha checked internally)
  ['light_smoke', [153, 102, 51, 255]],        // directional diffuse: matDiff * lightDiff(0.6,0.4,0.2) at N·L=1
  ['matsource_smoke', [255, 0, 0, 255]],       // COLOR1 material source: lit diffuse from red vertex, not white material
  ['normal_smoke', [64, 64, 64, 255]],         // world-transformed normal: RotZ90 turns +X normal ⊥ to light -> ambient only
  ['multilight_smoke', [153, 102, 102, 255]],  // two directional lights sum: (0.5,0.1,0)+(0.1,0.3,0.4)=(0.6,0.4,0.4)
  ['point_light_smoke', [227, 227, 227, 255]], // point light, hitDot 0.943 * atten 0.943 = 0.889
  ['spot_light_smoke', [144, 96, 48, 255]],    // spot inside cone: diffuse(0.6,0.4,0.2) * hitDot 0.943
  ['fog_smoke', [128, 0, 128, 255]],           // linear fog: mix(blue, red, 0.5) at eye-depth 0.5
  ['specular_smoke', [204, 204, 204, 255]],    // Blinn specular N·H=1: matSpec(1) * lightSpec(0.8)
  ['rhw_smoke', [0, 255, 0, 255]],             // pre-transformed screen-space quad, right-half green
  ['rhw_pixel_center_smoke', [0, 255, 0, 255]], // D3D pixel centres: a 1px quad at 9.5..10.5 lights pixel 10, not 9
  ['rhw_texel_exact_smoke', [64, 64, 64, 255]], // a 1:1 UI piece blit reproduces its LAST texel column exactly (no seam from the atlas neighbour)
  ['xyz_texel_exact_smoke', [64, 64, 64, 255]], // same through Render2D's real path: clip-space XYZ + identity matrices + the -0.5 bias; a transparent atlas neighbour must not halve the edge alpha
  ['resource_contract_smoke', [1, 0, 0, 255]], // DXT surface pitch is block-based; out-of-range buffer Lock refuses; GetTexture honours Stage
  ['index32_smoke', [0, 255, 0, 255]],         // a D3DFMT_INDEX32 buffer through DrawIndexedPrimitive is read as 32-bit indices, not u16 pairs
  ['strip_smoke', [0, 255, 255, 255]],         // triangle strip (primCount 2 -> 4 indices) fills the quad
  ['combiner_smoke', [128, 128, 128, 255]],    // D3DTOP_ADD: tex(0.3,0.2,0.1) + diffuse(0.2,0.3,0.4)
  ['compat_smoke', [1, 0, 0, 255]],            // compatlib Tier 0 timing self-test (no GL)
  ['compat_file_smoke', [1, 0, 0, 255]],       // compatlib Tier 1 file/dir/memory self-test (no GL)
  ['compat_sys_smoke', [1, 0, 0, 255]],        // compatlib Tier 2 module/thread/registry self-test (no GL)
  ['compat_d3dx_smoke', [1, 0, 0, 255]],       // compatlib Tier 3 D3DX math self-test (no GL)
  ['determinism_smoke', [1, 0, 0, 255]],       // same sequence twice in-process digests identically
  ['opfs_smoke', [1, 0, 0, 255]],              // OPFS read protocol: window chunking, EOF short reads, bad index
];

const server = createServer((req, res) => {
  const file = resolveUnder(buildDir, req.url);   // confined to buildDir; null = 404
  let st; try { if (!file) throw 0; st = statSync(file); } catch { res.writeHead(404).end(); return; }
  res.writeHead(200, { 'Content-Type': MIME[file.slice(file.lastIndexOf('.'))] || 'application/octet-stream',
    'Content-Length': st.size });
  createReadStream(file).pipe(res);
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

let browser;
try {
  browser = await launchChromium();
  // Optional: name one or more smokes on the command line to run only those (a TDD loop on a
  // single fixture). No arguments = the full suite, which is what ci.sh runs.
  const only = new Set(process.argv.slice(2));
  const run = only.size ? SMOKES.filter(([n]) => only.has(n)) : SMOKES;
  assert.ok(run.length > 0, `no smoke matches ${[...only].join(', ')}`);
  for (const [name, expected] of run) {
    assert.ok(existsSync(join(buildDir, `${name}.js`)), `${name}.js was not built`);
    writeFileSync(join(buildDir, `${name}.html`),
      `<!doctype html><canvas id=canvas width=4 height=4></canvas>` +
      `<script>var Module={canvas:document.getElementById('canvas')};</script>` +
      `<script src="${name}.js"></script>`);
    const page = await (await browser.newContext()).newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(`${base}/${name}.html`);
    const r = await page.waitForFunction(() => window.__gpu, null, { timeout: 30000 }).then((h) => h.jsonValue());
    assert.ok(!r.error, `${name}: ${r.error}\n${errors.join('\n')}`);
    for (let i = 0; i < 4; i++) assert.ok(Math.abs(r.pixel[i] - expected[i]) <= 2,
      `${name} pixel[${i}] = ${r.pixel[i]}, expected ~${expected[i]}`);
    console.log(`ok — ${name} cleared to [${r.pixel}]`);
    await page.close();
  }
} finally {
  await browser?.close();
  server.close();
}

async function launchChromium() {
  const args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  for (const opts of [{}, { channel: 'chrome' }, { executablePath: '/usr/bin/google-chrome' }]) {
    try { return await chromium.launch({ headless: true, args, ...opts }); } catch { /* next */ }
  }
  throw new Error('could not launch Chromium');
}
