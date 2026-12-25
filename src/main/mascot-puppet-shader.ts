export const PUPPET_VERTEX = `#version 300 es
out vec2 spot;
void main() {
  vec2 corner = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  spot = vec2(corner.x, 1.0 - corner.y);
  gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
}`;

export const PUPPET_FRAGMENT = `#version 300 es
precision highp float;
in vec2 spot;
out vec4 result;
uniform sampler2D body, bangs, white, iris, lash, lip, open, oh, joy, spark;
uniform vec4 view;
uniform vec4 head;
uniform vec4 face;
uniform vec4 move;
uniform vec4 frame;
uniform vec2 size, gaze, mouthOpen, mouthOh, pivot, headCenter, headRadius;
uniform vec4 neck, headSides, fringeRange, fringeSides;
uniform vec4 lids[2];
uniform vec4 bends[2];
uniform vec4 swayLine[4];
uniform vec4 swayMove[4];
uniform vec4 skirt;
uniform float time, wind, least;
uniform vec4 scale;
uniform float dash;
uniform vec4 aura;
uniform vec4 magic;
float squeeze = 1.0;

vec4 pick(sampler2D image, vec2 q, vec2 span) {
  vec2 inside = step(vec2(0.0), q) * step(q, vec2(1.0));
  vec2 texel = view.zw / span;
  return textureGrad(image, q, dFdx(spot) * texel / vec2(squeeze, 1.0), dFdy(spot) * texel) * inside.x * inside.y;
}
vec4 whole(sampler2D image, vec2 p) { return pick(image, p / size, size); }
vec4 part(sampler2D image, vec2 p) {
  return pick(image, (p - frame.xy) / (frame.zw - frame.xy), frame.zw - frame.xy);
}
vec4 over(vec4 below, vec4 above) { return above + below * (1.0 - above.a); }
float ease(float a, float b, float x) {
  float t = clamp((x - a) / (b - a), 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t);
}

vec2 stance(vec2 p) {
  float high = clamp((neck.w - p.y) / neck.w, 0.0, 1.1);
  float hem = ease(skirt.x, skirt.y, p.y) * ease(skirt.z, skirt.y, p.y);
  return vec2(move.x * high * high + skirt.w * wind * sin(time * 1.25) * hem,
    -2.6 * move.z * ease(skirt.x, neck.y, p.y) - move.y);
}
vec2 swing(vec2 p) {
  vec2 total = vec2(0.0);
  for (int i = 0; i < 4; i++) {
    vec2 root = swayLine[i].xy, line = swayLine[i].zw - swayLine[i].xy;
    float along = clamp(dot(p - root, line) / dot(line, line), 0.0, 1.0);
    float weight = ease(swayMove[i].z, swayMove[i].z * 0.35, length(p - root - line * along)) * along;
    float phase = float(i) * 0.9;
    total += weight * vec2(
      swayMove[i].x * sin(time * 1.45 + phase - along * 2.2) - move.x * 0.35,
      swayMove[i].y * sin(time * 1.6 + phase - along * 3.0) + (move.y * 0.7 + move.w) * swayMove[i].y / 9.0) * wind;
  }
  return total;
}
vec2 turn(vec2 p) {
  float w = ease(neck.x, neck.y, p.y) * ease(headSides.w, headSides.z, p.x) * ease(headSides.x, headSides.y, p.x);
  float a = head.z * w;
  vec2 q = p - pivot;
  vec2 spun = vec2(cos(a) * q.x - sin(a) * q.y, sin(a) * q.x + cos(a) * q.y) - q;
  vec2 c = (p - headCenter) / headRadius;
  float round_ = max(0.0, 1.0 - dot(c, c));
  return spun + w * vec2(head.x * (3.0 + 5.0 * round_), head.y * (2.0 + 4.0 * round_));
}
vec2 fringe(vec2 p) {
  float w = ease(fringeRange.x, fringeRange.y, p.y) * ease(fringeSides.x, fringeSides.y, p.x) * ease(fringeSides.w, fringeSides.z, p.x);
  return w * vec2(head.x * 2.6 + 1.1 * sin(time * 1.7 + p.x * 0.05) * wind - head.z * 26.0, head.y * 1.8);
}
vec2 source(vec2 p, bool front) {
  vec2 q = p;
  for (int i = 0; i < 4; i++) {
    vec2 d = stance(q) + swing(q) + turn(q);
    if (front) d += fringe(q);
    q = p - d;
  }
  return q;
}
float ink(float away, float thick, float dot_) {
  return clamp((thick - away) / dot_ + 0.5, 0.0, 1.0) * min(1.0, 2.0 * thick / dot_);
}
float stroke(vec2 p, vec2 a, vec2 b, float dot_) {
  vec2 d = b - a;
  float h = clamp(dot(p - a, d) / dot(d, d), 0.0, 1.0);
  return ink(length(p - a - d * h), 0.85 - h * 0.6, dot_);
}

void main() {
  vec2 p = view.xy + spot * view.zw, here = p;
  // Glitch and pixel tricks move the sample point before the pose is undone
  float row = floor(p.y / 26.0), beat = floor(magic.w * 16.0);
  float slip = fract(sin(dot(vec2(row, beat), vec2(12.9898, 78.233))) * 43758.5453);
  p.x += (slip - 0.5) * 90.0 * magic.x * step(0.62, slip);
  float block = 34.0 * magic.y;
  if (block > 2.0) p = (floor(p / block) + 0.5) * block;
  // Dash, then spin and squash around the feet
  p.x -= dash;
  vec2 foot = vec2(scale.w, neck.w - move.y);
  squeeze = abs(scale.x) < 0.05 ? 0.05 : scale.x * scale.y;
  p = foot + (p - foot) / vec2(squeeze, scale.z);
  vec2 q = source(p, false);
  vec4 color = whole(body, q);

  float middle = (lids[0].x + lids[0].y + lids[1].x - lids[1].y) * 0.5;
  int side = q.x < middle ? 0 : 1;
  vec4 lid = lids[side], bend = bends[side];
  float x = (q.x - lid.x) / lid.y;
  float outer = side == 0 ? -1.0 : 1.0;
  float low = lid.z - bend.x * x * x + bend.y * x;
  float up = lid.w + x * x * (x > 0.0 ? bend.w : bend.z);
  float tall = max(low - up, 0.0), wide = face.x, awake = 1.0 - face.y;
  vec2 ball = vec2(q.x, low + (q.y - low) / max(wide, 0.02));
  float seen = awake * step(0.06, wide);
  vec4 whites = part(white, ball) * seen;
  color = over(color, whites);
  color = over(color, part(iris, ball - gaze) * whites.a);

  float drop = (1.0 - wide) * tall * 0.86;
  float shut = ease(0.3, 0.05, wide) * awake;
  float trim = mix(1.0, ease(up + 10.0, up + 6.0, q.y - drop), 1.0 - wide);
  color = over(color, part(lash, q - vec2(0.0, drop)) * awake * trim * (1.0 - shut));
  float edge = max(1.0 - x * x, 0.0);
  float thick = (1.3 + 1.1 * max(outer * x, 0.0)) * sqrt(edge);
  float dot_ = max(view.w * abs(dFdy(spot.y)), 0.9);
  float line = ink(abs(q.y - low + 1.8), thick, dot_) * step(0.0001, edge);
  for (int i = 0; i < 3; i++) {
    vec2 root = vec2(lid.x + outer * (lid.y * 0.86 - float(i) * 4.2), lid.z - 6.0 + float(i) * 1.4);
    line = max(line, stroke(q, root, root + vec2(outer * 4.5, 2.8 + float(i) * 0.5), dot_) * 0.9);
  }
  color = over(color, vec4(0.16, 0.085, 0.12, 1.0) * line * shut);
  color = over(color, part(joy, q) * face.y);

  color = over(color, part(lip, q) * (1.0 - clamp(face.z + face.w, 0.0, 1.0)));
  float gape = max(face.z, least);
  color = over(color, part(open, mouthOpen + (q - mouthOpen) / vec2(mix(0.8, 1.0, gape), gape)) * ease(0.05, 0.2, face.z));
  color = over(color, part(oh, mouthOh + (q - mouthOh) / max(face.w, 0.05)) * ease(0.05, 0.2, face.w));
  color = over(color, part(bangs, source(p, true)));

  float twinkle = 0.55 + 0.45 * sin(time * 2.0 + floor(p.x / 60.0) * 1.7 + floor(p.y / 60.0));
  color.rgb *= mix(0.72, 1.0, min(abs(scale.x) * 1.4, 1.0));
  // A band of light runs over the figure while a skill charges
  float band = (here.x + here.y * 0.6 - magic.z) / 90.0;
  color.rgb += aura.rgb * color.a * (0.45 * exp(-band * band) + 0.12 * aura.a);
  color.rgb = min(color.rgb, vec3(color.a));
  float halo = max(textureLod(body, q / size, 5.0).a, textureLod(body, q / size, 6.3).a * 0.8);
  vec2 past = max(max(-q, q - size), vec2(0.0));
  float rim = halo * aura.a * 0.85 * ease(60.0, 0.0, max(past.x, past.y));
  color = over(vec4(aura.rgb, 1.0) * rim, color);
  result = over(whole(spark, here) * mix(1.0, twinkle, wind), color);
}`;
