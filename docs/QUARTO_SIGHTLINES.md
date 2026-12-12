# Quarto · Chase view

## What to look for

From the rear, how easy is it to tell which side assemblies have folded? Start in SPREAD, select **Chase view**, then hold **Shift** or press **Hold to fold**. Release halfway through to reverse the motion. Try the same angle with **Inspect** and **Play** for a close look.

- A **folio** is one complete side assembly. Paired stripes mark each outer leaf. The short marks next to its root stay on the inner leaf. The print follows the moving faces across the joint. A fixed camera makes the width change readable even at Game speed.
- The marks use the Hush Basin palette in WebGL 2. **BODY OFF**, section views, lock focus, diagnostics, the Accepted palette and `?lighting=flat` omit the finish. The meter grid and two pairs of floor marks provide scale. The small dial marks are decorative.
- **Fit** resets the chase framing. For a different angle, drag to orbit or use the camera panel. Exit Chase to return to a fitted three-quarter view. The rear view is a comparison angle for Quarto. Hush Basin has its own simplified rig and moving camera.

The hold gesture borrows the existing Game profile (0.24 s to fold and 0.20 s to spread). The same frame-time clamp applies, so a slow renderer can take longer. Ordinary Play retains the selected profile. Scrubbing cancels an active gesture, and a late key release cannot overwrite a new pose.

## Rendering

The existing Babylon input clock still samples the camera once per tick. A stationary scene with no pending changes skips the scene draw. A pose, palette, visibility, resize, camera input or context restoration requests a new frame. The renderer waits for pending shaders before leaving the image at rest. The directional shadow map is reused while only the camera moves. A camera change alone leaves its light-space bounds unchanged.

The WebGL 2 finish is a material plug-in on the Hush Basin clones and the tiled floor. It reads local leaf coordinates and the existing surface normals. No extra machine meshes or UV edits are needed. The default software tier, `?lighting=gallery`, uses one grid tile without a shadow map or ambient occlusion. Studio and Lite retain their lighting passes. Explicit `?lighting=flat` still selects the original floor and material treatment.

## Files and evidence

Base revision `b4c6715`. Changed files under `explore/body-shell-03/` are listed below.

| File | Responsibility |
| --- | --- |
| `src/presentation/surfaceFinish.ts` | Folio markings, reflected light and stage shading |
| `src/presentation/palette.ts` | Install the optional finish on the cached variants |
| `src/presentation/lighting.ts` | Software tier and shadow reuse |
| `src/presentation/renderOnChange.ts` | Camera sampling and redraw requests |
| `src/scene/createScene.ts` | Chase framing, input transitions, render invalidation |
| `src/ui/createUI.ts`, `src/style.css` | Controls, endpoint widths and appearance |
| `tests/viewer-readability.spec.ts` | Chase framing, release behavior and redraw coverage |

The repository README, changelog and this report document the change. Sources consulted include the current-state and nomenclature notes, the FO1 and BA1 decisions, the return notes, existing camera captures and tests, and the Hush Basin palette record. No historical evidence or proof artifact was overwritten.

**Authority participation by this change is none.** MT1-S5HR3R1, the geometry, mappings, timings, registration IDs, capture rules and checked API are unchanged. The UI uses the presentation pose path. H1 still awaits director disposition.

## Validation notes

For the redraw comparison, instrument WebGL 2's draw calls before loading the viewer in Chromium. Leave the machine paused in SPREAD, wait for shader compilation and count additional draws over 1.5 seconds. Both measurements used the same software renderer. The baseline came from the accepted checkout before changes.

| Measurement | Accepted | Candidate |
| --- | ---: | ---: |
| Draws for one complete default SPREAD frame | 452 | 410 |
| Draws while paused for 1.5 s | 13,560 | 0 |

The per-frame difference comes from replacing 42 separate grid boxes with the floor texture. The paused count measures work avoided. It cannot establish a frame rate, power saving or device speedup. A separate forced Studio run also recorded zero draws at rest. An early attempt woke on the projection changes made by the ambient-occlusion pass. Tracking the actual orbit and target fixed that loop.

The single-file preview was built from the presentation source with Vite's inline dynamic imports. It loaded from a local file in Chromium with no HTTP requests. Touch emulation covered 320 × 640, 390 × 844, 844 × 390 and 1024 × 768. All four exercised hold, drag off the target and release. The pose returned to SPREAD with the certificate still absent and stale. The tests produced temporary browser captures and logs. The committed regression cases check both endpoints in frame, late release after scrubbing, idle frames and wake-up behavior.

### Checks run

- The presentation package's `npm run build` passed TypeScript and Vite. Vite still reports a large entry chunk, approximately 1.87 MB minified and 478 KB gzipped. The isolated `node tools/verify-palette.mjs` checks passed.
- Across the focused Playwright runs, 43 distinct checks passed. These covered the shell and surface verifier, playback clocks, Game playback, initial state, phase labels, direct input, selection, the shader and source freeze, diagnostics, lighting and the two new cases. The first broad selection passed 38 of 40. Chromium targets crashed during Game playback and the certified pose comparison. Both tests passed on rerun. The separate three-case interaction run passed, and the final five-case group covering Chase view, redraw, responsive controls, lighting and Game speed passed.
- The historical comparison ran the existing checked path and matched the rendered inventory at poses 0.30, 0.86, 0.94, 0.998 and 1. It took about two minutes in this container. The cold certification cost remains a limitation for Diagnostics. There is no change to that path.
- Coverage was selected for these presentation changes. The full engineering suite, the long camera trace matrices and the 101-pose fit sweep were not rerun. No physical device, native game or public deployment was tested. Real hardware performance and visual parity across browsers remain open.
