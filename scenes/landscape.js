import * as THREE from '../vendor/three.module.js';
import { computePhotoCover } from './weather.js';
import { createStarlightMotion } from './starlight.js?v=20261202-scene-details-1';

const VERTEX_SHADER = /* glsl */`
  varying vec2 vScreenUv;
  void main() {
    vScreenUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

const PHOTO_UNIFORMS = /* glsl */`
  uniform sampler2D uPhoto;
  uniform vec4 uCover;
  uniform vec2 uPhotoSize;
  uniform float uTime;
  varying vec2 vScreenUv;
  vec3 photo(vec2 p) { return texture2D(uPhoto, vec2(p.x, 1.0 - p.y)).rgb; }
  float landscapeLuminance(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
`;

export const STARLIGHT_FRAGMENT_SHADER = PHOTO_UNIFORMS + /* glsl */`
  uniform vec3 uFlashes[2];
  uniform vec4 uAurora;
  float segmentDistance(vec2 p, vec2 a, vec2 b) {
    vec2 ab = b - a;
    return length(p - a - ab * clamp(dot(p - a, ab) / dot(ab, ab), 0.0, 1.0));
  }
  vec3 skyPhoto(vec2 p, float photoFootprint) {
    vec2 uv = vec2(p.x, 1.0 - p.y);
    float sky = 1.0 - smoothstep(0.69, 0.78, p.y);
    float lod = max(0.0, log2(photoFootprint));
    vec3 color = textureLod(uPhoto, uv, max(0.0, lod - 0.55 * sky)).rgb;
    // Retouch the stationary aircraft trail in the original exposure.
    vec2 film = p * vec2(2400.0, 1526.0);
    float trail = 1.0 - smoothstep(2.4, 4.3,
      segmentDistance(film, vec2(1060.0, 724.97), vec2(1378.0, 779.90)));
    if (trail > 0.0) {
      vec2 normal = vec2(-1.4 / 2400.0, -8.3 / 1526.0);
      vec3 repaired = (textureLod(uPhoto, uv + normal, lod).rgb +
        textureLod(uPhoto, uv - normal, lod).rgb) * 0.5;
      return mix(color, repaired, trail);
    }
    if (sky > 0.0) {
      // Lift existing star cores above the local sky glow without dark halos.
      vec3 localSky = textureLod(uPhoto, uv, lod + 1.45).rgb;
      vec3 detail = max(color - localSky, vec3(0.0));
      float core = smoothstep(0.020, 0.16, landscapeLuminance(detail));
      color += detail * (0.70 * core * sky);
    }
    return color;
  }
  vec3 auroraCurtain(vec2 p, float seed, float age, float height, float width) {
    float x = p.x / width;
    float curl = 0.050 * sin(x * 5.8 + seed + age * 0.27) +
      0.018 * sin(x * 12.0 - seed * 1.7 - age * 0.17);
    float lowerEdge = height + 0.12 * x * x + 0.089 * x + curl;
    float elevation = lowerEdge - p.y;
    float extent = 1.0 - smoothstep(0.65, 1.18, abs(x));
    // Short, near-vertical rays move at different speeds along the folded edge.
    float rays = 0.56 + 0.16 * sin(x * 43.0 + curl * 160.0 + age * 0.95) +
      0.13 * sin(x * 104.0 - age * 0.42 + seed) + 0.10 * sin(x * 214.0 + age * 0.8);
    float heightRipple = 0.90 + 0.17 * sin(x * 23.0 + seed + age * 0.32);
    float base = smoothstep(-0.014, 0.015, elevation);
    float green = base * exp(-max(elevation, 0.0) * 24.0 / heightRipple);
    float violet = exp(-pow((elevation - 0.076 * heightRipple) / 0.044, 2.0)) * base;
    return extent * rays * (vec3(0.030, 0.32, 0.155) * green +
      vec3(0.14, 0.038, 0.19) * violet * 0.30);
  }
  void main() {
    vec2 uv = vScreenUv * uCover.xy + uCover.zw;
    vec2 p = vec2(uv.x, 1.0 - uv.y);
    vec2 pixel = max(fwidth(p) * uPhotoSize, vec2(1.0));
    vec3 color = skyPhoto(p, max(pixel.x, pixel.y));
    for (int i = 0; i < 2; i++) {
      vec3 flash = uFlashes[i];
      if (flash.z > 0.0) {
        vec2 d = (p * uPhotoSize - flash.xy) / pixel;
        // Amplify the photographed point spread at this star's existing core.
        float focus = exp(-dot(d, d) * 0.55);
        color += color * focus * flash.z;
      }
    }
    if (uAurora.x > 0.0 && p.y < 0.72) {
      vec2 sky = p - vec2(uAurora.y, 0.0);
      float seed = uAurora.z, age = uAurora.w;
      float height = 0.44 + 0.055 * sin(seed);
      float width = 0.36 + 0.075 * sin(seed * 1.4);
      vec3 curtains = auroraCurtain(sky, seed, age, height, width);
      curtains += 0.44 * auroraCurtain(sky + vec2(0.069, 0.0), seed + 2.1,
        age * 0.82, height - 0.079, width * 0.88);
      color += curtains * uAurora.x * (1.0 - smoothstep(0.62, 0.72, p.y));
    }
    // Preserve the occasional meteor already present in the scene.
    float phase = mod(uTime + 5.0, 29.0);
    if (phase < 1.25) {
      float aspect = uPhotoSize.x / uPhotoSize.y;
      float progress = phase / 1.25;
      vec2 start = vec2(0.32, 0.25);
      vec2 travel = vec2(0.25, 0.14);
      vec2 d = (p - (start + travel * progress)) * vec2(aspect, 1.0);
      vec2 axis = normalize(travel * vec2(aspect, 1.0));
      float along = dot(d, axis);
      float across = abs(dot(d, vec2(-axis.y, axis.x)));
      float streak = exp(-across * across / 0.0000011) *
        smoothstep(-0.11, -0.008, along) * (1.0 - smoothstep(-0.002, 0.003, along));
      float fade = smoothstep(0.0, 0.16, progress) * (1.0 - smoothstep(0.70, 1.0, progress));
      color += vec3(0.50, 0.58, 0.69) * streak * fade;
    }
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

export const DESERT_FRAGMENT_SHADER = PHOTO_UNIFORMS + /* glsl */`
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0)), f.x), f.y);
  }
  float dustNoise(vec2 p) { return noise(p) * 0.68 + noise(p * 2.13 + 7.4) * 0.32; }
  float skyColor(vec3 c) {
    // Even blue-lit cliff shadows are much darker than this daylight sky.
    // Chroma alone would copy their silhouettes into the drifting clouds.
    float warmth = (c.r - c.b) / max(c.r + c.b, 0.025);
    float blue = 1.0 - smoothstep(-0.025, 0.065, warmth);
    return blue * smoothstep(0.17, 0.21, landscapeLuminance(c));
  }
  float skyMask(vec2 p, vec3 c) {
    // Leave a few source pixels around each rock outline intact, including
    // its antialiased blue fringe. Apply the same guard to the source UV.
    vec2 margin = 7.0 / uPhotoSize;
    float clear = min(skyColor(c), skyColor(photo(p + vec2(margin.x, 0.0))));
    clear = min(clear, skyColor(photo(p - vec2(margin.x, 0.0))));
    clear = min(clear, skyColor(photo(p + vec2(0.0, margin.y))));
    clear = min(clear, skyColor(photo(p - vec2(0.0, margin.y))));
    return clear * (1.0 - smoothstep(0.52, 0.57, p.y));
  }
  float outsideBox(vec2 p, vec2 lo, vec2 hi) {
    return length(max(max(lo - p, p - hi), vec2(0.0)));
  }
  float skyClearance(vec2 p) {
    // Conservative photo-space envelopes protect the whole canyon, including
    // its blue-lit shadows. A broad, smooth distance fade makes clouds settle
    // beside the rocks before their source UV could ever reach a rock pixel.
    float gap = max(0.53 - p.y, 0.0);
    gap = min(gap, outsideBox(p, vec2(-0.1, 0.20), vec2(0.14, 1.1)));
    gap = min(gap, outsideBox(p, vec2(0.135, 0.40), vec2(0.405, 1.1)));
    gap = min(gap, outsideBox(p, vec2(0.189, 0.349), vec2(0.223, 1.1)));
    gap = min(gap, outsideBox(p, vec2(0.481, 0.447), vec2(0.516, 1.1)));
    gap = min(gap, outsideBox(p, vec2(0.736, 0.387), vec2(0.818, 1.1)));
    gap = min(gap, max((1.409 - 1.059 * p.x - p.y) / 1.457, 0.0));
    return smoothstep(0.0, 0.085, gap);
  }
  float gustDust(vec2 p, float seed) {
    float interval = mix(4.5, 11.5, hash(vec2(seed, 2.7)));
    float offset = hash(vec2(seed, 8.1)) * interval;
    float eventTime = mod(uTime + offset, interval);
    float duration = mix(0.9, 2.8, hash(vec2(seed, 5.1)));
    float gustEnvelope = smoothstep(0.0, 0.16, eventTime) *
      (1.0 - smoothstep(duration - 0.28, duration, eventTime));
    float progress = clamp(eventTime / duration, 0.0, 1.0);
    float startX = mix(-0.28, 0.58, hash(vec2(seed, 11.3)));
    float speed = mix(0.10, 0.34, hash(vec2(seed, 14.9)));
    float centerX = startX + progress * speed;
    float centerY = mix(0.635, 0.755, hash(vec2(seed, 19.7)));
    float width = mix(0.018, 0.064, hash(vec2(seed, 23.1)));
    float height = mix(0.0022, 0.0085, hash(vec2(seed, 27.5)));
    float curve = centerY + 0.0045 * sin((p.x - centerX) * 13.0 + progress * 5.0);
    vec2 local = vec2((p.x - centerX) / width, (p.y - curve) / height);
    float body = exp(-local.x * local.x * 1.35 - local.y * local.y * 1.8);
    float wisps = dustNoise(vec2((p.x - centerX) * 42.0 + uTime * 0.9,
      p.y * 175.0 + seed * 17.0));
    return body * smoothstep(0.28, 0.62, wisps) * gustEnvelope *
      mix(0.35, 1.0, hash(vec2(seed, 31.9)));
  }
  void main() {
    vec2 uv = vScreenUv * uCover.xy + uCover.zw;
    vec2 p = vec2(uv.x, 1.0 - uv.y);
    vec3 original = photo(p), color = original;
    float sky = skyMask(p, original);
    // The actual pale clouds drift across the canyon. Red rock and its outline
    // are selected out by source colour, so cliffs cannot wobble with the sky.
    float wind = 0.025 * sin(uTime * 0.085) + 0.009 * sin(uTime * 0.037);
    float edge = smoothstep(0.0, 0.06, p.x) * (1.0 - smoothstep(0.94, 1.0, p.x));
    vec2 cloudPoint = p + vec2(-wind, 0.0018 * sin(p.x * 9.0 + uTime * 0.11)) *
      edge * sky * skyClearance(p);
    vec3 drifting = photo(cloudPoint);
    color = mix(color, drifting, sky * skyMask(cloudPoint, drifting));

    // A tiny refractive shimmer occupies the hot distant valley. Nearby rocks,
    // bushes and foreground stay sharp; the camera and whole photo stay fixed.
    float distanceBand = smoothstep(0.53, 0.61, p.y) * (1.0 - smoothstep(0.71, 0.78, p.y));
    float bareGround = smoothstep(0.055, 0.13, landscapeLuminance(original));
    float heat = (noise(vec2(p.x * 47.0, p.y * 68.0 - uTime * 0.72)) - 0.5) * 0.0017;
    vec3 refracted = photo(p + vec2(heat, heat * 0.32) * distanceBand * bareGround);
    color = mix(color, refracted, distanceBand * bareGround);

    // Distant gusts are separate events with independent random intervals,
    // launch points, heights, widths, durations and speeds. They cross the
    // valley as soft, broken veils instead of three permanent horizontal bands.
    float dust = 0.0;
    for (int i = 0; i < 5; i++) dust += gustDust(p, float(i) + 1.0);
    float openGround = smoothstep(0.030, 0.11, landscapeLuminance(original));
    float distantValley = smoothstep(0.565, 0.625, p.y) *
      (1.0 - smoothstep(0.775, 0.835, p.y));
    float dustAlpha = clamp(dust * edge * distantValley *
      (0.24 + openGround * 0.76) * 0.78, 0.0, 0.22);
    color = mix(color, vec3(0.67, 0.43, 0.24), dustAlpha);
    gl_FragColor = vec4(color, 1.0);
    #include <colorspace_fragment>
  }
`;

export async function createLandscapeScene({ id, width, height, photoUrl, photoTexture }) {
  if (id !== 'starlight' && id !== 'desert') throw new Error('Unknown landscape scene: ' + id);
  const ownsPhoto = !photoTexture;
  const texture = photoTexture || await new THREE.TextureLoader().loadAsync(photoUrl);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  const sourceWidth = texture.image?.naturalWidth || texture.image?.width;
  const sourceHeight = texture.image?.naturalHeight || texture.image?.height;
  if (!(sourceWidth > 0 && sourceHeight > 0)) {
    if (ownsPhoto) texture.dispose();
    throw new Error('Landscape photograph has no dimensions');
  }
  const uniforms = {
    uTime: { value: 0 }, uPhoto: { value: texture },
    uPhotoSize: { value: new THREE.Vector2(sourceWidth, sourceHeight) },
    uCover: { value: new THREE.Vector4(...computePhotoCover(width, height, sourceWidth, sourceHeight)) }
  };
  let starlight;
  if (id === 'starlight') {
    uniforms.uFlashes = { value: [new THREE.Vector3(), new THREE.Vector3()] };
    uniforms.uAurora = { value: new THREE.Vector4() };
    starlight = createStarlightMotion(uniforms);
    starlight.resize();
  }
  const material = new THREE.ShaderMaterial({
    name: id === 'starlight' ? 'photographic-starfield' : 'canyon-clouds-and-ground-wind',
    uniforms, vertexShader: VERTEX_SHADER,
    fragmentShader: id === 'starlight' ? STARLIGHT_FRAGMENT_SHADER : DESERT_FRAGMENT_SHADER,
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false
  });
  const geometry = new THREE.PlaneGeometry(2, 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(mesh);
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10);
  camera.position.z = 2;
  let disposed = false;
  return {
    scene, camera,
    update(time) {
      if (disposed) return;
      uniforms.uTime.value = time;
      starlight?.update(time);
    },
    resize(nextWidth, nextHeight) {
      if (disposed) return;
      uniforms.uCover.value.set(...computePhotoCover(nextWidth, nextHeight, sourceWidth, sourceHeight));
      starlight?.resize();
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      geometry.dispose(); material.dispose();
      if (ownsPhoto) texture.dispose();
      scene.clear();
    }
  };
}
