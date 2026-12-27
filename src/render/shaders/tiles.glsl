// Шестикутна сітка, позначки клітинок і стара паперова мапа на незвіданих землях.
// fogMap: R – розвідано, G – видно зараз. ownerMap – колір власника. markMap: R – можна дійти, G – ціль, B – вибрано, A – поле.
uniform sampler2D fogMap, ownerMap, markMap;
uniform vec4 mapBox;
uniform vec2 mapSize;
uniform float gridOpacity;
vec2 nearTile, secondTile;

float hexEdge(vec2 q) {
  float r = floor(q.y / 1.5 + .5);
  float best = 9., sec = 9.;
  for (float j = -1.; j <= 1.; j++) {
    float y = r + j;
    float o = .5 * mod(y, 2.);
    float c = floor(q.x / 1.7320508 - o + .5);
    for (float k = -1.; k <= 1.; k++) {
      vec2 m = vec2(1.7320508 * (c + k + o), 1.5 * y);
      float d = distance(q, m);
      if (d < best) {
        sec = best;
        secondTile = nearTile;
        best = d;
        nearTile = vec2(c + k, y);
      } else if (d < sec) {
        sec = d;
        secondTile = vec2(c + k, y);
      }
    }
  }
  return sec - best;
}

vec4 tileData(sampler2D t, vec2 i) {
  if (i.x < 0. || i.y < 0. || i.x >= mapSize.x || i.y >= mapSize.y) return vec4(0.);
  return texture2D(t, (i + .5) / mapSize);
}

vec2 fogAt(vec2 p) {
  vec2 w = p + (vec2(valueNoise(p * 2.3), valueNoise(p * 2.3 + 9.)) - .5) * .5;
  return texture2D(fogMap, (w - mapBox.xy) / mapBox.zw).rg;
}

vec3 drawMarks(vec3 c, vec2 p, float strength) {
  float e = hexEdge(p);
  vec4 a = tileData(ownerMap, nearTile), b = tileData(ownerMap, secondTile), m = tileData(markMap, nearTile);
  c = mix(c, c * .45, gridOpacity * (1. - smoothstep(.014, .04, e)) * .5 * strength);
  if (a.a > .5 && (abs(a.a - b.a) > .1 || distance(a.rgb, b.rgb) > .03)) {
    vec3 k = pow(a.rgb, vec3(2.2));
    c = mix(c, k, (1. - smoothstep(.09, .13, e)) * .9);
    c = mix(c, k, (1. - smoothstep(.1, .5, e)) * .16);
  }
  if (m.r > .5) {
    c = mix(c, vec3(1.), smoothstep(.13, .16, e) * (1. - smoothstep(.18, .22, e)) * .62);
    c = mix(c, vec3(1.), .035);
  }
  if (m.g > .5) {
    c = mix(c, vec3(.95, .06, .02), smoothstep(.05, .09, e) * (1. - smoothstep(.22, .28, e)) * .95);
    c = mix(c, vec3(.9, .05, .02), .2);
  }
  if (m.b > .5) c = mix(c, vec3(1., .93, .55), smoothstep(.05, .09, e) * (1. - smoothstep(.22, .3, e)));
  return c;
}

vec3 paperMap(vec2 p) {
  float n = fbm(p * .7), f = fbm(p * 9.);
  vec3 c = mix(vec3(.33, .245, .135), vec3(.47, .37, .225), n + (f - .5) * .45);
  float e = hexEdge(p);
  c *= 1. - .16 * (1. - smoothstep(.01, .035, e));
  float w = abs(fract(p.y * .55 + .22 * sin(p.x * 1.1) + fbm(p * .4) * .7) - .5);
  c *= 1. - .07 * smoothstep(.03, .0, w) * step(.55, valueNoise(p * .5 + 4.));
  return c;
}
