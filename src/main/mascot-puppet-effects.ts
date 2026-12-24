/** Light, magic circles and particles drawn behind and in front of a puppet. */
export const EFFECT_FRAGMENT = `#version 300 es
precision highp float;
in vec2 spot;
out vec4 result;
uniform vec4 view;
uniform vec4 stage;
uniform vec4 cue;
uniform vec2 source, head;
uniform vec3 tintA, tintB, tintC;
uniform int kind;
uniform bool front;

const float TAU = 6.2831853;
vec4 sum = vec4(0.0);
float unit, t, power;

float rand(vec2 v) {
  v = fract(v * vec2(123.34, 456.21));
  v += dot(v, v + 45.32);
  return fract(v.x * v.y);
}
float ease(float a, float b, float x) {
  float k = clamp((x - a) / (b - a), 0.0, 1.0);
  return k * k * (3.0 - 2.0 * k);
}
mat2 turn(float a) { return mat2(cos(a), sin(a), -sin(a), cos(a)); }
void add(vec3 color, float a) {
  a = clamp(a, 0.0, 1.0) * power;
  sum = vec4(color * a, a) + sum * (1.0 - a);
}
vec3 tint(float r) { return r < 0.4 ? tintA : r < 0.75 ? tintB : tintC; }
vec3 hue(float h) { return 0.62 + 0.38 * cos(TAU * (h + vec3(0.0, 0.33, 0.67))); }
float edge(float d) { return ease(unit, -unit, d); }
float line(float d, float w) { return edge(abs(d) - w); }
float glow(vec2 v, float r) { float d = dot(v, v) / (r * r); return exp(-d * 3.0); }

float sparkle(vec2 v, float r) {
  v = abs(v) / r;
  return ease(1.0, 0.72, sqrt(v.x) + sqrt(v.y)) + 0.5 * exp(-dot(v, v) * 9.0);
}
float star(vec2 v, float r) {
  float a = atan(v.x, v.y), s = TAU / 5.0;
  a = mod(a + s * 0.5, s) - s * 0.5;
  vec2 q = length(v) * vec2(cos(a), abs(sin(a)));
  vec2 tip = vec2(r, 0.0), dip = r * 0.45 * vec2(cos(s * 0.5), sin(s * 0.5));
  vec2 e = dip - tip;
  return edge(((q.x - tip.x) * e.y - (q.y - tip.y) * e.x) / -length(e) * -1.0);
}
float heart(vec2 v, float r) {
  v /= r;
  v.y = v.y * 1.05 + 0.1 - 0.55 * sqrt(abs(v.x));
  return edge((length(v) - 0.72) * r);
}
float note(vec2 v, float r) {
  vec2 h = turn(0.4) * (v - vec2(-0.25, -0.55) * r);
  float head = length(h * vec2(1.0, 1.45)) - 0.32 * r;
  float stem = max(abs(v.x - 0.05 * r) - 0.055 * r, abs(v.y - 0.1 * r) - 0.62 * r);
  vec2 f = v - vec2(0.05, 0.72) * r;
  float flag = max(max(-f.x, f.x - 0.42 * r), abs(f.y + 0.75 * f.x + 0.08 * r) - 0.11 * r);
  return edge(min(head, min(stem, flag)));
}
float petal(vec2 v, float r) {
  v.y += 0.35 * abs(v.x);
  float d = length(v * vec2(1.75, 1.0)) - r * 0.8;
  float notch = length(v - vec2(0.0, 0.88 * r)) - 0.2 * r;
  return edge(max(d, -notch));
}
float diamond(vec2 v, float r) { return edge((abs(v.x) * 1.6 + abs(v.y) - r) * 0.55); }
float square(vec2 v, float r) { return edge(max(abs(v.x), abs(v.y)) - r * 0.6); }
float cross4(vec2 v, float r) {
  v = abs(v);
  return edge(min(max(v.x - r * 0.25, v.y - r * 0.75), max(v.y - r * 0.25, v.x - r * 0.75)));
}
float rune(vec2 v, float r, float seed) {
  v /= r;
  float d = 9.0;
  for (int i = 0; i < 4; i++) {
    float k = floor(rand(vec2(seed, float(i))) * 7.0);
    vec2 a = vec2(mod(k, 2.0) - 0.5, floor(k / 3.0) * 0.6 - 0.6);
    float j = floor(rand(vec2(float(i), seed + 3.0)) * 7.0);
    vec2 b = vec2(0.5 - mod(j, 2.0), floor(j / 3.0) * 0.6 - 0.6);
    vec2 e = b - a + 1e-3;
    d = min(d, length(v - a - e * clamp(dot(v - a, e) / dot(e, e), 0.0, 1.0)));
  }
  return edge((d - 0.1) * r);
}
float gear(vec2 v, float r, float teeth) {
  float a = atan(v.y, v.x), l = length(v);
  float rim = r * (0.9 + 0.1 * ease(-0.35, 0.35, cos(a * teeth)));
  float d = max(l - rim, r * 0.66 - l);
  float s = TAU / 6.0, b = mod(a + s * 0.5, s) - s * 0.5;
  d = min(d, max(abs(l * sin(b)) - r * 0.055, max(l - r * 0.7, r * 0.2 - l)));
  d = min(d, max(l - r * 0.27, r * 0.13 - l));
  return edge(d);
}
float shape(int id, vec2 v, float r, float seed) {
  if (id == 0) return sparkle(v, r * 1.5);
  if (id == 1) return star(v, r);
  if (id == 2) return heart(v, r);
  if (id == 3) return note(v, r);
  if (id == 4) return petal(v, r);
  if (id == 5) return diamond(v, r);
  if (id == 6) return square(v, r);
  if (id == 7) return cross4(v, r);
  return rune(v, r, seed);
}

// Drifting particles, one per cell, so the cost does not grow with their number
void field(vec2 p, ivec2 ids, vec2 drift, float cell, float r, float spin, float amount) {
  // Dense around the figure, thinning out toward the window edges
  float close = ease(0.72, 0.3, abs(p.x)) * ease(1.5, 1.0, p.y);
  if (close <= 0.0) return;
  r *= 1.45;
  for (int k = 0; k < 2; k++) {
    float layer = float(k);
    vec2 q = p / cell * (1.0 + 0.35 * layer) - drift / cell * t * (1.0 - 0.3 * layer) + layer * 7.3;
    q.x += 0.18 * sin(q.y * 1.7 + layer * 2.0 + t);
    vec2 id = floor(q), f = fract(q) - 0.5;
    float a = rand(id + layer * 17.0), b = rand(id * 1.7 + 4.1 + layer);
    if (a > amount) continue;
    vec2 v = (f - (vec2(b, rand(id + 9.2)) - 0.5) * 0.42) * cell / (1.0 + 0.35 * layer);
    v = turn((b - 0.5) * 1.2 + spin * t * (b - 0.5) * 6.0) * v;
    float size = r * (0.55 + 0.6 * b) * (0.8 + 0.2 * sin(t * 5.0 + a * 40.0));
    float seen = 0.75 + 0.25 * sin(t * 4.0 + b * 30.0);
    add(tint(rand(id + 2.7)), shape(b < 0.5 ? ids.x : ids.y, v, size, a * 50.0) * seen * close);
  }
}
void burst(vec2 v, float age, ivec2 ids, float reach, float r, float fall) {
  if (age <= 0.0 || age > 1.7) return;
  float k = age / 1.7, out_ = 1.0 - pow(1.0 - k, 3.0);
  for (int i = 0; i < 3; i++) {
    float n = 11.0 + float(i) * 4.0;
    vec2 w = v + vec2(0.0, fall * age * age);
    float s = TAU / n, a = atan(w.y, w.x) + float(i) * 0.7, c = floor(a / s);
    float b = rand(vec2(c, float(i) + 1.3));
    float at = (c + 0.5) * s - float(i) * 0.7;
    vec2 q = w - vec2(cos(at), sin(at)) * reach * out_ * (0.45 + 0.75 * b);
    float size = min(r * (0.6 + 0.7 * b) * (1.0 - k * k), reach * out_ * 0.12);
    if (size > unit) add(tint(rand(vec2(b, c))), shape(b < 0.55 ? ids.x : ids.y, turn(b * 6.0 + age * 3.0) * q, size, c) * ease(1.0, 0.6, k));
  }
}
void shock(vec2 v, float age, float reach, vec3 color) {
  if (age <= 0.0 || age > 0.9) return;
  float k = age / 0.9, r = reach * (1.0 - pow(1.0 - k, 3.0));
  float d = abs(length(v) - r);
  add(color, (exp(-d * d / (0.0003 + 0.0006 * k)) * 0.9) * (1.0 - k));
}
void circle(vec2 v, float r, vec3 a, vec3 b, float speed, bool rainbow) {
  float l = length(v);
  if (l > r * 1.25) return;
  float grow = ease(0.0, 0.7, t);
  r *= 0.6 + 0.4 * grow;
  float ang = atan(v.y, v.x);
  vec3 c = rainbow ? hue(ang / TAU + t * 0.25) : a;
  add(c, exp(-pow(max(abs(l - r), 0.0) / (r * 0.09), 2.0)) * 0.35);
  add(a, ease(r, r * 0.2, l) * 0.12);
  add(c, line(l - r, 0.0022) + line(l - r * 0.9, 0.0012) + line(l - r * 0.62, 0.0014));
  vec2 q = turn(t * speed) * v;
  float d = 9.0;
  for (int i = 0; i < 6; i++) {
    float g = float(i) * TAU / 6.0;
    vec2 n = vec2(cos(g), sin(g));
    float along = dot(q, vec2(-n.y, n.x));
    if (abs(along) < r * 0.78) d = min(d, abs(dot(q, n) - r * 0.45));
  }
  add(c, edge(d - 0.0014) * step(l, r * 0.9));
  float n = 18.0, s = TAU / n, m = atan(v.y, v.x) - t * speed * 0.7, id = floor(m / s);
  float at = (id + 0.5) * s;
  vec2 w = vec2(l * sin(m - at), l * cos(m - at) - r * 0.76);
  add(b, rune(w, r * 0.075, id + 20.0) * ease(id + n * 0.5 - 1.0, id + n * 0.5, t * 26.0));
}
void ground(vec2 p, float r, vec3 a, vec3 b, bool rainbow) {
  circle(vec2(p.x, (p.y - 0.012) / 0.24), r, a, b, 0.8, rainbow);
}
void rays(vec2 v, float n, float speed, float reach, bool rainbow) {
  float l = length(v), a = atan(v.y, v.x) / TAU;
  float k = a * n + t * speed, id = floor(k);
  float w = abs(fract(k) - 0.5);
  float b = rand(vec2(mod(id, n), 3.1));
  float seen = ease(0.36 * b + 0.12, 0.0, w) * ease(reach, reach * 0.1, l) * ease(0.0, 0.05, l);
  add(rainbow ? hue(a + t * 0.2) : tint(b), seen * 0.42);
}
void bolt(vec2 a, vec2 b, vec2 p, float seed, vec3 color) {
  float beat = floor(t * 14.0);
  vec2 e = b - a;
  float len = length(e);
  vec2 n = e / len;
  float along = dot(p - a, n) / len, off = dot(p - a, vec2(-n.y, n.x));
  if (along < 0.0 || along > 1.0) return;
  float bend = 0.0, size = 0.06;
  for (int i = 0; i < 4; i++) {
    float f = 4.0 * exp2(float(i)), c = along * f, j = floor(c);
    bend += mix(rand(vec2(j, seed + beat)), rand(vec2(j + 1.0, seed + beat)), fract(c)) * size - size * 0.5;
    size *= 0.5;
  }
  float d = abs(off - bend * ease(0.0, 0.15, along) * ease(1.0, 0.85, along));
  float on = step(0.45, rand(vec2(beat, seed)));
  add(color, exp(-d * d / 0.00022) * 0.75 * on);
  add(vec3(1.0), edge(d - 0.0024) * on);
}
void lamp(vec2 p, float x, float swing, vec3 color) {
  vec2 v = turn(swing) * (p - vec2(x, 1.75));
  float w = 0.02 - v.y * 0.17;
  add(color, ease(w, w * 0.25, abs(v.x)) * step(v.y, 0.0) * ease(1.75, 0.5, -v.y) * ease(0.0, 0.5, -v.y) * 0.42);
}
void orbit(vec2 p, vec2 mid, float n, float wide, float speed, int id, float r) {
  for (float i = 0.0; i < n; i++) {
    float a = i / n * TAU + t * speed, near = -sin(a);
    if ((near > 0.0) != front) continue;
    float open = ease(0.0, 0.8, t);
    vec2 at = mid + vec2(cos(a) * wide * open, sin(a) * 0.075 + 0.02 * sin(t * 3.0 + i * 2.0));
    vec2 v = p - at;
    float size = r * (1.0 + 0.28 * near);
    if (id < 0) {
      v.x /= max(abs(cos(a * 0.5 + 0.6)), 0.55);
      add(vec3(1.0, 0.97, 0.9), edge(max(abs(v.x) - size * 0.42, abs(v.y) - size)));
      add(tintA, line(max(abs(v.x) - size * 0.32, abs(v.y) - size * 0.88), 0.0011) + rune(v, size * 0.42, i + 5.0));
    } else {
      add(tint(fract(i * 0.37)), shape(id, v, size, i * 3.0 + 2.0));
    }
  }
}

void main() {
  vec2 p = view.xy + spot * view.zw;
  p = vec2(p.x - stage.x, stage.y - p.y) / stage.z;
  vec2 from = vec2(source.x - stage.x, stage.y - source.y) / stage.z;
  unit = max(view.w * abs(dFdy(spot.y)) / stage.z, 0.0006);
  t = cue.x;
  power = cue.y;
  bool skill = cue.z > 0.5;
  float hit = t - 0.85;
  vec2 heart_ = vec2(0.0, 0.52);

  if (!skill) {
    ivec2 ids = kind == 1 ? ivec2(2, 3) : kind == 4 ? ivec2(4, 0) : kind == 5 ? ivec2(6, 7) : kind == 6 ? ivec2(8, 0)
      : kind == 7 ? ivec2(3, 1) : kind == 8 ? ivec2(4, 0) : kind == 9 ? ivec2(1, 0) : kind == 0 ? ivec2(5, 0) : ivec2(0, 5);
    if (front) {
      burst(p - vec2(0.0, 0.8), t - 0.12, ids, 0.42, 0.028, 0.05);
      add(tintB, glow(p - from, 0.06) * (0.5 + 0.3 * sin(t * 9.0)));
    } else {
      shock(vec2(p.x, (p.y - 0.01) / 0.25), t, 0.34, tintA);
      burst(p - vec2(0.0, 0.55), t - 0.05, ids, 0.46, 0.024, 0.02);
    }
  } else if (kind == 0) {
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
    }
  } else if (kind == 1) {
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
    }
  } else if (kind == 2) {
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
    }
  } else if (kind == 3) {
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
    }
  } else if (kind == 4) {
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
    }
  } else if (kind == 5) {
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
    }
  } else if (kind == 6) {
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
    }
  } else if (kind == 7) {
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
    }
  } else if (kind == 8) {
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
    }
  } else {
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
    }
  }
  // Particles thin out over the face so the expression stays readable
  if (front) {
    vec2 face = vec2(head.x - stage.x, stage.y - head.y + cue.w) / stage.z;
    sum *= mix(0.12, 1.0, ease(0.035, 0.085, length(p - face)));
  }
  vec2 rim = min(spot, 1.0 - spot);
  result = sum * ease(0.0, 0.07, rim.x) * ease(0.0, 0.03, spot.y);
}`;
