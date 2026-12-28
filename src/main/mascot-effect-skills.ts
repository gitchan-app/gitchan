export interface IEffectSkill {
  /** Particle shapes of the small effect */
  spark: [number, number];
  draw: string;
}

/**
 * What each skill draws. Every snippet runs twice, first behind the figure and
 * then in front of it, in units of the figure height with the feet at zero.
 */
export const EFFECT_SKILLS = {
  prism: {
    spark: [5, 0],
    draw: `
  if (!front) {
    rays(p - from, 14.0, 0.5, 0.95 * ease(0.2, 1.1, t), true);
    circle(p - heart_, 0.46, tintA, tintC, 0.5, true);
    ground(p, 0.34, tintA, tintC, true);
  } else {
    add(vec3(1.0), glow(p - from, 0.055 + 0.03 * sin(t * 8.0)) * 0.95);
    add(tintB, glow(p - from, 0.16) * 0.55);
    add(vec3(1.0), sparkle(p - from, 0.2 * ease(0.3, 0.9, t) * (0.8 + 0.2 * sin(t * 11.0))));
    field(p, ivec2(5, 0), vec2(0.0, 0.16), 0.2, 0.021, 1.0, 0.55);
    burst(p - from, hit, ivec2(5, 0), 0.5, 0.034, 0.05);
    shock(p - from, hit, 0.6, tintC);
  }`,
  },
  stage: {
    spark: [2, 3],
    draw: `
  if (!front) {
    lamp(p, -0.42, 0.16 * sin(t * 1.9) - 0.2, tintA);
    lamp(p, 0.42, 0.16 * sin(t * 1.9 + 2.0) + 0.2, tintB);
    lamp(p, 0.0, 0.12 * sin(t * 2.3 + 1.0), tintC);
    add(tintC, ease(0.3, 0.0, length(vec2(p.x, p.y / 0.22))) * 0.45);
    field(p, ivec2(1, 0), vec2(0.0, 0.1), 0.19, 0.02, 1.0, 0.45);
  } else {
    field(p, ivec2(2, 3), vec2(0.02, 0.2), 0.22, 0.027, 0.5, 0.5);
    burst(p - vec2(0.0, 0.72), hit, ivec2(2, 1), 0.52, 0.04, 0.12);
    shock(p - from, hit, 0.5, tintA);
  }`,
  },
  clockwork: {
    spark: [0, 5],
    draw: `
  if (!front) {
    float open = ease(0.0, 0.7, t);
    add(tintA, gear(turn(t * 0.9) * (p - vec2(-0.2, 0.72)), 0.25 * open, 14.0) * 0.92);
    add(tintB, gear(turn(-t * 1.26 + 0.1) * (p - vec2(0.2, 0.9)), 0.18 * open, 10.0) * 0.92);
    add(tintC, gear(turn(-t * 1.05 + 0.2) * (p - vec2(0.24, 0.44)), 0.215 * open, 12.0) * 0.92);
    add(tintA, glow(p - heart_, 0.5) * 0.25);
  } else {
    for (float i = 0.0; i < 6.0; i++) {
      float age = fract(t * 0.55 + i * 0.37), side = mod(i, 2.0) * 2.0 - 1.0;
      vec2 v = p - vec2(side * (0.19 + 0.12 * age + 0.03 * sin(i * 4.0)), 0.05 + age * 0.42);
      add(vec3(0.97, 0.98, 1.0), glow(v, 0.045 + 0.1 * age) * (1.0 - age) * 0.75);
    }
    add(vec3(1.0, 0.95, 0.75), sparkle(p - from, 0.13 * (0.7 + 0.3 * sin(t * 13.0))));
    burst(p - from, mod(t, 0.8) + 0.05, ivec2(0, 5), 0.3, 0.018, 0.3);
    burst(p - vec2(0.0, 0.7), hit, ivec2(0, 1), 0.52, 0.036, 0.16);
  }`,
  },
  hack: {
    spark: [0, 5],
    draw: `
  if (!front) {
    vec2 h = p * 11.0, s = vec2(1.0, 1.7320508);
    vec4 g = floor(vec4(h, h - vec2(0.5, 1.0)) / s.xyxy) + 0.5;
    vec4 o = vec4(h - g.xy * s, h - (g.zw + 0.5) * s);
    bool one = dot(o.xy, o.xy) < dot(o.zw, o.zw);
    vec2 c = one ? o.xy : o.zw, id = one ? g.xy : g.zw + 0.5;
    vec2 k = abs(c);
    float d = 0.5 - max(dot(k, s * 0.5), k.x), far = length(p - from);
    float reach = ease(0.0, 1.0, t) * 0.75, seen = ease(reach, reach - 0.2, far);
    add(tintA, (ease(0.055, 0.02, d) * 0.75 + step(0.82, rand(id + floor(t * 5.0))) * 0.3) * seen);
    float col = floor(p.x * 34.0), flow = fract(p.y * 0.7 + t * (0.5 + rand(vec2(col, 1.0))) + rand(vec2(col, 7.0)));
    add(tintB, step(0.72, rand(vec2(col, 3.0))) * flow * flow * step(0.35, fract(p.y * 30.0)) * step(0.3, fract(p.x * 34.0)) * 0.7);
    bolt(vec2(-0.42, 1.25), vec2(-0.26, 0.0), p, 1.0, tintA);
    bolt(vec2(0.42, 1.25), vec2(0.28, 0.0), p, 2.0, tintA);
  } else {
    vec2 v = p - from;
    float l = length(v), a = atan(v.y, v.x);
    float open = ease(0.1, 0.6, t);
    add(tintB, line(l - 0.1 * open, 0.0025) * step(0.25, fract(a / TAU * 3.0 + t * 0.6)));
    add(tintA, line(l - 0.135 * open, 0.0045) * step(0.55, fract(a / TAU * 8.0 - t * 0.5)));
    add(tintC, glow(v, 0.05) * 0.8);
    float scan = mod(t * 0.75, 1.25);
    add(tintB, exp(-pow((p.y - scan) / 0.006, 2.0)) * ease(0.42, 0.25, abs(p.x)) * 0.8);
    burst(v, hit, ivec2(6, 5), 0.5, 0.022, 0.0);
    shock(v, hit, 0.65, tintB);
  }`,
  },
  shrine: {
    spark: [4, 0],
    draw: `
  orbit(p, vec2(0.0, 0.5), 8.0, 0.4, 1.3, -1, 0.05);
  if (!front) {
    float l = length(p - vec2(0.0, 0.74)), open = ease(0.0, 0.8, t) * 0.36;
    add(tintA, edge(l - open) * 0.62);
    add(tintB, line(l - open * 1.06, 0.004) + line(l - open * 1.14, 0.0016));
    rays(p - vec2(0.0, 0.74), 20.0, 0.25, 0.8, false);
    ground(p, 0.32, tintB, tintA, false);
  } else {
    field(p, ivec2(4, 4), vec2(-0.1, -0.17), 0.17, 0.021, 1.0, 0.6);
    float ring = mod(t, 0.7);
    shock(p - from, ring + 0.02, 0.19, tintB);
    add(tintB, glow(p - from, 0.1) * 0.6);
    burst(p - from, hit, ivec2(4, 0), 0.55, 0.034, 0.08);
  }`,
  },
  arcade: {
    spark: [6, 7],
    draw: `
  float px = 0.0125;
  vec2 q = (floor(p / px) + 0.5) * px;
  if (!front) {
    float col = floor(p.x / 0.05), inside = step(0.18, fract(p.x / 0.05));
    float tall = 0.25 + 0.62 * abs(sin(t * (3.0 + 3.0 * rand(vec2(col, 2.0))) + col * 1.3)) * ease(0.55, 0.1, abs(p.x));
    tall *= ease(0.0, 0.5, t);
    add(mix(tintA, tintB, p.y / 0.9), inside * step(p.y, tall) * step(0.0, p.y) * step(0.25, fract(p.y / 0.03)) * step(abs(p.x), 0.45) * 0.7);
    shock(q - heart_, hit, 0.7, tintC);
  } else {
    unit = 0.0003;
    field(q, ivec2(6, 7), vec2(0.0, 0.22), 0.2, 0.034, 0.0, 0.5);
    for (float i = 0.0; i < 5.0; i++) {
      float age = t * 0.8 - i * 0.22;
      if (age > 0.0 && age < 1.2) {
        vec2 v = q - vec2((mod(i, 2.0) * 2.0 - 1.0) * (0.27 + 0.03 * i), 0.55 + age * 0.38);
        add(i == 2.0 ? tintC : i < 2.0 ? tintB : tintA, heart(v, 0.056) * ease(1.2, 0.8, age));
      }
    }
    burst(q - from, hit, ivec2(6, 7), 0.55, 0.042, 0.1);
  }`,
  },
  grimoire: {
    spark: [8, 0],
    draw: `
  orbit(p, vec2(0.0, 0.62), 10.0, 0.38, 1.1, 8, 0.028);
  orbit(p, vec2(0.0, 0.28), 9.0, 0.42, -0.9, 8, 0.024);
  if (!front) {
    circle(p - vec2(0.0, 0.6), 0.45, tintA, tintB, -0.45, false);
    ground(p, 0.36, tintA, tintB, false);
    vec2 m = p - vec2(0.0, 1.16);
    add(tintB, edge(max(length(m) - 0.075, 0.066 - length(m - vec2(0.032, 0.018)))) * ease(0.2, 0.9, t));
  } else {
    add(tintB, glow(p - from, 0.11) * (0.6 + 0.2 * sin(t * 7.0)));
    field(p, ivec2(0, 1), vec2(0.0, 0.13), 0.2, 0.019, 0.6, 0.45);
    burst(p - from, hit, ivec2(8, 0), 0.52, 0.034, 0.0);
  }`,
  },
  onair: {
    spark: [3, 1],
    draw: `
  if (!front) {
    vec2 v = p - vec2(0.0, 0.84);
    float l = length(v), side = ease(0.35, 0.8, abs(v.x) / max(l, 0.001));
    float wave = abs(fract(l * 9.0 - t * 1.7) - 0.5);
    add(l * 2.0 < 0.55 ? tintA : tintB, ease(0.3, 0.42, wave) * side * ease(0.5, 0.12, l) * 0.8);
    float s = 0.0;
    for (float i = 1.0; i < 4.0; i++) s += sin(p.x * 22.0 * i + t * 7.0 * i) / i;
    float at = 0.42 + s * 0.045 * ease(0.5, 0.1, abs(p.x));
    add(tintC, exp(-pow((p.y - at) / 0.007, 2.0)) * ease(0.52, 0.25, abs(p.x)) * 0.9);
    add(tintA, exp(-pow((p.y - 0.42 + (at - 0.42) * 0.7) / 0.005, 2.0)) * ease(0.52, 0.25, abs(p.x)) * 0.7);
  } else {
    field(p, ivec2(3, 1), vec2(0.03, 0.2), 0.21, 0.028, 0.4, 0.5);
    burst(p - vec2(0.0, 0.8), hit, ivec2(3, 1), 0.5, 0.042, 0.06);
    shock(p - vec2(0.0, 0.84), hit, 0.6, tintA);
    shock(p - vec2(0.0, 0.84), hit - 0.2, 0.6, tintB);
  }`,
  },
  banquet: {
    spark: [4, 0],
    draw: `
  if (!front) {
    vec2 m = p - vec2(0.04, 0.72);
    float open = ease(0.0, 0.9, t), r = 0.36 * open;
    add(tintB, glow(m, 0.5) * 0.3);
    add(tintB, edge(max(length(m) - r, r * 0.88 - length(m - vec2(0.09, 0.05) * open))) * 0.9);
    field(p, ivec2(0, 0), vec2(0.0, 0.05), 0.17, 0.024, 0.2, 0.55);
  } else {
    field(p, ivec2(4, 4), vec2(0.08, -0.14), 0.19, 0.024, 1.0, 0.5);
    float k = ease(0.35, 1.1, t);
    for (float i = 0.0; i < 9.0; i++) {
      float a = k - i * 0.03;
      if (a <= 0.0 || a >= 1.0) continue;
      vec2 at = mix(vec2(0.22, 0.72), from, a) + vec2(0.0, 0.42 * sin(a * 3.1416));
      add(i < 1.0 ? vec3(1.0) : tintB, sparkle(p - at, 0.075 * (1.0 - i * 0.09)));
    }
    add(vec3(1.0, 0.97, 0.9), sparkle(p - from - vec2(0.0, 0.03), 0.17 * ease(0.9, 1.2, t) * (0.75 + 0.25 * sin(t * 10.0))));
    burst(p - from, t - 1.1, ivec2(4, 0), 0.36, 0.03, 0.08);
  }`,
  },
  superstar: {
    spark: [1, 0],
    draw: `
  vec2 dir = normalize(vec2(0.62, 0.8));
  if (!front) {
    rays(p - heart_, 18.0, 0.9, 0.85 * ease(0.0, 0.7, t), false);
    bolt(vec2(-0.36, 1.3), vec2(-0.24, 0.0), p, 4.0, tintB);
    bolt(vec2(0.3, 1.0), vec2(0.3, 0.0), p, 5.0, tintA);
    field(p, ivec2(1, 0), vec2(0.0, 0.12), 0.2, 0.024, 1.0, 0.45);
  } else {
    float open = ease(0.75, 0.95, t);
    vec2 v = p - from;
    float along = dot(v, dir), off = abs(dot(v, vec2(-dir.y, dir.x)));
    add(tintB, step(0.0, along) * exp(-pow(off / (0.02 + 0.05 * along), 2.0)) * open * 0.8);
    add(vec3(1.0), step(0.0, along) * exp(-pow(off / 0.007, 2.0)) * open);
    add(tintB, star(turn(t * 3.0) * v, 0.075 * ease(0.1, 0.8, t) * (0.9 + 0.1 * sin(t * 12.0))));
    add(vec3(1.0), sparkle(v, 0.19 * ease(0.4, 0.95, t)));
    burst(v, hit, ivec2(1, 0), 0.5, 0.042, 0.12);
    for (float i = 0.0; i < 9.0; i++) {
      float x = (i - 4.0) * 0.1;
      vec2 s = turn(0.3 * sin(t * 6.0 + i * 0.2)) * (p - vec2(x, -0.06));
      float bar = max(abs(s.x) - 0.007, abs(s.y - 0.08) - 0.055);
      add(tint(fract(i * 0.37)), exp(-pow(max(bar, 0.0) / 0.014, 2.0)) * 0.6 + edge(bar));
    }
  }`,
  },
  diva: {
    spark: [2, 3],
    draw: `
  if (!front) {
    lamp(p, -0.4, 0.2 * sin(t * 1.6) - 0.22, tintB);
    lamp(p, 0.4, 0.2 * sin(t * 1.6 + 2.4) + 0.22, tintA);
    // Wings of light that open and beat
    float open = ease(0.1, 0.9, t) * (0.9 + 0.1 * sin(t * 5.0));
    vec2 w = vec2(abs(p.x) / max(open, 0.05), p.y - 0.62);
    for (float i = 0.0; i < 5.0; i++) {
      vec2 v = turn(-0.95 + i * 0.42) * w - vec2(0.27 - i * 0.012, 0.0);
      float d = length(v * vec2(1.0, 4.2)) - (0.24 - i * 0.02);
      vec3 c = mix(tintA, i < 3.0 ? tintC : tintB, ease(-0.2, 0.2, v.x));
      add(c, ease(0.0, -0.2, d) * 0.6);
      add(vec3(1.0), exp(-d * d / 0.00016) * 0.55);
    }
    float col = floor(p.x / 0.04), tall = 0.06 + 0.2 * abs(sin(t * (4.0 + 3.0 * rand(vec2(col, 1.0))) + col));
    add(mix(tintB, tintA, p.y / 0.26), step(p.y, tall) * step(0.0, p.y) * step(0.25, fract(p.x / 0.04)) * step(0.3, fract(p.y / 0.024)) * step(abs(p.x), 0.44) * 0.75);
  } else {
    field(p, ivec2(3, 2), vec2(0.03, 0.2), 0.2, 0.026, 0.5, 0.5);
    add(vec3(1.0), sparkle(p - from, 0.14 * ease(0.3, 0.9, t) * (0.8 + 0.2 * sin(t * 12.0))));
    burst(p - from, hit, ivec2(2, 0), 0.55, 0.04, 0.08);
    shock(p - from, hit, 0.6, tintA);
    shock(p - from, hit - 0.25, 0.6, tintC);
  }`,
  },
  blaze: {
    spark: [0, 5],
    draw: `
  if (!front) {
    // Rising flames made of scrolling noise
    float n = 0.0, size = 0.5;
    vec2 q = vec2(p.x * 7.0, p.y * 4.0 - t * 3.4);
    for (int i = 0; i < 4; i++) {
      n += size * smooth2(q);
      q = q * 2.03 + 3.1;
      size *= 0.5;
    }
    float open = ease(0.0, 0.6, t);
    float reach = (0.95 - 1.5 * p.x * p.x) * open;
    float heat = n * 1.25 - max(p.y, 0.0) / max(reach, 0.05) * 0.8 - ease(0.3, 0.52, abs(p.x)) * 0.5;
    heat *= ease(-0.06, 0.03, p.y) * ease(0.56, 0.46, abs(p.x));
    add(tintA, ease(0.02, 0.2, heat) * 0.85);
    add(tintB, ease(0.18, 0.36, heat) * 0.9);
    add(tintC, ease(0.36, 0.55, heat));
  } else {
    field(p, ivec2(0, 5), vec2(0.04, 0.42), 0.17, 0.015, 1.0, 0.5);
    add(tintB, glow(p - from, 0.13) * (0.7 + 0.2 * sin(t * 13.0)));
    burst(p - from, hit, ivec2(0, 5), 0.55, 0.036, -0.1);
    shock(p - from, hit, 0.62, tintB);
    shock(vec2(p.x, (p.y - 0.01) / 0.25), hit, 0.5, tintA);
  }`,
  },
  blizzard: {
    spark: [10, 0],
    draw: `
  if (!front) {
    for (float i = 0.0; i < 3.0; i++) {
      float at = 0.95 + i * 0.1 + 0.06 * sin(p.x * 7.0 + t * 1.3 + i * 2.0);
      float up = p.y - at;
      add(i == 0.0 ? tintA : i == 1.0 ? tintB : tintC, ease(-0.02, 0.02, up) * exp(-max(up, 0.0) * 6.0) * ease(0.5, 0.2, abs(p.x)) * (0.35 + 0.2 * sin(p.x * 60.0 + i + t * 3.0)));
    }
    add(tintA, snow(turn(t * 0.3) * (p - heart_), 0.5 * ease(0.0, 0.8, t)) * 0.75);
    add(tintB, glow(p - heart_, 0.5) * 0.35);
    // Ice grows out of the ground
    for (float i = 0.0; i < 9.0; i++) {
      float x = (i - 4.0) * 0.1, tall = (0.16 + 0.2 * rand(vec2(i, 4.0))) * ease(0.5 + 0.04 * i, 0.85 + 0.04 * i, t);
      vec2 v = turn(x * 0.7) * (p - vec2(x, -0.02));
      float w = 0.032 * ease(tall, tall * 0.6, v.y);
      float body = edge(max(abs(v.x) - w, max(-v.y, v.y - tall)));
      add(v.x > 0.0 ? tintB : tintA, body * 0.85);
    }
  } else {
    field(p, ivec2(10, 0), vec2(-0.08, -0.16), 0.17, 0.024, 0.6, 0.62);
    add(vec3(1.0), sparkle(p - from, 0.15 * ease(0.3, 0.9, t)));
    burst(p - from, hit, ivec2(10, 5), 0.55, 0.04, 0.03);
    shock(p - from, hit, 0.62, tintA);
  }`,
  },
  galaxy: {
    spark: [1, 0],
    draw: `
  if (!front) {
    vec2 v = p - vec2(0.0, 0.58);
    float l = length(v), a = atan(v.y, v.x), open = ease(0.0, 0.8, t);
    float arm = 0.5 + 0.5 * cos(a * 2.0 + log(l + 0.03) * 5.0 + t * 1.8);
    float disc = ease(0.52 * open, 0.05, l);
    add(tintA, disc * 0.6);
    add(tintB, disc * arm * arm);
    add(tintC, glow(v, 0.24) * 0.6);
    vec2 g = p * 16.0, id = floor(g);
    add(vec3(1.0), sparkle(fract(g) - 0.5, 0.35 * rand(id)) * step(0.72, rand(id + 3.0)) * ease(0.55, 0.4, l) * (0.6 + 0.4 * sin(t * 6.0 + rand(id) * 40.0)));
  } else {
    for (float i = 0.0; i < 4.0; i++) {
      float age = fract(t * 0.6 + i * 0.27);
      vec2 dir = normalize(vec2(-0.75, -0.5)), v = p - vec2(0.65 - i * 0.16, 1.2 - i * 0.12) - dir * age * 1.3;
      float along = -dot(v, dir), off = dot(v, vec2(-dir.y, dir.x));
      add(tint(i * 0.3), step(0.0, along) * exp(-along * 9.0) * exp(-off * off / 0.00006) * (1.0 - age));
      add(vec3(1.0), sparkle(v, 0.05 * (1.0 - age)));
    }
    burst(p - from, hit, ivec2(1, 0), 0.55, 0.038, 0.03);
    shock(p - from, hit, 0.62, tintC);
  }
  planet(p, 0.0, 0.05, tintB, tintC, true);
  planet(p, 2.1, 0.034, tintA, tintB, false);
  planet(p, 4.2, 0.042, tintC, tintA, false);`,
  },
  forest: {
    spark: [9, 0],
    draw: `
  if (!front) {
    rays(p - heart_, 16.0, 0.15, 0.8 * ease(0.0, 0.8, t), false);
    add(tintC, glow(p - heart_, 0.55) * 0.3);
    // Vines climb on both sides
    float side = sign(p.x), x = abs(p.x), top = 1.05 * ease(0.0, 1.2, t);
    float vine = 0.36 + 0.045 * sin(p.y * 11.0 + side);
    float on = step(0.0, p.y) * ease(top, top - 0.05, p.y);
    add(tintB * 0.7, line(x - vine, 0.006) * on);
    float k = floor(p.y / 0.1), at = (k + 0.5) * 0.1, way = mod(k, 2.0) * 2.0 - 1.0;
    vec2 v = vec2(x - 0.36 - 0.045 * sin(at * 11.0 + side) - way * 0.032, p.y - at);
    add(way > 0.0 ? tintA : tintB, leaf(turn(way * 1.1) * v, 0.05 * ease(at, at + 0.15, top)) * step(0.0, p.y));
  } else {
    float s = 0.0;
    for (float i = 0.0; i < 16.0; i++) {
      float a = i * 0.8 + t * 2.4, y = fract(i / 16.0 + t * 0.22);
      vec2 at = vec2(cos(a) * (0.42 - 0.14 * y), y * 1.15);
      if (sin(a) < 0.0) continue;
      add(tint(rand(vec2(i, 2.0))), leaf(turn(a) * (p - at), 0.042) * ease(0.0, 0.1, y) * ease(1.0, 0.85, y));
    }
    field(p, ivec2(9, 0), vec2(-0.06, -0.12), 0.22, 0.024, 1.0, 0.4);
    burst(p - from, hit, ivec2(9, 0), 0.55, 0.042, 0.1);
    shock(vec2(p.x, (p.y - 0.01) / 0.25), hit, 0.5, tintA);
  }`,
  },
  ocean: {
    spark: [11, 0],
    draw: `
  if (!front) {
    float l = length(p - heart_), open = ease(0.0, 0.8, t) * 0.47;
    add(tintB, ease(open, open * 0.5, l) * 0.25);
    add(tintA, line(l - open, 0.006) + exp(-pow((l - open) / 0.03, 2.0)) * 0.4);
    add(vec3(1.0), line(l - open * 0.9, 0.006) * ease(0.75, 0.95, dot(normalize(p - heart_), normalize(vec2(-0.7, 0.7)))));
    wave(p, 0.24, 1.4, tintB, 0.75);
  } else {
    // Two fountains and a wave in front of the feet
    for (float i = 0.0; i < 14.0; i++) {
      float age = fract(t * 0.95 + i * 0.137), side = mod(i, 2.0) * 2.0 - 1.0, b = rand(vec2(i, 6.0));
      vec2 at = vec2(side * (0.3 + age * (0.1 + 0.12 * b)), 0.08 + age * (2.6 + 0.5 * b) - age * age * 2.7);
      add(mix(tintA, vec3(1.0), b * 0.5), glow(p - at, 0.03) * 0.9 + edge(length(p - at) - 0.009));
    }
    wave(p, 0.09, -1.9, tintA, 0.85);
    field(p, ivec2(11, 11), vec2(0.02, 0.2), 0.18, 0.026, 0.0, 0.5);
    burst(p - from, hit, ivec2(11, 0), 0.52, 0.04, -0.06);
    shock(p - from, hit, 0.6, tintA);
  }`,
  },
  mail: {
    spark: [12, 0],
    draw: `
  orbit(p, vec2(0.0, 0.55), 7.0, 0.42, 1.5, 12, 0.058);
  if (!front) {
    circle(p - heart_, 0.44, tintA, tintB, 0.4, false);
    add(tintB, glow(p - heart_, 0.45) * 0.3);
  } else {
    // Paper planes loop upward with a dotted trail
    for (float i = 0.0; i < 3.0; i++) {
      float a = t * 1.9 - i * 0.5;
      if (a <= 0.0) continue;
      for (float j = 0.0; j < 7.0; j++) {
        float k = a - j * 0.09;
        vec2 at = vec2(sin(k * 1.7 + i * 2.1) * 0.4, 0.15 + fract(k * 0.22 + i * 0.3) * 1.1);
        if (j < 1.0) {
          vec2 way = normalize(vec2(cos(k * 1.7 + i * 2.1) * 0.68, 0.242));
          vec2 v = p - at;
          v = vec2(dot(v, way), dot(v, vec2(-way.y, way.x)));
          add(vec3(1.0), plane(v, 0.06));
          add(tintA, plane(v * vec2(1.0, 2.4), 0.058) * 0.6);
        } else {
          add(tintC, edge(length(p - at) - 0.006) * (1.0 - j / 8.0));
        }
      }
    }
    burst(p - from, hit, ivec2(12, 0), 0.55, 0.05, 0.12);
    shock(p - from, hit, 0.6, tintC);
  }`,
  },
  rainbow: {
    spark: [0, 2],
    draw: `
  if (!front) {
    vec2 v = p - vec2(0.0, 0.42);
    float l = length(v), band = (l - 0.36) / 0.15, open = ease(0.0, 1.1, t);
    float sweep = ease(0.0, 0.06, open * 3.3 - atan(v.y, -v.x) - 0.05) * step(0.0, v.y);
    if (band > 0.0 && band < 1.0) add(hue(0.95 - band * 0.8), sweep * ease(0.0, 0.08, band) * ease(1.0, 0.92, band) * 0.8);
    rays(p - heart_, 14.0, 0.3, 0.6, true);
  } else {
    field(p, ivec2(0, 2), vec2(0.0, 0.14), 0.2, 0.022, 0.6, 0.5);
    burst(p - from, hit, ivec2(1, 2), 0.55, 0.038, 0.08);
    shock(p - from, hit, 0.6, tintB);
  }
  // Clouds drift at both ends
  float lift = ease(0.1, 0.7, t);
  if (front) {
    cloud(p - vec2(-0.37 + 0.02 * sin(t * 1.4), 0.06), 0.12 * lift, tintA);
    cloud(p - vec2(0.37 + 0.02 * sin(t * 1.7), 0.03), 0.13 * lift, tintA);
  } else {
    cloud(p - vec2(-0.4, 0.42 + 0.02 * sin(t * 2.0)), 0.13 * lift, tintA);
    cloud(p - vec2(0.4, 0.42 + 0.02 * cos(t * 2.0)), 0.12 * lift, tintA);
  }`,
  },
  paws: {
    spark: [13, 2],
    draw: `
  if (!front) {
    rays(p - heart_, 12.0, 0.4, 0.75 * ease(0.0, 0.6, t), false);
    add(tintA, paw((p - vec2(0.0, 0.56)) , 0.42 * spring(t)) * 0.6);
  } else {
    // Paw prints walk up on both sides
    for (float i = 0.0; i < 10.0; i++) {
      float age = t - 0.15 - i * 0.18;
      if (age <= 0.0) continue;
      float side = mod(i, 2.0) * 2.0 - 1.0;
      vec2 at = vec2(side * (0.36 + 0.05 * sin(i * 2.3)), 0.06 + i * 0.105);
      add(tint(i * 0.13), paw(turn(side * 0.25) * (p - at), 0.062 * spring(age)) * ease(1.7, 1.2, age));
    }
    field(p, ivec2(2, 0), vec2(0.0, 0.18), 0.24, 0.022, 0.4, 0.35);
    burst(p - from, hit, ivec2(13, 2), 0.55, 0.046, 0.12);
    shock(p - from, hit, 0.6, tintB);
  }`,
  },
  terminal: {
    spark: [6, 7],
    draw: `
  if (!front) {
    // A contribution graph fills in behind the figure
    vec2 g = (p - vec2(-0.45, 0.24)) / 0.075, id = floor(g), f = abs(fract(g) - 0.5);
    float inside = step(0.0, id.x) * step(id.x, 11.0) * step(0.0, id.y) * step(id.y, 9.0);
    float b = rand(id + floor(t * 1.6 + rand(id) * 3.0)), on = ease(id.x * 0.07, id.x * 0.07 + 0.2, t);
    float cell = ease(0.42, 0.36, max(f.x, f.y));
    add(b < 0.35 ? tintC * 0.45 : b < 0.65 ? tintA * 0.7 : b < 0.88 ? tintA : tintB, inside * cell * on * 0.85);
    ground(p, 0.32, tintA, tintB, false);
  } else {
    // Branch lines grow with commits on them
    for (float i = 0.0; i < 2.0; i++) {
      float side = i * 2.0 - 1.0, top = 1.12 * ease(0.1 + i * 0.2, 1.4 + i * 0.2, t);
      float x = side * (0.41 - 0.07 * ease(0.3, 0.45, p.y) * ease(0.85, 0.7, p.y));
      add(i < 1.0 ? tintA : tintB, line(p.x - x, 0.005) * step(0.0, p.y) * step(p.y, top));
      for (float j = 0.0; j < 5.0; j++) {
        float y = 0.08 + j * 0.24, at = side * (0.41 - 0.07 * ease(0.3, 0.45, y) * ease(0.85, 0.7, y));
        float d = length(p - vec2(at, y)), size = 0.024 * spring((top - y) * 2.0);
        add(vec3(1.0), edge(d - size));
        add(i < 1.0 ? tintA : tintB, edge(d - size * 0.6));
      }
    }
    field(p, ivec2(6, 7), vec2(0.0, 0.2), 0.21, 0.02, 0.0, 0.4);
    burst(p - from, hit, ivec2(6, 17), 0.55, 0.036, 0.08);
    shock(p - from, hit, 0.62, tintB);
  }`,
  },
  origami: {
    spark: [16, 5],
    draw: `
  orbit(p, vec2(0.0, 0.6), 6.0, 0.42, 1.2, 18, 0.066);
  if (!front) {
    // A paper fan unfolds
    vec2 v = p - vec2(0.0, 0.34);
    float l = length(v), a = atan(v.x, v.y), open = 2.1 * ease(0.0, 0.9, t);
    float k = a / 0.21, fold_ = fract(k), id = floor(k);
    float body = edge(max(l - 0.55 + 0.018 * abs(fold_ - 0.5), 0.1 - l)) * step(abs(a), open);
    vec3 c = mod(id, 2.0) < 1.0 ? tintA : tintB;
    add(c * (0.8 + 0.2 * fold_), body * 0.9);
    add(tintC, body * edge(abs(l - 0.47) - 0.012));
  } else {
    field(p, ivec2(16, 5), vec2(0.05, -0.14), 0.2, 0.026, 1.0, 0.5);
    burst(p - from, hit, ivec2(16, 18), 0.55, 0.042, 0.1);
    shock(p - from, hit, 0.6, tintC);
  }`,
  },
  moonlit: {
    spark: [15, 0],
    draw: `
  if (!front) {
    vec2 m = p - vec2(0.0, 0.7);
    float l = length(m), r = 0.4 * ease(0.0, 0.8, t);
    add(tintA, exp(-max(l - r, 0.0) * 9.0) * 0.5);
    float mark = smooth2(m * 9.0 + 4.0);
    add(mix(tintB, tintB * 0.78, ease(0.45, 0.7, mark)), edge(l - r) * 0.92);
    for (float i = 0.0; i < 3.0; i++) {
      float y = p.y - 0.16 - i * 0.17 - 0.03 * sin(p.x * 5.0 + t + i * 2.0);
      add(tintA * 0.6, exp(-pow(y / 0.035, 2.0)) * ease(0.5, 0.2, abs(p.x + 0.1 * sin(t * 0.8 + i))) * 0.55);
    }
  } else {
    // A colony of bats flies past
    for (float i = 0.0; i < 9.0; i++) {
      float a = i * 0.7 + t * 1.5, y = 0.2 + fract(i * 0.317 + t * 0.2) * 1.0;
      vec2 v = p - vec2(sin(a) * 0.42, y);
      v.x *= 1.0 + 0.45 * sin(t * 17.0 + i * 2.0);
      add(mod(i, 3.0) < 1.0 ? tintC : tintA, bat(v, 0.06 + 0.02 * sin(i)));
    }
    add(tintC, glow(p - from, 0.12) * (0.6 + 0.25 * sin(t * 8.0)));
    field(p, ivec2(0, 0), vec2(0.0, 0.1), 0.2, 0.02, 0.4, 0.4);
    burst(p - from, hit, ivec2(15, 0), 0.55, 0.05, 0.0);
    shock(p - from, hit, 0.62, tintC);
  }`,
  },
  patchwork: {
    spark: [14, 2],
    draw: `
  orbit(p, vec2(0.0, 0.45), 8.0, 0.42, 1.4, 14, 0.04);
  if (!front) {
    // A big stitched heart
    vec2 v = p - vec2(0.0, 0.56);
    float s = spring(t);
    add(tintA, heart(v, 0.52 * s) * 0.75);
    float seam = heart(v, 0.47 * s) - heart(v, 0.455 * s);
    add(vec3(1.0), clamp(seam, 0.0, 1.0) * step(0.4, fract(atan(v.y, v.x) * 6.0)));
  } else {
    // Thread loops around the figure
    float x = p.x / 0.44;
    if (abs(x) < 1.0) {
      for (float i = 0.0; i < 2.0; i++) {
        float y = 0.24 + i * 0.5 - 0.075 * sqrt(1.0 - x * x) + 0.012 * sin(p.x * 30.0 + t * 6.0);
        float drawn = ease(0.0, 0.08, ease(0.2 + i * 0.3, 1.2 + i * 0.3, t) * 2.1 - 1.05 - x);
        add(i < 1.0 ? tintB : tintC, line(p.y - y, 0.0045) * drawn);
      }
    }
    field(p, ivec2(2, 14), vec2(0.0, 0.17), 0.2, 0.024, 0.8, 0.5);
    burst(p - from, hit, ivec2(14, 2), 0.55, 0.042, 0.12);
    shock(p - from, hit, 0.6, tintB);
  }`,
  },
} satisfies Record<string, IEffectSkill>;

export type EffectSkillName = keyof typeof EFFECT_SKILLS;
