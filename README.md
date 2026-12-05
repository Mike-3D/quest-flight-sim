# Quest Flight Sim — v0.6.1

A tiny WebXR flight experiment for Meta Quest 3 built with Three.js, deployed as a static site on GitHub Pages. No build step required.

## Run

1. Enable **Settings → Pages → Deploy from a branch → main / (root)**.
2. Open **https://mike-3d.github.io/quest-flight-sim/** over HTTPS in Quest Browser.
3. Press **Enter VR** and accept the browser's VR permission request.

Desktop mode is available on the same URL for basic smoke tests.

## Controls

- **Quest 3 right thumbstick**: yaw (horizontal) and pitch (vertical).
- **Quest 3 left thumbstick up/down**: increase/decrease forward speed.
- **A/X controller button**: reset.
- **Desktop WASD/arrow keys**: yaw/pitch. **Shift+W / Shift+S**: increase/decrease speed. **R**: reset.

This is an arcade prototype, not a physical flight simulation. Head movement and rotation are provided by WebXR and kept separate from aircraft steering.

## Known limitations

- No collisions, landing, sound, or physics.
- The 2D HUD is not visible in immersive VR.
- Source files load Three.js ES modules from a CDN, so an internet connection is required.
- Controller axis mapping is designed for Quest Touch controllers and should be verified on-device.
- WebXR requires a supported browser on HTTPS; GitHub repository URLs are not the game URL.

## Version

v0.1: minimal world, cockpit, flight motion, thumbstick inputs, desktop controls and reset.

- v0.1.1: raised ground stripes and improved depth precision to reduce flicker.

- v0.2: GLB cockpit, mirrored half-shell and seats, seated local XR reference space, fallback cockpit on load failure.

- v0.3: load Exterior_01.glb alongside the cockpit with the same model transform.

- v0.4: streamed procedural terrain, rolling hills, mountain relief, vertex colors and a small grass airstrip; terrain-aware minimum clearance.

- v0.4.1: stronger nearby terrain relief and chunk-count diagnostic.

- v0.5: world-space procedural farmland shader with field boundaries, crop colors and distance-filtered ground detail.

- v0.6: procedural river valley and road surface, simplified point-mass lift, drag, thrust, gravity, banked turns and stall lift reduction. Terrain clearance assist remains enabled.

- v0.6.1: angular-rate dynamics, airspeed-dependent control authority, aerodynamic damping and angle-of-attack stability; neutral stick no longer commands level bank.

- v0.6.2: reversed elevator input, quaternion body-axis rotations, body-relative angle of attack and banked lift projection.

- v0.7: rigid body 6DOF, world velocity, quaternion attitude, individual wing and tail aerodynamic forces and torques, propeller thrust, gravity, fixed 120 Hz physics. Experimental coefficients; ground protection retained.

- v0.7.1: corrected aileron direction, lowered terrain peaks, aircraft-fixed cockpit telemetry display (TAS, AGL, vertical speed, power, AoA, slip).

- v0.7.2: interpolated render pose from fixed 120 Hz physics snapshots; cockpit display repositioned with depth occlusion disabled for debugging; frame-rate and physics CPU timings.

- v0.7.3: lowered cockpit telemetry by 5 cm; increased pitch inertia from 1250 to 2000 and roll inertia from 850 to 1450 kg m², keeping yaw inertia and aerodynamic coefficients unchanged.

- v0.8: P92 manual-based wing geometry, stabilator area, engine power and propeller diameter; approximate power-limited propeller, density variation, clean stall and glide calibration targets, corrected fin lift vector, rudder on left stick X / Q,E, load factor telemetry. Flight mass 550 kg assumed; coefficients, trim and inertia experimental. Flaps not implemented yet.

- v0.8.1: increased experimental yaw-rate damping to reduce Dutch-roll oscillation, without changing rudder authority or introducing heading hold.

- v0.9 experimental online terrain: LINZ aerial imagery and AWS Mapzen Terrarium DEM, XYZ z14, Canterbury origin (-43.38,172.35), 25 streamed tiles, up to 3 concurrent tile pairs, local browser key only. Flat placeholder for pending data; procedural mode via UI. No LOD or seam stitching yet. Attribution: LINZ and contributors; https://github.com/tilezen/joerd/blob/master/docs/attribution.md

- v0.9.1: enabled pointer events on terrain controls; replaced browser prompt with inline key form for Quest compatibility.

- v0.9.2: z16 aerial detail mosaics for nearby z14 tiles (1024 px), z14 overview retained, one detail job at a time; DEM loaded count and min/max heights, network error diagnostics; start moved toward Canterbury foothills (-43.32,171.93). No increase in terrain polygon count.

- v0.9.3: mountain spawn near Bealey in the Waimakariri valley (-43.045,171.632), northwest heading, 450 m AGL after initial DEM arrives. Physics waits for the initial tile attempt; procedural mode unchanged.

- v0.9.4: shared DEM boundary vertices (including four-way corners), neighboring meshes refreshed on load/unload, online terrain radius expanded to 3 tiles (49 total), online fog density 0.00048 and far plane 5400 m. Procedural mode and flight physics unchanged.

- v0.10: experimental nested z12 far terrain with masked z14 coverage and matched near/far edges; z14 near meshes retained; z16 surrounding imagery and z17 center imagery; 20 km far plane and reduced fog. Far loads limited to two concurrent pairs, imagery detail one job. No z18/19 imagery yet.

- v0.10.1: queued terrain mesh refreshes (up to two per frame, soft 1.5 ms budget), streaming checks at 120 ms intervals, fixed-step catch-up up to 100 ms, floating-point accumulator tolerance and LAND CPU telemetry. Unchanged aerodynamic parameters and LOD resolution. Temporary seams possible while queued mesh updates converge.

- v0.10.2: reduced near/far terrain grids from 48 to 24 subdivisions (75% fewer terrain triangles), matching LOD boundary interpolation to coarse grid; cap imagery at z16; XR framebuffer scale 0.85; physics fixed step at twice reported XR refresh rate (180 Hz fallback), with interpolation retained. 20 km view and aerodynamic coefficients unchanged.

- v0.10.3: B/M cycles NORMAL, NO TEXTURES, NO FAR, WIREFRAME, MINIMAL (terrain hidden; cockpit and physics retained); Y/H requests 72/90 Hz when supported by the XR session, A/X reset. Actual reported XR Hz and draw calls in cockpit, triangles in desktop HUD. Diagnostic overrides restored after each render; terrain streaming remains active.

- v0.10.4: experimental refresh-quantized simulation clock with bounded phase correction (SYNC default, right stick click/T toggles RAW); MINIMAL hides aircraft models and terrain, pauses new streaming/rebuild work and shows a lightweight grid for motion reference. In-flight network requests may still finish. No normal-mode graphics reductions.

- v0.10.5: stationary world-space diagnostic grid (6 km, 50 m spacing); AUTO TURN mode after MINIMAL freezes physics and renders a constant 20 deg/s yaw directly from XR callback time, independent of controls and interpolation. Leaving test restores authoritative aircraft state. No normal-mode quality or aerodynamics changes.

- v0.10.6: refresh cycle 72/90/120 Hz when supported; AUTO TURN right stick toggles STEP (constant angle per delivered callback) vs TIME (elapsed callback timestamp), with broad markers for aliasing comparison. Normal flight unchanged.

- v0.10.7: match smooth standalone test renderer settings (MSAA off, opaque framebuffer, XR scale 1, default power preference); RAW timing default; left stick click/P hides diagnostic panel and stops CanvasTexture updates; no hidden DOM HUD updates in XR; normal rendering bypasses diagnostic allocation. Aerodynamics and terrain unchanged.

- v0.10.8: terrain Web Worker decodes DEM, computes shared mesh heights and far indices, assembles HD mosaics with OffscreenCanvas; main thread commits bounded ready work, with synchronous fallback and fewer far mask rebuilds. Base imagery canvas and GPU uploads still on main thread. Physics/LOD quality unchanged.

- v0.10.9: static world default; `?world=dynamic` restores streaming. Static preload pins near/far regions to spawn, waits for terminal tile/HD jobs and worker queues, warms texture and geometry GPU resources before exposing Enter VR, terminates worker, disables all terrain updates after lock. Resets aircraft on XR entry. Network failures are counted, static world may contain placeholders. Far DEM fallback outside near coverage. No changes to flight coefficients or LOD quality.

- v0.10.10: static world only for performance test; request 72 Hz automatically on XR session start, Y/H retries if needed; MSAA enabled, XR scale unchanged; temporary seven-piece unlit cockpit, no cockpit/exterior GLB loads. Flight physics and terrain quality unchanged. Actual refresh rate is reported by the XR session.

- v0.10.11: prominent VR draw calls and triangle count, cumulative average and peak draw calls reset on diagnostic mode changes and XR session transitions. Existing renderer.info counters include both eyes in stereo; no extra render passes. Stable configuration unchanged.

- v0.10.12: XR frame recorder (8192 samples, typed array), XR callback timestamps, wall arrival intervals, per-phase CPU times, aircraft angular increments, physics steps, panel flags, manual judder markers, mode and actual refresh. Right trigger marks, left trigger toggles optional live graph. Capture continues with panel off; post-XR report and JSON export. No GPU timing or compositor counters. Flight and static terrain unchanged.

- v0.10.13: live frame timing graph shown by default on entry to VR, with time and millisecond labels, color legend, draw calls and triangle count. Left trigger switches to flight data; left stick hides panel. Cache-busted main.js URL.

- v0.10.14: original Cockpit_01 and Exterior_01 GLB restored, including original mirrors/transform. Wait for model loads and warm up model textures and geometry before static world ready. HUD reduced from 768x512 to 256x128, refresh at most 1 Hz, skip unchanged text, live graph off by default; trace still records every XR frame. Static terrain, 72 Hz request, MSAA and physics unchanged.

- v0.10.15: Dynamic terrain streaming restored by default; ?world=static retains locked world for comparison. Both modes preload initial terrain and original GLBs before enabling VR; dynamic retains worker and resumes streaming. Y/H toggles actual 72/90 Hz (72 requested on entry). Reduced HUD unchanged. Trace includes world mode.

- v0.10.16: immutable HUD glyph atlas, UV updates, geometry-only VR trace graph; independent red/green terrain GPU upload lamp with 250 ms hold. Photo textures reused by dimensions, eight 256² and two 1024² spare allocations prewarmed in dynamic mode; one 64 KiB stripe per frame via copyTextureToTexture, old photo retained until finished. Pool exhaustion can allocate in flight; trace records allocation/upload bytes. Experimental linear filtering without mipmaps. Initial terrain and original aircraft retained.

- v0.10.17: mipmapped terrain restored, mip generation only on final stripe using Three copyTextureToTexture. Continuous synthetic upload stress, two preallocated 256² textures, right grip/U cycles OFF / 64 KiB per frame / 256 KiB per frame; ?upload=1 starts 64 KiB. Static world isolates test from terrain streaming; trace records synthetic bytes, mip generations and mode. No network or texture allocation during synthetic test.

- v0.10.18: cabin/exterior opaque mesh dynamic directional shadow map 1024² PCF, 12 m coverage following aircraft with fixed world sun direction. No terrain shadows. Left grip/L toggles shadow updates and receiving; prewarm both variants before VR. Trace adds shadow state. 72/90 Hz, pooled photo uploads and stress tests retained.

- v0.10.19: switch to Cockpit_02.glb, retaining previous positioning, named-node mirroring, Exterior_01, shadows and performance settings. Original asset remains in repository.

- v0.10.20: maximum supported anisotropic filtering for Cockpit_02 material textures, trilinear mip filtering for uncompressed maps. Optional ?af=off comparison and ?foveation=off for fixed foveation disabled. Terrain and framebuffer scale unchanged; texture configuration applied before warmup.

- v0.10.21: adjustable negative cockpit base-color mip LOD bias via shared shader uniform (no texture reupload or shader recompilation on adjustment). Both triggers together / K cycle 0, -.5, -1, -1.5, -2, -3, -4; default -1, optional ?lod=0 etc. HUD and trace show bias. Other maps, terrain and foveation unchanged.

- v0.10.22: fixed cockpit base-color mip LOD bias -1, maximum supported anisotropy, trilinear mip filtering and linear magnification. Removed live LOD cycling, restoring independent trigger actions. Terrain, shadows and XR settings unchanged.

- v0.10.23: reduce cockpit base-color negative mip LOD bias to -0.5 to mitigate texture shimmer; retain maximum anisotropy and trilinear filtering. No other rendering or physics changes.

- v0.10.24: load Cockpit_03.glb (3,689,428 bytes, WebP export) via existing GLTFLoader; preserve cockpit transforms, mirroring, shadows, maximum anisotropy and -0.5 base-color mip bias. No other rendering changes.

- v0.10.25: independent cockpit/exterior loading, optional Draco and Meshopt decoders, visible exact model-loading error on desktop, fallback cockpit retained on failure. Binary Cockpit_03 not inspected; decoder requirements unconfirmed.

- v0.10.26: inspected uploaded Cockpit_03 GLB: EXT_texture_webp required, no Draco/Meshopt, invalid texture entries 4/5/10/12 lacking image sources. GLTFLoader beforeRoot plugin strips only material references to source-less textures; valid WebP/ORM retained. Missing compass normal/AO, altimeter AO and vertical speed AO use material defaults until re-export.

- v0.10.27: freeze initial flight until XR entry (desktop flight opt-in ?desktop=1), clear preload lamp on readiness/entry, retain near base photos and recycle HD maps outside the 3x3 detail ring, prewarm 32 256² and 2 1024² spares, no new photo GPU allocations after readiness (pool exhaustion skips imagery). Procedural sky/ground reflection map PMREM generated once before VR; scene.environmentIntensity=.8. Dynamic still uploads as aircraft changes tile. Static remains upload-free except explicit stress test.

- v0.10.28: reflection environment lower hemisphere is darker and almost neutral gray (#62635f, previously #777d5c); sky and intensity unchanged. Default shadow map 2048² with PCF radius 4.5 texels, compared to 1024²/radius 2 previously. Optional ?shadowSize=1024 restores previous shadow settings for A/B. Same 12m coverage, biases and pre-VR warmup.

- v0.10.29: darker neutral lower reflection hemisphere (#454643); Exterior_02.glb replaces Exterior_01. Animate Cockpit_03 SpeedNeedle quaternion every frame using simulated speed converted to knots, piecewise calibration estimated from actual 512² dial artwork, local +Z rotation about authored pivot. No texture updates. Uses simulated true airspeed, not density-corrected IAS.

- v0.10.30: animate Cylinder006 RPM (estimated 2000–5500 RPM from throttle, damped), AltitudeNeedle and I_alt_arrow_10K (1000/10000 ft per turn, world elevation), I_vert_speed (±2000 ft/min, damped), Throttle and Cylinder011 (synchronized +Z translation, estimated 45mm travel). Node orientations and dial artwork inspected from uploaded Cockpit_03. No new draw calls or texture uploads. Instrument calibration to be verified on Quest.

- v0.10.31: throttle travel increased 45 to 65 mm, Stick animated in authored parent axes from roll/pitch controls (estimated ±15°), near 3×3 HD imagery increased from z16/1024² to z17/2048² with matching preallocated pool, 64 KiB/frame transfers retained. ?hd=16 restores previous imagery. Stick pivot and signs require VR verification.

- v0.10.32: reverse visual Stick roll, preserve pitch and physics. XR presenting state also starts flight independent of sessionstart event. HUD distinguishes LOADING WORLD / WAIT VR / AUTO TURN; preload status shows GPU stripe progress and outstanding requests. Desktop flight remains opt-in ?desktop=1. Actual freeze cause unconfirmed.

- v0.10.33: optional WebXR hand-tracking; procedural controller gloves and tracked joint/segment hands in cameraRig reference space, no external assets or texture updates. Prewarm geometry before VR, hide absent poses and diagnostic minimal modes. ?hands=off disables visuals. Existing flight controls unchanged; optical hand tracking is visual only.

- v0.10.34: standard generic-hand skinned GLBs for optical hand tracking, preload local assets/hands first and CDN fallback; 25 joint transforms per hand, shared Lambert glove material. Procedural controller gloves remain, and optical fallback remains. ?hands=procedural compares old geometry.

- v0.10.35: temporary default HD z16/1024² (optional ?hd=17). Hold A+X together 0.5s to toggle application input mode; real optical tracking is still controlled by Quest OS. Automatically accepts tracked right hand if right controller disappears. Pinch thumb/index near Stick handle to grab; 75 mm relative motion maps to full roll/pitch; release pinch to neutral. Colored grip marker and HUD state. Controller throttle/rudder unchanged, no optical throttle yet. A/X reset disabled to avoid chord conflict. Geometry bounds used to estimate grip location; calibration requires Quest test.

- v0.10.36: attach gripIndicator only after cameraRig initialization; fixes startup ReferenceError. All hand interaction and HD1024 settings retained.

- v0.10.37: remove A+X mode chord, restore A/X reset and automatic optical source selection. Left optical pinch controls Stick, right pinch controls nearest Throttle/Cylinder011 with retained power on release. 105mm stick travel, 9% deadzone, 125ms aerodynamic input smoothing, pitch/roll inertia increased and control authority reduced, additional damping. ?flight=classic restores previous aerodynamic parameters and direct input (new hand mapping retained). Hand locations estimated from geometry, require headset test.

- v0.10.38: remove optical stick 9% center deadzone; continuous linear input across center, retain 105mm travel and previous aerodynamic smoothing/inertia. Controller deadzone unchanged.

- v0.10.39: aircraft-fixed 34mm seat adjustment marker, either optical hand pinch; inverse translation and wrist yaw rotate the XR rig around initial pinch point; bounded travel and ±45° yaw, mutually exclusive with flight control grabs. Reset seating on new XR session. Marker position estimated (0,.79,-.28) in aircraft coordinates; headset calibration needed. Existing stick axes transformed to aircraft coordinates after seat yaw.

- v0.10.40: pitch authority increased from .12 to .20 pull/.15 push (classic remains .18); seat translation and wrist yaw gain .35; left stick accepts whole-hand curl of 3+ fingers as well as pinch, with hysteresis. Skinned hand joint positions/quaternions filtered at 40ms, reset on missing pose or input source switch; ?handfilter=off for raw comparison. Existing physics smoothing and roll unchanged. Gesture thresholds and visual filtering require headset validation.

- v0.10.41: seat adjustment translation/yaw gain .65 (was .35, original 1.0). For single-mesh attached hand skeletons, cancel world transform in double-precision CPU arithmetic before Float32 bone palette upload; identity GPU bindMatrixInverse avoids world-coordinate cancellation during skinning. CPU applyBoneTransform retains original semantics. ?handskin=world restores old skinning for A/B, ?handfilter=off still disables tracking smoothing. Suspected distance-dependent precision artifact; not yet confirmed on headset.
