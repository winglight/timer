// Each entry is the trimmed size of a pose in its 216px atlas cell. All poses
// share a source scale and are placed by their bottom-centre contact point.
const POSES = {
  sleep: [0, 144, 95], rise: [1, 171, 122], stand: [2, 193, 155],
  step1: [3, 200, 133], step2: [4, 197, 131], step3: [5, 201, 130],
  leapUp: [6, 200, 198], leapDown: [7, 193, 135], land: [8, 201, 110]
};
const GAIT = ['step1', 'step2', 'step3', 'step2'];
export const HEARTH_CAT_LAYOUTS = {
  landscape: {
    chair: [.181, .696], chairFloor: [.278, .893],
    table: [.915, .535], tableFloor: [.847, .899], underTable: [.919, .856],
    tableLeg: [.876, .620, .908, .888], scale: .99
  },
  portrait: {
    chair: [.261, .671], chairFloor: [.392, .751],
    table: [.782, .613], tableFloor: [.664, .749], underTable: [.791, .720],
    tableLeg: [.707, .649, .729, .737], scale: .72
  }
};

const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t * t * (3 - 2 * t);

export function createCatJourney(chairNap, tableNap) {
  const rest = (place, facing, duration, poses) => ({ from: place, to: place, facing, duration, poses });
  const jump = (from, to, facing, up) => ({
    from, to, facing, duration: up ? .8 : .66,
    poses: up ? ['leapUp', 'leapUp', 'leapUp', 'land'] : ['leapDown', 'leapDown', 'leapDown', 'land'],
    arc: up ? 60 : 47
  });
  const walk = (from, to, facing, duration, under = false) => ({
    from, to, facing, duration, under, poses: GAIT, walk: true
  });
  return [
    rest('chair', 1, chairNap, ['sleep']),
    rest('chair', 1, 1.05, ['sleep', 'rise', 'stand']),
    jump('chair', 'chairFloor', 1, false),
    walk('chairFloor', 'tableFloor', 1, 5.6),
    walk('tableFloor', 'underTable', 1, 1.25, true),
    { ...rest('underTable', 1, .85, ['land', 'rise']), under: true },
    walk('underTable', 'tableFloor', -1, 1.05, true),
    rest('tableFloor', 1, .38, ['land']),
    jump('tableFloor', 'table', 1, true),
    rest('table', 1, .85, ['land', 'rise', 'sleep']),
    rest('table', 1, tableNap, ['sleep']),
    rest('table', 1, .60, ['sleep', 'rise']),
    rest('table', -1, .35, ['stand']),
    jump('table', 'tableFloor', -1, false),
    walk('tableFloor', 'chairFloor', -1, 5.6),
    rest('chairFloor', -1, .28, ['land']),
    jump('chairFloor', 'chair', -1, true),
    rest('chair', 1, .90, ['land', 'rise', 'sleep'])
  ];
}

export function catPoseAt(time, journey, layout, photoWidth, photoHeight) {
  let moment = time;
  let segment = journey[0];
  for (const phase of journey) {
    segment = phase;
    if (moment < phase.duration) break;
    moment -= phase.duration;
  }
  const t = Math.min(moment / segment.duration, 1);
  const progress = segment.walk ? t : ease(t);
  const start = layout[segment.from], destination = layout[segment.to];
  const x = lerp(start[0], destination[0], progress);
  const ground = lerp(start[1], destination[1], progress);
  const lift = (segment.arc || 0) * 4 * t * (1 - t) * layout.scale / photoHeight;
  const stride = Math.abs(destination[0] - start[0]) * photoWidth * t / (104 * layout.scale);
  const index = segment.walk ? Math.floor(stride * GAIT.length) % GAIT.length :
    Math.min(segment.poses.length - 1, Math.floor(t * segment.poses.length));
  const pose = segment.poses[index];
  const [cell, width, height] = POSES[pose];
  const breathing = pose === 'sleep' ? 1 + .022 * Math.sin(time * 2.0) : 1;
  const bob = segment.walk ? 1.8 * Math.sin(stride * Math.PI * 4) * layout.scale / photoHeight : 0;
  return {
    pose, facing: segment.facing, under: !!segment.under,
    rect: [x, ground - lift + bob, width * layout.scale / photoWidth, height * layout.scale * breathing / photoHeight],
    atlas: [((cell % 3) * 216 + 3) / 648, (Math.floor(cell / 3) * 216 + 3) / 648, width / 648, height / 648],
    shadow: [x, ground, segment.arc ? .34 * (1 - Math.sin(t * Math.PI)) : .46]
  };
}

export function createHearthCatMotion(uniforms, random = Math.random) {
  let start = 0;
  let journey = createCatJourney(55 + random() * 31, 19 + random() * 14);
  let duration = journey.reduce((total, phase) => total + phase.duration, 0);
  return {
    update(time, layout, width, height) {
      if (time >= start + duration) {
        start = time;
        journey = createCatJourney(82 + random() * 54, 19 + random() * 14);
        duration = journey.reduce((total, phase) => total + phase.duration, 0);
      }
      const state = catPoseAt(time - start, journey, layout, width, height);
      uniforms.uCatRect.value.set(...state.rect);
      uniforms.uCatFrame.value.set(...state.atlas);
      uniforms.uCatShadow.value.set(...state.shadow);
      uniforms.uCatFacing.value = state.facing;
      uniforms.uCatLeg.value.set(...(state.under ? layout.tableLeg : [0, 0, 0, 0]));
    }
  };
}
