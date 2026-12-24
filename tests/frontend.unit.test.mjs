import assert from 'node:assert/strict';
import { describe, test } from 'node:test';
import {
  classifyStaticHandPose,
  HandGestureEngine,
} from '../frontend/src/services/handGestureEngine.ts';

/**
 * 构造标准 21 关键点合成手部骨架（归一化 0~1 图像坐标，y 向下增大）
 */
function buildHandLandmarks({
  cx = 0.5,
  cy = 0.6,
  palm = 0.2,
  fingers = { index: 'extended', middle: 'extended', ring: 'extended', pinky: 'extended' },
  thumb = 'extended',
} = {}) {
  const lm = Array.from({ length: 21 }, () => ({ x: cx, y: cy, z: 0 }));
  // 0: wrist
  lm[0] = { x: cx, y: cy + palm * 0.65, z: 0 };

  // MCP joints (5, 9, 13, 17)
  const mcps = [
    [5, cx - palm * 0.36, cy - palm * 0.35],
    [9, cx - palm * 0.1, cy - palm * 0.35],
    [13, cx + palm * 0.14, cy - palm * 0.32],
    [17, cx + palm * 0.36, cy - palm * 0.26],
  ];
  for (const [idx, x, y] of mcps) {
    lm[idx] = { x, y, z: 0 };
  }

  const placeFinger = (mcpIdx, pipIdx, dipIdx, tipIdx, state) => {
    const mcp = lm[mcpIdx];
    if (state === 'extended') {
      lm[pipIdx] = { x: mcp.x, y: mcp.y - palm * 0.45, z: 0 };
      lm[dipIdx] = { x: mcp.x, y: mcp.y - palm * 0.78, z: 0 };
      lm[tipIdx] = { x: mcp.x, y: mcp.y - palm * 1.1, z: 0 };
    } else if (state === 'near_extended') {
      // Tilted / foreshortened finger: neutral state with wristRatio ~1.08, mcpRatio ~1.18
      lm[pipIdx] = { x: mcp.x, y: mcp.y - palm * 0.72, z: 0 };
      lm[dipIdx] = { x: mcp.x, y: mcp.y - palm * 0.79, z: 0 };
      lm[tipIdx] = { x: mcp.x, y: mcp.y - palm * 0.85, z: 0 };
    } else if (state === 'weak_neutral') {
      // Slightly relaxed neutral finger: wristRatio ~1.043, mcpRatio ~1.108 (below near-extended gate)
      lm[pipIdx] = { x: mcp.x, y: mcp.y - palm * 0.65, z: 0 };
      lm[dipIdx] = { x: mcp.x, y: mcp.y - palm * 0.69, z: 0 };
      lm[tipIdx] = { x: mcp.x, y: mcp.y - palm * 0.72, z: 0 };
    } else {
      // curled inward towards palm center / wrist
      lm[pipIdx] = { x: mcp.x, y: mcp.y - palm * 0.22, z: 0 };
      lm[dipIdx] = { x: mcp.x, y: mcp.y + palm * 0.08, z: 0 };
      lm[tipIdx] = { x: mcp.x, y: mcp.y + palm * 0.24, z: 0 };
    }
  };

  placeFinger(5, 6, 7, 8, fingers.index);
  placeFinger(9, 10, 11, 12, fingers.middle);
  placeFinger(13, 14, 15, 16, fingers.ring);
  placeFinger(17, 18, 19, 20, fingers.pinky);

  // Thumb (1, 2, 3, 4)
  lm[1] = { x: cx - palm * 0.3, y: cy + palm * 0.3, z: 0 };
  lm[2] = { x: cx - palm * 0.45, y: cy + palm * 0.05, z: 0 };
  if (thumb === 'extended') {
    lm[3] = { x: cx - palm * 0.72, y: cy - palm * 0.15, z: 0 };
    lm[4] = { x: cx - palm * 0.96, y: cy - palm * 0.35, z: 0 };
  } else if (thumb === 'down') {
    lm[3] = { x: cx - palm * 0.48, y: cy + palm * 0.25, z: 0 };
    lm[4] = { x: cx - palm * 0.48, y: cy + palm * 0.62, z: 0 };
  } else {
    // tucked / fist
    lm[3] = { x: cx - palm * 0.28, y: cy - palm * 0.08, z: 0 };
    lm[4] = { x: cx - palm * 0.12, y: cy - palm * 0.05, z: 0 };
  }

  return lm;
}

function createFakeVideo(currentTimeRef) {
  return {
    get currentTime() {
      return currentTimeRef.value;
    },
    readyState: 4,
    videoWidth: 640,
    videoHeight: 480,
  };
}

describe('HandGestureEngine Geometry & State Machine Unit Tests', () => {
  test('classifyStaticHandPose accurately identifies open_palm, closed_fist, point_up, thumb_down and rejects invalid input', () => {
    assert.equal(classifyStaticHandPose([]), null);
    assert.equal(classifyStaticHandPose(buildHandLandmarks({ palm: 0.02 })), null);

    const openPalm = classifyStaticHandPose(buildHandLandmarks());
    assert.equal(openPalm?.kind, 'open_palm');

    const fist = classifyStaticHandPose(
      buildHandLandmarks({
        fingers: { index: 'curled', middle: 'curled', ring: 'curled', pinky: 'curled' },
        thumb: 'tucked',
      })
    );
    assert.equal(fist?.kind, 'closed_fist');

    const pointUp = classifyStaticHandPose(
      buildHandLandmarks({
        fingers: { index: 'extended', middle: 'curled', ring: 'curled', pinky: 'curled' },
        thumb: 'tucked',
      })
    );
    assert.equal(pointUp?.kind, 'point_up');

    const thumbDown = classifyStaticHandPose(
      buildHandLandmarks({
        fingers: { index: 'curled', middle: 'curled', ring: 'curled', pinky: 'curled' },
        thumb: 'down',
      })
    );
    assert.equal(thumbDown?.kind, 'thumb_down');
  });

  test('detectForVideo debounces static hold, triggers once, respects cooldown, and detects mirrored left/right swipes', () => {
    const engine = new HandGestureEngine({
      staticHoldFrames: 4,
      staticHoldMs: 200,
      cooldownMs: 800,
      mirrorX: true,
    });

    let currentLandmarks = [];
    engine.landmarker = {
      detectForVideo() {
        return {
          landmarks: currentLandmarks.length ? [currentLandmarks] : [],
          handedness: [[{ displayName: 'Right' }]],
        };
      },
      close() {},
    };

    const ct = { value: 0.1 };
    const video = createFakeVideo(ct);
    const palmPose = buildHandLandmarks({ cx: 0.5, cy: 0.55 });
    currentLandmarks = palmPose;

    // Frame 1..3 before 200ms -> pendingPose only
    let res = engine.detectForVideo(video, 1000);
    assert.equal(res.triggeredGesture, null);
    assert.equal(res.pendingPose?.kind, 'open_palm');

    ct.value = 0.2;
    res = engine.detectForVideo(video, 1100);
    assert.equal(res.triggeredGesture, null);

    // Frame at 1250ms (250ms held >= 200ms, 3 frames) -> triggers open_palm!
    ct.value = 0.3;
    res = engine.detectForVideo(video, 1250);
    assert.equal(res.triggeredGesture?.kind, 'open_palm');

    // Immediately after within cooldown -> must NOT trigger
    ct.value = 0.4;
    res = engine.detectForVideo(video, 1500);
    assert.equal(res.triggeredGesture, null);
    assert.ok(res.cooldownRemainingMs > 0);

    // After cooldown expires (t=2200), swipe right in mirrored camera coordinates means raw x decreases (0.7 -> 0.35)
    const xs = [0.7, 0.62, 0.52, 0.42, 0.34];
    let swipeTriggered = null;
    xs.forEach((x, idx) => {
      ct.value = 1.0 + idx * 0.05;
      currentLandmarks = buildHandLandmarks({ cx: x, cy: 0.55 });
      const r = engine.detectForVideo(video, 2200 + idx * 50);
      if (r.triggeredGesture) swipeTriggered = r.triggeredGesture;
    });
    assert.equal(swipeTriggered?.kind, 'swipe_right');

    // Fast opposite return-hand immediately after cooldown (t=3100 < 2400 + 1450) should be suppressed
    let reverseTriggered = null;
    const revXs = [0.34, 0.44, 0.54, 0.64, 0.72];
    revXs.forEach((x, idx) => {
      ct.value = 2.0 + idx * 0.05;
      currentLandmarks = buildHandLandmarks({ cx: x, cy: 0.55 });
      const r = engine.detectForVideo(video, 3100 + idx * 40);
      if (r.triggeredGesture) reverseTriggered = r.triggeredGesture;
    });
    assert.equal(reverseTriggered, null, 'Immediate return-hand swipe must be suppressed');
  });

  test('detectForVideo clears stale cached frame result when hand disappears or swipes on high-refresh displays', () => {
    const engine = new HandGestureEngine({
      staticHoldFrames: 6,
      staticHoldMs: 300,
      cooldownMs: 800,
    });

    let currentLandmarks = buildHandLandmarks({ cx: 0.5, cy: 0.55 });
    engine.landmarker = {
      detectForVideo() {
        return {
          landmarks: currentLandmarks.length ? [currentLandmarks] : [],
          handedness: [[{ displayName: 'Right' }]],
        };
      },
      close() {},
    };

    const ct = { value: 1.0 };
    const video = createFakeVideo(ct);

    // Frame 1: hand detected with pendingPose
    const r1 = engine.detectForVideo(video, 1000);
    assert.equal(r1.handDetected, true);
    assert.equal(r1.pendingPose?.kind, 'open_palm');

    // Frame 2: new video frame where hand has left the view
    ct.value = 1.033;
    currentLandmarks = [];
    const r2 = engine.detectForVideo(video, 1033);
    assert.equal(r2.handDetected, false);
    assert.equal(r2.pendingPose, null);

    // Frame 3: high-refresh rAF tick on SAME video.currentTime -> MUST NOT resurrect stale pendingPose!
    const r3 = engine.detectForVideo(video, 1049);
    assert.equal(
      r3.handDetected,
      false,
      'Same-frame cache hit after hand disappears must report handDetected=false, not stale pendingPose'
    );
    assert.equal(r3.pendingPose, null);
  });

  test('reset() resets lastTriggeredAt so a fresh timestamp session does not get stuck in cooldown', () => {
    const engine = new HandGestureEngine({
      staticHoldFrames: 4,
      staticHoldMs: 200,
      cooldownMs: 900,
    });

    const pose = buildHandLandmarks({ cx: 0.5, cy: 0.55 });
    engine.landmarker = {
      detectForVideo() {
        return { landmarks: [pose], handedness: [[{ displayName: 'Right' }]] };
      },
      close() {},
    };

    const ct = { value: 5.0 };
    const video = createFakeVideo(ct);

    // Trigger gesture at t = 10000ms
    engine.detectForVideo(video, 9700);
    ct.value = 5.1;
    engine.detectForVideo(video, 9850);
    ct.value = 5.2;
    const triggered = engine.detectForVideo(video, 10000);
    assert.equal(triggered.triggeredGesture?.kind, 'open_palm');

    // Reset engine and start a fresh video timeline at t = 100ms
    engine.reset();
    ct.value = 0.1;
    const fresh = engine.detectForVideo(video, 100);
    assert.equal(
      fresh.cooldownRemainingMs,
      0,
      `After reset(), fresh timeline at t=100ms must have cooldownRemainingMs=0, got ${fresh.cooldownRemainingMs}`
    );
  });

  test('open_palm triggers cleanly for standard 5-finger open palm and realistic foreshortened pinky/ring', () => {
    const dist2D = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

    // (a) Standard 5-finger open palm
    const standardPalm = buildHandLandmarks();
    const stdClass = classifyStaticHandPose(standardPalm);
    assert.equal(stdClass?.kind, 'open_palm');
    assert.equal(stdClass?.confidence, 0.94);

    // (b) Realistic tilted/foreshortened pinky: index/middle/ring extended, pinky neutral (wristRatio ~1.08, mcpRatio ~1.18)
    const tiltedPinkyPalm = buildHandLandmarks({
      fingers: {
        index: 'extended',
        middle: 'extended',
        ring: 'extended',
        pinky: 'near_extended',
      },
      thumb: 'extended',
    });

    const pinkyWristRatio =
      dist2D(tiltedPinkyPalm[0], tiltedPinkyPalm[20]) /
      dist2D(tiltedPinkyPalm[0], tiltedPinkyPalm[18]);
    const pinkyMcpRatio =
      dist2D(tiltedPinkyPalm[17], tiltedPinkyPalm[20]) /
      dist2D(tiltedPinkyPalm[17], tiltedPinkyPalm[18]);
    assert.ok(
      pinkyWristRatio > 1.05 && pinkyWristRatio < 1.16,
      `Expected foreshortened pinky wristRatio in (1.05, 1.16), got ${pinkyWristRatio.toFixed(4)}`
    );
    assert.ok(
      pinkyMcpRatio > 1.12 && pinkyMcpRatio < 1.32,
      `Expected foreshortened pinky mcpRatio in (1.12, 1.32), got ${pinkyMcpRatio.toFixed(4)}`
    );

    const tiltedPinkyClass = classifyStaticHandPose(tiltedPinkyPalm);
    assert.equal(tiltedPinkyClass?.kind, 'open_palm');
    assert.ok(
      tiltedPinkyClass.confidence < stdClass.confidence &&
        tiltedPinkyClass.confidence >= 0.86,
      `Expected 3-extended+1-neutral confidence in [0.86, 0.94), got ${tiltedPinkyClass?.confidence}`
    );

    // Also verify tilted/foreshortened ring finger with pinky extended
    const tiltedRingPalm = buildHandLandmarks({
      fingers: {
        index: 'extended',
        middle: 'extended',
        ring: 'near_extended',
        pinky: 'extended',
      },
      thumb: 'tucked',
    });
    const tiltedRingClass = classifyStaticHandPose(tiltedRingPalm);
    assert.equal(tiltedRingClass?.kind, 'open_palm');
    assert.equal(tiltedRingClass?.confidence, 0.86);

    // End-to-end hold trigger via detectForVideo for tilted-pinky open_palm
    const engine = new HandGestureEngine({
      staticHoldFrames: 4,
      staticHoldMs: 160,
      cooldownMs: 800,
    });
    engine.landmarker = {
      detectForVideo() {
        return { landmarks: [tiltedPinkyPalm], handedness: [[{ displayName: 'Right' }]] };
      },
      close() {},
    };
    const ct = { value: 1.0 };
    const video = createFakeVideo(ct);

    let res = engine.detectForVideo(video, 1000);
    assert.equal(res.triggeredGesture, null);
    assert.equal(res.pendingPose?.kind, 'open_palm');

    ct.value = 1.08;
    res = engine.detectForVideo(video, 1080);
    assert.equal(res.triggeredGesture, null);
    assert.equal(res.pendingPose?.kind, 'open_palm');

    ct.value = 1.18;
    res = engine.detectForVideo(video, 1180);
    assert.equal(res.triggeredGesture?.kind, 'open_palm');
  });

  test('detectForVideo tolerates 1-2 frames of null pose flicker mid-hold and resets on 3 consecutive nulls or pose switch', () => {
    const engine = new HandGestureEngine({
      staticHoldFrames: 6,
      staticHoldMs: 160,
      cooldownMs: 800,
    });

    const openPalm = buildHandLandmarks();
    const ambiguousPose = buildHandLandmarks({
      fingers: {
        index: 'extended',
        middle: 'extended',
        ring: 'curled',
        pinky: 'curled',
      },
      thumb: 'tucked',
    });
    const closedFist = buildHandLandmarks({
      fingers: {
        index: 'curled',
        middle: 'curled',
        ring: 'curled',
        pinky: 'curled',
      },
      thumb: 'tucked',
    });
    assert.equal(classifyStaticHandPose(ambiguousPose), null);

    let currentLandmarks = openPalm;
    engine.landmarker = {
      detectForVideo() {
        return { landmarks: [currentLandmarks], handedness: [[{ displayName: 'Right' }]] };
      },
      close() {},
    };

    const ct = { value: 1.0 };
    const video = createFakeVideo(ct);

    // Frame 1: open_palm (candidateFrames=1, start=1000)
    let res = engine.detectForVideo(video, 1000);
    assert.equal(res.pendingPose?.kind, 'open_palm');
    assert.equal(res.triggeredGesture, null);

    // Frame 2: null flicker #1 -> grace preserves open_palm hold
    ct.value = 1.05;
    currentLandmarks = ambiguousPose;
    res = engine.detectForVideo(video, 1050);
    assert.equal(res.triggeredGesture, null);
    assert.equal(res.pendingPose?.kind, 'open_palm');

    // Frame 3: null flicker #2 -> grace still preserves open_palm hold
    ct.value = 1.1;
    res = engine.detectForVideo(video, 1100);
    assert.equal(res.triggeredGesture, null);
    assert.equal(res.pendingPose?.kind, 'open_palm');

    // Frame 4: open_palm returns (candidateFrames=2, missedPoseFrames resets to 0)
    ct.value = 1.15;
    currentLandmarks = openPalm;
    res = engine.detectForVideo(video, 1150);
    assert.equal(res.triggeredGesture, null);
    assert.equal(res.pendingPose?.kind, 'open_palm');

    // Frame 5: open_palm (candidateFrames=3 >= minFramesRequired=3, elapsed=200ms >= 160ms) -> triggers!
    ct.value = 1.2;
    res = engine.detectForVideo(video, 1200);
    assert.equal(res.triggeredGesture?.kind, 'open_palm');

    // Now reset and verify 3 consecutive null frames DO wipe hold progress
    engine.reset();
    ct.value = 2.0;
    currentLandmarks = openPalm;
    res = engine.detectForVideo(video, 2000);
    assert.equal(res.pendingPose?.kind, 'open_palm');

    currentLandmarks = ambiguousPose;
    ct.value = 2.05;
    assert.equal(engine.detectForVideo(video, 2050).pendingPose?.kind, 'open_palm');
    ct.value = 2.1;
    assert.equal(engine.detectForVideo(video, 2100).pendingPose?.kind, 'open_palm');
    ct.value = 2.15;
    res = engine.detectForVideo(video, 2150);
    assert.equal(res.pendingPose, null, '3rd consecutive null pose must reset candidate hold');

    // Returning to open_palm after 3 nulls starts fresh (must not trigger immediately even though 200ms passed since t=2000)
    ct.value = 2.2;
    currentLandmarks = openPalm;
    res = engine.detectForVideo(video, 2200);
    assert.equal(res.triggeredGesture, null);
    assert.equal(res.pendingPose?.kind, 'open_palm');

    // Switching to a different non-null pose (closed_fist) resets candidate immediately
    ct.value = 2.25;
    currentLandmarks = closedFist;
    res = engine.detectForVideo(video, 2250);
    assert.equal(res.triggeredGesture, null);
    assert.equal(res.pendingPose?.kind, 'closed_fist');
  });

  test('detectForVideo strips triggeredGesture from lastFrameResult so duplicate frame/timestamp never double-emits open_palm', () => {
    const engine = new HandGestureEngine({
      staticHoldFrames: 4,
      staticHoldMs: 160,
      cooldownMs: 800,
    });

    const openPalm = buildHandLandmarks();
    engine.landmarker = {
      detectForVideo() {
        return { landmarks: [openPalm], handedness: [[{ displayName: 'Right' }]] };
      },
      close() {},
    };

    const ct = { value: 3.0 };
    const video = createFakeVideo(ct);

    engine.detectForVideo(video, 3000);
    ct.value = 3.08;
    engine.detectForVideo(video, 3080);
    ct.value = 3.18;
    const triggered = engine.detectForVideo(video, 3180);
    assert.equal(triggered.triggeredGesture?.kind, 'open_palm');

    // Cached lastFrameResult itself must not retain the triggeredGesture payload
    assert.equal(engine.lastFrameResult?.triggeredGesture, null);

    // Repeated call with identical video.currentTime and duplicate timestamp must not re-emit
    const dupSameTs = engine.detectForVideo(video, 3180);
    assert.equal(dupSameTs.triggeredGesture, null);
    assert.equal(dupSameTs.handDetected, true);

    const dupNextTs = engine.detectForVideo(video, 3196);
    assert.equal(dupNextTs.triggeredGesture, null);
  });

  test('classifyStaticHandPose produces zero false open_palm on closed_fist, point_up, thumb_down, or half-curled/relaxed hands', () => {
    const fist = classifyStaticHandPose(
      buildHandLandmarks({
        fingers: { index: 'curled', middle: 'curled', ring: 'curled', pinky: 'curled' },
        thumb: 'tucked',
      })
    );
    assert.equal(fist?.kind, 'closed_fist');

    const pointUp = classifyStaticHandPose(
      buildHandLandmarks({
        fingers: { index: 'extended', middle: 'curled', ring: 'curled', pinky: 'curled' },
        thumb: 'tucked',
      })
    );
    assert.equal(pointUp?.kind, 'point_up');

    const thumbDown = classifyStaticHandPose(
      buildHandLandmarks({
        fingers: { index: 'curled', middle: 'curled', ring: 'curled', pinky: 'curled' },
        thumb: 'down',
      })
    );
    assert.equal(thumbDown?.kind, 'thumb_down');

    // Half-curled relaxed hand (curledCount === 1: 3 extended + 1 curled pinky) must NOT trigger open_palm
    const oneCurled = classifyStaticHandPose(
      buildHandLandmarks({
        fingers: { index: 'extended', middle: 'extended', ring: 'extended', pinky: 'curled' },
        thumb: 'extended',
      })
    );
    assert.equal(oneCurled, null);

    // Half-curled hand (curledCount === 2) must NOT trigger open_palm
    const twoCurled = classifyStaticHandPose(
      buildHandLandmarks({
        fingers: { index: 'extended', middle: 'extended', ring: 'curled', pinky: 'curled' },
        thumb: 'extended',
      })
    );
    assert.equal(twoCurled, null);

    // Two extended + two near-extended neutral (only 2 extended) must NOT trigger open_palm
    const onlyTwoExtended = classifyStaticHandPose(
      buildHandLandmarks({
        fingers: {
          index: 'extended',
          middle: 'extended',
          ring: 'near_extended',
          pinky: 'near_extended',
        },
        thumb: 'extended',
      })
    );
    assert.equal(onlyTwoExtended, null);

    // Three extended + one weak neutral below near-extended threshold must NOT trigger open_palm
    const weakNeutralPinky = classifyStaticHandPose(
      buildHandLandmarks({
        fingers: {
          index: 'extended',
          middle: 'extended',
          ring: 'extended',
          pinky: 'weak_neutral',
        },
        thumb: 'extended',
      })
    );
    assert.equal(weakNeutralPinky, null);

    // Thumb pointing down must block open_palm even if fingers are extended
    const thumbDownExtended = classifyStaticHandPose(
      buildHandLandmarks({
        fingers: {
          index: 'extended',
          middle: 'extended',
          ring: 'extended',
          pinky: 'extended',
        },
        thumb: 'down',
      })
    );
    assert.equal(thumbDownExtended, null);
  });
});
