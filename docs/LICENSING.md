# Licensing

**Default: dx8wasm is GPL-3.0-or-later, uniformly, across every component.**

*Changed 2026-12-12 from GPL-3.0-only to GPL-3.0-or-later by the sole copyright holder, to match
the SPDX identifier the GeneralsX engine carries. Releases up to v0.2.0 were published as
GPL-3.0-only and remain available under that license.*

This default is a deliberate choice for simplicity and safety — but whether it's
*legally required* depends on one thing: **do we copy EA/GeneralsX code, or only
reference it?**

- **If we extract EA/GeneralsX source** (copy code into our tree), those files are
  GPLv3 derivatives. GPLv3 is strong copyleft — they can only be conveyed under
  GPLv3, can't be relicensed (we don't hold the copyright), and EA's §7 terms
  attach. A build linking them is GPLv3, full stop.
- **If we stay an independent reimplementation** (read/reference GeneralsX/Lolendor, reimplement against
  the D3D8 API — which is Microsoft's, not EA's — and copy zero lines), the SDK is
  **not EA-derived** and we're free to license it however we want, including
  permissively. Copyright covers expression, not behavior or APIs.

**Corrected 2026-12-24.** Earlier versions said that nothing here was copied. That was wrong.
The capability table (`runtime/d3d8webgl/caps_fill.h`) and parts of `asset-tools/pack.py` are ported from
Lolendor/Generals-WebAssembly, and some texture and raster-state code follows that project; see
[`THIRD_PARTY_LICENSES.md`](../THIRD_PARTY_LICENSES.md). Those components are therefore GPL-3.0 because they
have to be. No files were extracted from EA or GeneralsX directly. See [Does this bind the SDK?](#does-this-bind-the-sdk).

- Full license text: [`LICENSE`](../LICENSE) (GNU GPL v3, 29 June 2007).
- EA's additional terms: [`EA_ADDITIONAL_TERMS.md`](../EA_ADDITIONAL_TERMS.md).

## Does this bind the SDK?

The trigger for GPL + EA §7 is **copying/deriving code**, not reading it.

| What we do with EA/GeneralsX | SDK is EA-derived? | SDK license |
|---|---|---|
| **Reference** — learn, reimplement independently, copy nothing | No | Our choice (permissive possible) |
| **Extract** — copy any EA/GeneralsX source | Yes | GPL-3.0-or-later + §7, non-negotiable |

**Always true regardless:** a *consuming game* compiles EA's actual GPLv3 game
source, so the **shipped game is always EA-derived** — GPLv3 + §7 bind it even if
our SDK copies nothing. dx8wasm exists to run that game, so §7 is always in
play downstream; it only reaches *the SDK itself* if we extract.

## SPDX header convention

Every source file carries, at the top:

```
SPDX-License-Identifier: GPL-3.0-or-later
```

Should a file ever be extracted, it **also keeps its upstream copyright header verbatim**
and adds a dx8wasm provenance annotation (`// dx8wasm @extract/@fix <author> <date>`, see
`PORTING_METHOD.md` §6) so changes stay upstream-mergeable.

## EA Section 7 additional terms (must propagate)

EA attached further terms under GPL §7. They travel with any **EA-derived** code —
so they bind the SDK *if we extract*, and they **always** bind a consuming game.
In short — you must:

- **not** use "Command & Conquer" or any EA trademark, or imply EA affiliation;
- include the copyright notice **and** these terms on any propagation/conveyance;
- mark modified versions as modified and not misrepresent their origin;
- indemnify EA if you assume contractual liability to downstream recipients.

Full wording in [`EA_ADDITIONAL_TERMS.md`](../EA_ADDITIONAL_TERMS.md).

## Practical consequences

- **We ship the SDK as GPL-3.0-or-later by default.** A game shipped on it is a GPLv3
  derivative (it compiles EA's source) and must comply: convey complete
  corresponding source, license the combined work GPLv3-compatibly, keep all
  notices, and carry EA's §7 terms.
- **Game assets are never covered.** They remain the game owner's / publisher's
  copyright. dx8wasm never bundles or redistributes assets — users bring their
  own, as with the reference port.
- **Permissive relicensing is not available for `d3d8webgl` or `asset-tools` as they stand**, because they contain
  ported GPL-3.0 code. Other components would need a file-by-file origin check first.

## Provenance

Two upstreams matter for copyright and attribution, both **GPL-3.0-or-later** and
both carrying EA's §7 terms verbatim:

- **EA** — original *Generals / Zero Hour* source (GPLv3, Feb 2025). The root.
- **fbraz3/GeneralsX** — the cross-platform port that preserves
  EA's GPLv3 + §7 notices. This is our authoritative derivative upstream; keep
  its copyright on any file extracted from it and mirror fixes back where useful.

**Lolendor/Generals-WebAssembly** is a third-party web port further down
the chain (EA → GeneralsX → Mac/iOS → Lolendor). The
WebGL2 approach was studied from it, and the capability table and parts of the packer are ported from it, so it **is**
credited (`THIRD_PARTY_LICENSES.md`). It derives from EA's engine, so anything taken from it
stays GPL-3.0. We did not audit its per-file
provenance, so prefer re-deriving
the web layer against GeneralsX + EA + the D3D8 spec over copying Lolendor, and credit the places that follow it.

Before extracting any file, confirm it carries EA's original GPL notice (and
GeneralsX's, if from that tree). If a downstream fork stripped it, restore it
from EA/GeneralsX upstream rather than extracting a header-less copy.

## Third-party dependencies

What the SDK actually links or vendors today is small: **SDL3** (zlib, via the
Emscripten port) and **brotli-wasm** (Apache-2.0, vendored under
`web-runtime/vendor/brotli/`). Two reference sources need care even though no code
is copied from them:

| Reference | License | Rule |
|---|---|---|
| DXVK (`d3d9_fixed_function.cpp`) | zlib | We model *behavior*, don't copy. If any line is copied verbatim, that file also carries the zlib notice. |
| Wine `wined3d` | **LGPL-2.1** | Behavioral cross-check **only**. Never paste wined3d code — pasting pulls LGPL text into a file. Read for understanding, reimplement. |

The full inventory, including what earlier plans listed but never pulled in, is
[`THIRD_PARTY_LICENSES.md`](../THIRD_PARTY_LICENSES.md).
