/**
 * Fragment/vertex shader pair for the hero phase-field.
 *
 * Visual metaphor: a slowly evolving quantum phase field — think a Bloch-sphere
 * trajectory smeared across a plane, or interference fringes from a two-path
 * experiment — rendered as a painterly duotone wash, not a neon demo-scene
 * plasma. Domain-warped simplex noise (curl-like) drives soft banding; a
 * pointer term adds gentle local displacement; a scroll uniform slowly
 * advances the field's "phase" so the piece reads as alive without looping
 * obviously.
 *
 * Color is NEVER hardcoded here — uInk/uCream/uAccent are supplied by
 * scene.ts from the same CSS custom properties tokens.css defines
 * (Global Constraint 1).
 */

export const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position, 1.0);
  }
`;

export const fragmentShader = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform float uTime;
  uniform float uScroll;     // 0..1, progress through hero via onScrollProgress
  uniform vec2 uPointer;     // -1..1, smoothed pointer position
  uniform vec2 uResolution;
  uniform vec3 uInk;
  uniform vec3 uCream;
  uniform vec3 uAccent;

  // Ashima simplex noise (3D), public domain / MIT-style attribution noise
  vec3 mod289(vec3 x){ return x - floor(x * (1.0/289.0)) * 289.0; }
  vec4 mod289(vec4 x){ return x - floor(x * (1.0/289.0)) * 289.0; }
  vec4 permute(vec4 x){ return mod289(((x*34.0)+1.0)*x); }
  vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }

  float snoise(vec3 v){
    const vec2 C = vec2(1.0/6.0, 1.0/3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);

    vec3 i  = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);

    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);

    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;

    i = mod289(i);
    vec4 p = permute(permute(permute(
              i.z + vec4(0.0, i1.z, i2.z, 1.0))
            + i.y + vec4(0.0, i1.y, i2.y, 1.0))
            + i.x + vec4(0.0, i1.x, i2.x, 1.0));

    float n_ = 0.142857142857;
    vec3 ns = n_ * D.wyz - D.xzx;

    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);

    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);

    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);

    vec4 s0 = floor(b0) * 2.0 + 1.0;
    vec4 s1 = floor(b1) * 2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));

    vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;

    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);

    vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;

    vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
  }

  // Domain-warped fbm — stands in for curl noise: cheap, and reads as a
  // slowly drifting phase field rather than turbulent smoke.
  float fbm(vec3 p) {
    float sum = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 4; i++) {
      sum += amp * snoise(p);
      p *= 2.02;
      amp *= 0.5;
    }
    return sum;
  }

  void main() {
    vec2 uv = vUv;
    float aspect = uResolution.x / uResolution.y;
    vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

    // Slow phase advance: scroll gently pushes the field's evolution instead
    // of a fast, obvious loop — restrained, gallery-like motion.
    float t = uTime * 0.045 + uScroll * 1.6;

    // Pointer displacement: soft, localized pull, not a hard cursor spotlight.
    vec2 pointerOffset = uPointer * 0.18;
    float distToPointer = length(p - pointerOffset);
    float pointerField = exp(-distToPointer * 2.2) * 0.35;

    vec3 warp = vec3(p * 1.1, t);
    float n1 = fbm(warp + vec3(pointerField, -pointerField, 0.0));
    float n2 = fbm(warp * 1.6 + vec3(5.2, 1.3, t * 0.6));

    // Interference fringes: moderate frequency sine of the combined phase
    // fields reads as fine banding (interferometer stripes, a precessing
    // Bloch vector's trace) without collapsing into a maze/topographic map.
    float phase = n1 * 1.6 + n2 * 0.8;
    float fringes = sin(phase * 4.2 + n1 * 1.2);

    // A slower field modulates depth/luminosity so fringes sit inside soft
    // tonal layers — reads as depth rather than a flat print pattern.
    float depthField = 0.5 + 0.5 * fbm(warp * 0.45 + vec3(0.0, 0.0, t * 0.3));

    // Continuous (non-thresholded) grayscale mix: fringes contribute a soft
    // +/- luminance wobble around a mid-gray anchored by the depth field, so
    // the result is graded mid-tones rather than near-binary ink/cream
    // regions. Amplitude is deliberately restrained (Renaissance-restrained,
    // not high-contrast) — most of the canvas should sit in the middle of
    // the ink<->cream range.
    float luminance = clamp(depthField * 0.55 + fringes * 0.22 + 0.15, 0.0, 1.0);
    vec3 duotone = mix(uCream, uInk, luminance);

    float glint = smoothstep(0.9, 1.0, luminance) * pointerField * 1.1;
    vec3 color = mix(duotone, uAccent, clamp(glint, 0.0, 0.35));

    // Gentle vignette toward the canvas edges keeps focus centered, echoing
    // a framed composition rather than an edge-to-edge effect.
    float vignette = smoothstep(1.05, 0.1, length(uv - 0.5));
    color = mix(uCream, color, vignette);

    gl_FragColor = vec4(color, 1.0);
  }
`;
