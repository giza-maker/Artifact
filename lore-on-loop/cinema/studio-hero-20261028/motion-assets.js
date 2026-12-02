import { SCENES } from './scene.js';

// Art approval does not approve motion, compositing, projection or paid generation.
// Grades: 'approved-for-integration' (owner approved) and 'prototype-proof' (works, honest about its limits, not approved art).
export const GRADES = ['approved-for-integration', 'prototype-proof'];
export const MOTION_ASSETS = {
  revision: '2026-10-28-microdrama-hug-and-kiss',
  compositions: {
    // Desktop calibration is the measured panel trace plus the measured head rig, both prototype-proof.
    desktop: { libraryId: 'libfile_d2d710caa0a08191b9865cf1c2bdc00b', sha256: 'de140a764cfa4bb0927ac1a324618193e5eb95c06f3372d4441740a65c379b41', calibration: { approval: 'prototype-proof', basis: 'worlds/desktop/panels.json (ridge trace) and rig/desktop/rig.json', ownerApproved: false } },
    portrait: { libraryId: 'libfile_51ce3ec7bb208191b5a34882331faaea', sha256: '30e76674822ade9b28b5bb93091b5ffaf79bc06b057cd0198f44e624ab6c8f37', calibration: null }
  },
  head: {
    yawProof: null,
    // One continuous rig per layout (not per world). Portrait has no rig yet.
    desktop: {
      approval: 'prototype-proof',
      compositionSha256: 'de140a764cfa4bb0927ac1a324618193e5eb95c06f3372d4441740a65c379b41',
      rig: { rigUrl: 'rig/desktop/rig.json', baseUrl: 'rig/desktop/', rect: [680, 470, 1010, 800], pivot: [834.09, 606.59], limits: { yaw: [-14, 14], pitch: [-6, 8] } },
      // Honest flags: the plate patch removes the original head, but hair texture slides under a held silhouette (no ear or cheek reveal),
      // the clean range is only +-14 deg yaw and -6..+8 deg pitch, and no owner has approved edges or occlusion.
      registration: { originalHeadFullyReplaced: true, silhouetteHeld: true, edgesAndOcclusionAccepted: false, ownerApproved: false }
    },
    portrait: null,
    rejectedCandidatesUsable: false
  },
  // HEAD-LOOK VIDEO (default head mode). One record per world, built from head-clips/<world>/metadata.json (head-video-glue.test.mjs checks
  // that every field below still equals that file). All four directions exist (beta-baby upper-right, microdrama upper-left, anime lower-left,
  // sitcom lower-right); a world without a record would simply keep the poster head. Urls are relative to this module and are resolved by the renderer.
  // maskUrl is the package's RGBA mask (a CSS mask reads alpha; the old grayscale mask-alpha.png had none and masked nothing: it is kept under
  // the name mask-alpha-gray-DO-NOT-USE.png). The optional hand overlay is not used: the mask already excludes the swept hand envelope.
  // dimReveal is the dim-reveal atlas (worlds/tools/make_head_dim_atlas.py, equal to head-clips/<world>/dim-reveal.json, checked by a unit test):
  // one cell per look frame holding only the sky that the turned head reveals inside the old-head hole of the home panel's dim mask.
  headClips: {
    // ALL FOUR RECORDS ARE RE-TIMED PACKAGES (27 Oct 2026, head-clips/tools/retime_head_clip.py): the same patch pixels as the packages they come from (anime, sitcom, microdrama: the HD
    // packages <world>-hd; beta-baby: the standard-definition package, its HD clip turned the wrong way and is rejected), the same mask file byte for byte, but one shared timing: 60 fps,
    // 33 frames, 550 ms, pose = easeInOutSine, no lead-in, last frame = the hold pose, back = the exact reversal. Pose, loop fade and dim ramp all use scene.js TIMING.turn / TIMING.ease.
    // fadeInMs and fadeOutMs are the head patch fades (the poster head and the video head cross-fade while the turn starts and ends). The dim-reveal atlas has one cell per frame
    // (worlds/tools/make_head_dim_atlas.py --core-ramp 64: the fill ramps in with the patch mask instead of starting at a hard cut, which was the straight line above her head).
    // beta-baby: standard definition (276x200 px for the 276x200 plate rectangle), re-timed.
    'beta-baby': {
      approval: 'prototype-proof', world: 'beta-baby', direction: 'upper-right', layout: 'desktop',
      compositionSha256: 'de140a764cfa4bb0927ac1a324618193e5eb95c06f3372d4441740a65c379b41',
      plate: [1672, 941], origin: [675, 523], size: [276, 200], fps: 60, frames: 33, durationSec: 0.55, fadeInMs: 140, fadeOutMs: 140,
      look: { mp4: 'head-clips/beta-baby-rt/look.mp4', webm: 'head-clips/beta-baby-rt/look.webm' },
      back: { mp4: 'head-clips/beta-baby-rt/back.mp4', webm: 'head-clips/beta-baby-rt/back.webm' },
      maskUrl: 'head-clips/beta-baby-rt/mask-alpha-rgba.png', handOverlay: null,
      dimReveal: { url: 'head-clips/beta-baby-rt/dim-reveal-atlas.png', homePanel: 'anime', frames: 33, cols: 6, rows: 6, cell: [209, 198], origin: [721, 524], dimOpacity: 0.36 }
    },
    // microdrama: HD, re-timed. Its blurred mid-turn frames and the mist patch are in the source clip (head-clips/microdrama-hd/metadata.json knownLimits); the shared curve passes them in about 130 ms.
    'microdrama': {
      approval: 'prototype-proof', world: 'microdrama', direction: 'upper-left', layout: 'desktop',
      compositionSha256: 'de140a764cfa4bb0927ac1a324618193e5eb95c06f3372d4441740a65c379b41',
      plate: [1672, 941], origin: [688.205, 521.4373], size: [286.5129, 202.2901], scale: 1.1458, pixelSize: [328, 232], fps: 60, frames: 33, durationSec: 0.55, fadeInMs: 140, fadeOutMs: 140,
      look: { mp4: 'head-clips/microdrama-rt/look.mp4', webm: 'head-clips/microdrama-rt/look.webm' },
      back: { mp4: 'head-clips/microdrama-rt/back.mp4', webm: 'head-clips/microdrama-rt/back.webm' },
      maskUrl: 'head-clips/microdrama-rt/mask-alpha-rgba.png', handOverlay: null,
      dimReveal: { url: 'head-clips/microdrama-rt/dim-reveal-atlas.png', homePanel: 'anime', frames: 33, cols: 6, rows: 6, cell: [193.9203, 194.4426], cellPx: [222, 223], origin: [736.2483, 527.5409], dimOpacity: 0.36 }
    },
    // anime: HD, re-timed. The 12 fps stepped turn of the source is smoothed by blending the two source poses a step is made of (pose error against the target 0.005).
    'anime': {
      approval: 'prototype-proof', world: 'anime', direction: 'lower-left', layout: 'desktop',
      compositionSha256: 'de140a764cfa4bb0927ac1a324618193e5eb95c06f3372d4441740a65c379b41',
      plate: [1672, 941], origin: [704.2204, 519.3197], size: [286.2218, 203.8687], scale: 1.1469, pixelSize: [328, 234], fps: 60, frames: 33, durationSec: 0.55, fadeInMs: 140, fadeOutMs: 140,
      look: { mp4: 'head-clips/anime-rt/look.mp4', webm: 'head-clips/anime-rt/look.webm' },
      back: { mp4: 'head-clips/anime-rt/back.mp4', webm: 'head-clips/anime-rt/back.webm' },
      maskUrl: 'head-clips/anime-rt/mask-alpha-rgba.png', handOverlay: null,
      dimReveal: { url: 'head-clips/anime-rt/dim-reveal-atlas.png', homePanel: 'anime', frames: 33, cols: 6, rows: 6, cell: [194.5959, 195.1564], cellPx: [223, 224], origin: [735.635, 527.1608], dimOpacity: 0.36 }
    },
    // sitcom: HD, re-timed (8 degree turn, no face in any frame).
    'sitcom': {
      approval: 'prototype-proof', world: 'sitcom', direction: 'lower-right', layout: 'desktop',
      compositionSha256: 'de140a764cfa4bb0927ac1a324618193e5eb95c06f3372d4441740a65c379b41',
      plate: [1672, 941], origin: [678.0416, 521.0921], size: [275.7503, 202.1378], scale: 1.1468, pixelSize: [316, 232], fps: 60, frames: 33, durationSec: 0.55, fadeInMs: 140, fadeOutMs: 140,
      look: { mp4: 'head-clips/sitcom-rt/look.mp4', webm: 'head-clips/sitcom-rt/look.webm' },
      back: { mp4: 'head-clips/sitcom-rt/back.mp4', webm: 'head-clips/sitcom-rt/back.webm' },
      maskUrl: 'head-clips/sitcom-rt/mask-alpha-rgba.png', handOverlay: null,
      dimReveal: { url: 'head-clips/sitcom-rt/dim-reveal-atlas.png', homePanel: 'anime', frames: 33, cols: 6, rows: 6, cell: [207.6854, 197.7814], cellPx: [238, 227], origin: [721.673, 523.706], dimOpacity: 0.36 }
    }
  },
  // SWITCHED OFF worlds (records the runtime does not read). Empty since 27 Oct 2026: the sitcom HD clip is fit, so sitcom is in headClips again. To switch a world off,
  // move its record here (head-video-glue.test.mjs, head-video.test.mjs and verify-heads.mjs name the off worlds in one place each).
  headClipsOff: {},
  // DORMANT standard-definition records: the four packages built from the first 1344x768 generations (head-clips/<world>/, untouched, acceptance 27/27 each). The runtime
  // NEVER reads this block (a unit test greps the page code for it); it is the fallback if an HD package is withdrawn: move that world's record from here into headClips.
  // head-video-glue.test.mjs keeps every record here equal to its package and every hash current. The sitcom record is the one whose clip shows an invented face (do not use).
  headClipsSd: {
    'beta-baby': {
      approval: 'prototype-proof', world: 'beta-baby', direction: 'upper-right', layout: 'desktop',
      compositionSha256: 'de140a764cfa4bb0927ac1a324618193e5eb95c06f3372d4441740a65c379b41',
      plate: [1672, 941], origin: [675, 523], size: [276, 200], fps: 24, frames: 36, durationSec: 1.5, fadeInMs: 240, fadeOutMs: 240,
      look: { mp4: 'head-clips/beta-baby/look.mp4', webm: 'head-clips/beta-baby/look.webm' },
      back: { mp4: 'head-clips/beta-baby/back.mp4', webm: 'head-clips/beta-baby/back.webm' },
      maskUrl: 'head-clips/beta-baby/mask-alpha-rgba.png', handOverlay: null,
      dimReveal: { url: 'head-clips/beta-baby/dim-reveal-atlas.png', homePanel: 'anime', frames: 36, cols: 6, rows: 6, cell: [194, 185], origin: [736, 532], dimOpacity: 0.36 }
    },
    'microdrama': {
      approval: 'prototype-proof', world: 'microdrama', direction: 'upper-left', layout: 'desktop',
      compositionSha256: 'de140a764cfa4bb0927ac1a324618193e5eb95c06f3372d4441740a65c379b41',
      plate: [1672, 941], origin: [692, 523], size: [282, 200], fps: 24, frames: 25, durationSec: 1.0416666666666667, fadeInMs: 240, fadeOutMs: 240,
      look: { mp4: 'head-clips/microdrama/look.mp4', webm: 'head-clips/microdrama/look.webm' },
      back: { mp4: 'head-clips/microdrama/back.mp4', webm: 'head-clips/microdrama/back.webm' },
      maskUrl: 'head-clips/microdrama/mask-alpha-rgba.png', handOverlay: null,
      dimReveal: { url: 'head-clips/microdrama/dim-reveal-atlas.png', homePanel: 'anime', frames: 25, cols: 5, rows: 5, cell: [195, 184], origin: [735, 532], dimOpacity: 0.36 }
    },
    'anime': {
      approval: 'prototype-proof', world: 'anime', direction: 'lower-left', layout: 'desktop',
      compositionSha256: 'de140a764cfa4bb0927ac1a324618193e5eb95c06f3372d4441740a65c379b41',
      plate: [1672, 941], origin: [689, 523], size: [266, 200], fps: 24, frames: 20, durationSec: 0.8333333333333334, fadeInMs: 240, fadeOutMs: 240,
      look: { mp4: 'head-clips/anime/look.mp4', webm: 'head-clips/anime/look.webm' },
      back: { mp4: 'head-clips/anime/back.mp4', webm: 'head-clips/anime/back.webm' },
      maskUrl: 'head-clips/anime/mask-alpha-rgba.png', handOverlay: null,
      dimReveal: { url: 'head-clips/anime/dim-reveal-atlas.png', homePanel: 'anime', frames: 20, cols: 5, rows: 4, cell: [195, 185], origin: [735, 532], dimOpacity: 0.36 }
    },
    'sitcom': {
      approval: 'prototype-proof', world: 'sitcom', direction: 'lower-right', layout: 'desktop',
      compositionSha256: 'de140a764cfa4bb0927ac1a324618193e5eb95c06f3372d4441740a65c379b41',
      plate: [1672, 941], origin: [677, 522], size: [276, 200], fps: 24, frames: 21, durationSec: 0.875, fadeInMs: 240, fadeOutMs: 240,
      look: { mp4: 'head-clips/sitcom/look.mp4', webm: 'head-clips/sitcom/look.webm' },
      back: { mp4: 'head-clips/sitcom/back.mp4', webm: 'head-clips/sitcom/back.webm' },
      maskUrl: 'head-clips/sitcom/mask-alpha-rgba.png', handOverlay: null,
      dimReveal: { url: 'head-clips/sitcom/dim-reveal-atlas.png', homePanel: 'anime', frames: 21, cols: 5, rows: 5, cell: [194, 184], origin: [736, 532], dimOpacity: 0.36 }
    }
  },
  worlds: {
    // WORLD LOOPS. One record per world, built by worlds/tools/build_world_loop.py from the owner's generated loop videos (world-fixtures/incoming) into
    // world-fixtures/<package>/ and equal to that package's metadata.json (world-loops.test.mjs checks every field, every hash and the RGBA mask).
    // Grade prototype-proof: not approved art. Paths are relative to this folder; the renderer resolves them. The mask is the traced f06 panel mask times
    // (1 - lock weight): the video shows only where it really moves, the poster everywhere else. Each package lists its own known limits.
    // microdrama: HD photoreal, hug and kiss (28 Oct 2026, owner: "it should [be] a strong passionate hug and a gentle kiss"; the package folder has its own name because the preview caches everything under assets/ for an hour, so a changed file at an old URL would not show). The panel was re-made as a photoreal still on 27 Oct
    // (hyperreal-microdrama, candidate 4; the poster carries it). The loop is a kie kling-4.0 keyframe-to-video clip (first frame = the poster panel, last frame = a nano-banana-pro edit of it:
    // an embrace with their lips together), played forward and then in reverse (a boomerang, so it wraps on the poster pose) with procedural rain laid over it:
    // 904x764 px for the 602x510 plate rect (1.5x; the source holds 2.09 px per plate px, so it is not upscaled), 7.96 s, 80 percent of the panel moves, accepted under the DEFAULT
    // thresholds (the quiet photoreal loop of 27 Oct needed the relaxed "subtle-photoreal" ones). It is the biggest loop (2.5 MB mp4, 2.6 MB webm): the others are about 1.2 MB.
    // The previous packages stay unreferenced: world-fixtures/microdrama-hd-quiet (photoreal, almost still) and world-fixtures/microdrama-hd-painted (painted).
    // fallbackClip is the SD package (world-fixtures/microdrama, the old painted art); the page does not read it.
    microdrama: { posterLibraryId: null, posterSha256: null, projection: null,
      clip: {
        approval: 'prototype-proof',
        mp4: 'world-fixtures/microdrama-hd-kiss/assets/microdrama-loop.mp4', webm: 'world-fixtures/microdrama-hd-kiss/assets/microdrama-loop.webm',
        origin: [0, 0], size: [602, 510], plate: [1672, 941], durationSec: 7.958333333333333, fps: 24, crossfadeMs: 320,
        pixelSize: [904, 764], scale: 1.5,
        posterWebp: 'world-fixtures/microdrama-hd-kiss/assets/microdrama-poster.webp',
        maskUrl: 'world-fixtures/microdrama-hd-kiss/assets/microdrama-mask-f06-alpha.png', maskOrigin: [0, 0],
        sourcePosterSha256: 'de140a764cfa4bb0927ac1a324618193e5eb95c06f3372d4441740a65c379b41',
        sha256: { mp4: '5b279f1a88d487c7e485f454c502b91ef995cdb5b7c0ba7089543f026877937a', webm: '39327209bac81c8fa381136db7cc01b6c697034c47ddfdf72a432ecc3c36aa40' }
      },
      fallbackClip: {
        approval: 'prototype-proof',
        mp4: 'world-fixtures/microdrama/assets/microdrama-loop.mp4', webm: 'world-fixtures/microdrama/assets/microdrama-loop.webm',
        origin: [0, 0], size: [602, 510], plate: [1672, 941], durationSec: 5.125, fps: 24, crossfadeMs: 320,
        posterWebp: 'world-fixtures/microdrama/assets/microdrama-poster.webp',
        maskUrl: 'world-fixtures/microdrama/assets/microdrama-mask-f06-alpha.png', maskOrigin: [0, 0],
        sourcePosterSha256: 'de140a764cfa4bb0927ac1a324618193e5eb95c06f3372d4441740a65c379b41',
        sha256: { mp4: 'f4ecf827792264e38d7124709edd426e9d40a4fb2d405249bce9d4d500b95c1c', webm: 'c7e4122c159f485cc41ebcc1846e8536862ba30194569ea0c2510f04ae0f88c6' }
      } },
    // Beta Baby: HD (27 Oct 2026), from the 1916x1080 kie kling-4.0 clip (package world-fixtures/beta-baby-hd): 970x586 px for the 846x512 plate rect (1.146x), a 4.92 s loop
    // (a 12-frame dissolve back into frame 0). fallbackClip is now the SD loop (package world-fixtures/beta-baby-v2, untouched); the first fixture (world-fixtures/beta-baby, cut from the
    // failed head-proof-01 test video) is no longer referenced here, its package stays and world-loops.test.mjs still checks that it is untouched. The page does not read fallbackClip.
    'beta-baby': { posterLibraryId: null, posterSha256: null, characterAuthority: 'libfile_b3607fa3fc9881919293302cba0137ea', projection: null,
      clip: {
        approval: 'prototype-proof',
        mp4: 'world-fixtures/beta-baby-hd/assets/beta-baby-loop.mp4', webm: 'world-fixtures/beta-baby-hd/assets/beta-baby-loop.webm',
        origin: [826, 0], size: [846, 512], plate: [1672, 941], durationSec: 4.916666666666667, fps: 24, crossfadeMs: 320,
        pixelSize: [970, 586], scale: 1.145928,
        posterWebp: 'world-fixtures/beta-baby-hd/assets/beta-baby-poster.webp',
        maskUrl: 'world-fixtures/beta-baby-hd/assets/beta-baby-mask-f06-alpha.png', maskOrigin: [826, 0],
        sourcePosterSha256: 'de140a764cfa4bb0927ac1a324618193e5eb95c06f3372d4441740a65c379b41',
        sha256: { mp4: '372bb2e219078b187e3e217500865ccfe1fcb62f7bca0bcf7da022a2afbdaaf7', webm: 'ece4f5033fa428cffe4aae1b1809c9becee99cabbfde15fbcbd3e18a3da62d0c' }
      },
      fallbackClip: {
        approval: 'prototype-proof',
        mp4: 'world-fixtures/beta-baby-v2/assets/beta-baby-loop.mp4', webm: 'world-fixtures/beta-baby-v2/assets/beta-baby-loop.webm',
        origin: [826, 0], size: [846, 512], plate: [1672, 941], durationSec: 5.125, fps: 24, crossfadeMs: 320,
        posterWebp: 'world-fixtures/beta-baby-v2/assets/beta-baby-poster.webp',
        maskUrl: 'world-fixtures/beta-baby-v2/assets/beta-baby-mask-f06-alpha.png', maskOrigin: [826, 0],
        sourcePosterSha256: 'de140a764cfa4bb0927ac1a324618193e5eb95c06f3372d4441740a65c379b41',
        sha256: { mp4: 'e7eda3e39a8947acf8725963dcd31be67c524bb25ed9fd39f2777a7176a8d8c5', webm: '793d803a0a49fec6e6095f5adb76ba1fed6aaef31d3a5b46ad37dd135df6200e' }
      } },
    // anime: HD (27 Oct 2026): cut at the 1916x1080 video's own pixel grid, 1.147x the plate (pixelSize 1206x568 for the 1052x496 plate rect; origin and size stay in plate
    // space, so the page places the video by percent and stretches the mask 100% 100%: no player change). fallbackClip is the SD package (world-fixtures/anime, untouched);
    // the page does not read it. The head-look patch footprint (and a 36 px feather) is static poster inside this loop, because the patch is drawn over it.
    anime: { posterLibraryId: null, posterSha256: null, projection: null,
      clip: {
        approval: 'prototype-proof',
        mp4: 'world-fixtures/anime-hd/assets/anime-loop.mp4', webm: 'world-fixtures/anime-hd/assets/anime-loop.webm',
        origin: [0, 304], size: [1052, 496], plate: [1672, 941], durationSec: 5, fps: 24, crossfadeMs: 320,
        pixelSize: [1206, 568], scale: 1.146811,
        posterWebp: 'world-fixtures/anime-hd/assets/anime-poster.webp',
        maskUrl: 'world-fixtures/anime-hd/assets/anime-mask-f06-alpha.png', maskOrigin: [0, 304],
        sourcePosterSha256: 'de140a764cfa4bb0927ac1a324618193e5eb95c06f3372d4441740a65c379b41',
        sha256: { mp4: '6311fc5ad360d1a41255a6e292fc18a71d6e2168940fe84ac12e17b1e7d11ca7', webm: '4886d94567b24ec2f2a6ebb2d45fa576b8b257104d1cd57dfe3a89e86bb99a0b' }
      },
      fallbackClip: {
        approval: 'prototype-proof',
        mp4: 'world-fixtures/anime/assets/anime-loop.mp4', webm: 'world-fixtures/anime/assets/anime-loop.webm',
        origin: [0, 304], size: [1052, 496], plate: [1672, 941], durationSec: 5.125, fps: 24, crossfadeMs: 320,
        posterWebp: 'world-fixtures/anime/assets/anime-poster.webp',
        maskUrl: 'world-fixtures/anime/assets/anime-mask-f06-alpha.png', maskOrigin: [0, 304],
        sourcePosterSha256: 'de140a764cfa4bb0927ac1a324618193e5eb95c06f3372d4441740a65c379b41',
        sha256: { mp4: '1e68927dcf75297dacae364ae28e438c55c82745f2faa3703ea167783117770f', webm: '3675418e1152e0e8467d6dc69a9d342a4125dfdabadc57af7a3cef0a662ee187' }
      } },
    // sitcom: HD (27 Oct 2026), from the 1916x1080 kie kling-4.0 clip: 752x484 px for the 656x422 plate rect (1.147x), same percent placement as the SD record, which stays as
    // fallbackClip (world-fixtures/sitcom, untouched; the page does not read it).
    sitcom: { posterLibraryId: null, posterSha256: null, projection: null,
      clip: {
        approval: 'prototype-proof',
        mp4: 'world-fixtures/sitcom-hd/assets/sitcom-loop.mp4', webm: 'world-fixtures/sitcom-hd/assets/sitcom-loop.webm',
        origin: [1016, 378], size: [656, 422], plate: [1672, 941], durationSec: 5, fps: 24, crossfadeMs: 320,
        pixelSize: [752, 484], scale: 1.146852,
        posterWebp: 'world-fixtures/sitcom-hd/assets/sitcom-poster.webp',
        maskUrl: 'world-fixtures/sitcom-hd/assets/sitcom-mask-f06-alpha.png', maskOrigin: [1016, 378],
        sourcePosterSha256: 'de140a764cfa4bb0927ac1a324618193e5eb95c06f3372d4441740a65c379b41',
        sha256: { mp4: '9f5ad8c91f10577ca92216d1887c03309445b1fc0be1ab3deb1d05a431eff88c', webm: '200375bd2a2e60a6656a147ce90ef51f0dd9c8134f6e28600532a0f134805d44' }
      },
      fallbackClip: {
        approval: 'prototype-proof',
        mp4: 'world-fixtures/sitcom/assets/sitcom-loop.mp4', webm: 'world-fixtures/sitcom/assets/sitcom-loop.webm',
        origin: [1016, 378], size: [656, 422], plate: [1672, 941], durationSec: 5.125, fps: 24, crossfadeMs: 320,
        posterWebp: 'world-fixtures/sitcom/assets/sitcom-poster.webp',
        maskUrl: 'world-fixtures/sitcom/assets/sitcom-mask-f06-alpha.png', maskOrigin: [1016, 378],
        sourcePosterSha256: 'de140a764cfa4bb0927ac1a324618193e5eb95c06f3372d4441740a65c379b41',
        sha256: { mp4: '3d5ae1c413e1a348a496c08e8be597dee77a19454afef03840c15bbabc4bdceb', webm: '7b3e1b1e58824ec49f93714288b1ddb1fcc3913e365ccb0e9a15cd6f752241ae' }
      } }
  }
};

const gradeOf = record => GRADES.find(grade => grade === record?.approval) || null;
const weakest = (...grades) => grades.includes(null) || !grades.length ? null : GRADES[Math.max(...grades.map(grade => GRADES.indexOf(grade)))];
const sameSize = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === 2 && b.length === 2 && a[0] === b[0] && a[1] === b[1];
const pair = value => Array.isArray(value) && value.length === 2 && value.every(Number.isFinite);

// headReady needs a rig for the layout whose composition matches, regardless of the world.
// worldReady needs a playable clip for the world on the same composition. Neither depends on the other.
export function motionReadiness(assets, { layout, compositionSha256, world }) {
  const composition = assets.compositions[layout];
  const head = assets.head[layout];
  const story = world === undefined ? undefined : assets.worlds[world];
  const missing = [];
  const compositionGrade = gradeOf(composition?.calibration);
  const compositionReady = !!composition && composition.sha256 === compositionSha256 && !!compositionGrade;
  if (!compositionReady) missing.push('registered-composition');
  const headGrade = gradeOf(head);
  const headReady = compositionReady && !!headGrade && head.compositionSha256 === composition.sha256
    && typeof head.rig?.rigUrl === 'string' && typeof head.rig?.baseUrl === 'string'
    && head.registration?.originalHeadFullyReplaced === true
    && (headGrade === 'prototype-proof' || head.registration?.edgesAndOcclusionAccepted === true);
  if (!headReady) missing.push('head-rig-for-layout');
  const clip = story?.clip;
  const clipGrade = gradeOf(clip);
  let worldReady = false;
  if (world !== undefined) {
    // The source-poster identity is enforced for approved clips and relaxed for prototype proofs, which carry their own poster crop.
    const identityOk = clipGrade === 'prototype-proof'
      || (!!story?.posterLibraryId && !!story?.posterSha256 && clip?.sourcePosterSha256 === story.posterSha256 && story.projection?.[layout]?.approval === 'approved-for-integration');
    worldReady = compositionReady && !!clipGrade && typeof clip.mp4 === 'string' && clip.mp4.length > 0
      && pair(clip.origin) && pair(clip.size) && sameSize(clip.plate, SCENES[layout]?.dimensions) && identityOk;
    if (!worldReady) missing.push('world-loop-clip');
  }
  const grade = weakest(...[headReady ? headGrade : undefined, world !== undefined && worldReady ? clipGrade : undefined].filter(grade => grade !== undefined));
  return { headReady: !!headReady, worldReady, grade, headGrade: headReady ? headGrade : null, worldGrade: worldReady ? clipGrade : null, missing, compositionId: composition?.libraryId || null };
}

// Head-look video readiness for one world: a clip record for that world, on the layout's registered composition, with usable geometry.
// Independent of motionReadiness (which describes the rig and the world loop): a world with no head clip is simply not ready, never an error.
export function headVideoReadiness(assets, { layout, compositionSha256, world }) {
  const composition = assets.compositions?.[layout];
  const clip = assets.headClips?.[world];
  const missing = [];
  const compositionReady = !!composition && composition.sha256 === compositionSha256 && !!gradeOf(composition.calibration);
  if (!compositionReady) missing.push('registered-composition');
  const grade = gradeOf(clip);
  const files = value => !!value && ((typeof value.mp4 === 'string' && value.mp4.length > 0) || (typeof value.webm === 'string' && value.webm.length > 0));
  const ready = compositionReady && !!clip && !!grade && clip.layout === layout && clip.compositionSha256 === composition.sha256
    && pair(clip.origin) && pair(clip.size) && sameSize(clip.plate, SCENES[layout]?.dimensions) && files(clip.look) && files(clip.back)
    && typeof clip.maskUrl === 'string' && clip.maskUrl.length > 0;
  if (!ready) missing.push('head-video-clip');
  return { ready: !!ready, grade: ready ? grade : null, missing };
}
