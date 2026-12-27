// Вода: глибина, хвилі, відблиски сонця, піна біля берега.
varying vec3 worldPos;
uniform float time;
uniform vec3 sun;
uniform sampler2D heightMap;
void main() {
  vec2 p = worldPos.xz, uv = (p - mapBox.xy) / mapBox.zw;
  float depth = .62, swamp = 0.;
  vec2 fog = vec2(0.);
  if (uv.x > 0. && uv.y > 0. && uv.x < 1. && uv.y < 1.) {
    vec4 ground = texture2D(heightMap, uv);
    depth = .7 - ground.r;
    swamp = smoothstep(.3, .6, ground.g);
    fog = fogAt(p);
  }
  float seen = smoothstep(.42, .58, fog.r);
  vec3 color;
  float alpha;
  if (seen < .004) {
    color = paperMap(p) * 2.05;
    alpha = 1.;
  } else {
    vec2 wavesA = p * 3.1 + vec2(time * .22, time * .13), wavesB = p * 6.3 - vec2(time * .17, -time * .21);
#ifdef LITE
    float n0 = 1.5 * fbm(wavesA), nx = 1.5 * fbm(wavesA + vec2(.12, 0.)), nz = 1.5 * fbm(wavesA + vec2(0., .12));
#else
    float n0 = fbm(wavesA) + .5 * fbm(wavesB), nx = fbm(wavesA + vec2(.12, 0.)) + .5 * fbm(wavesB + vec2(.12, 0.)), nz = fbm(wavesA + vec2(0., .12)) + .5 * fbm(wavesB + vec2(0., .12));
#endif
    vec3 normal = normalize(vec3((n0 - nx) * 1.5, 1., (n0 - nz) * 1.5));
    vec3 view = normalize(cameraPosition - worldPos);
    float largeNoise = fbm(p * .45 + 3.);
    vec3 deep = mix(vec3(.006, .075, .125), vec3(.012, .115, .165), largeNoise), mid = vec3(.02, .27, .30), shallow = vec3(.16, .50, .44);
    color = mix(shallow, mid, smoothstep(.02, .22, depth));
    color = mix(color, deep, smoothstep(.16, .55, depth));
    color = mix(color, vec3(.045, .085, .06), swamp);
    float fresnel = pow(1. - max(dot(normal, view), 0.), 4.);
    color = mix(color, vec3(.42, .60, .68), fresnel * mix(.5, .95, swamp) + swamp * .12);
    color *= .86 + .28 * (n0 - .35);
    vec3 halfway = normalize(view + sun);
    color += vec3(1., .93, .78) * pow(max(dot(normal, halfway), 0.), 420.) * .32 * smoothstep(.45, .75, largeNoise + .1) * (1. - swamp);
    float ripple = valueNoise(p * 5. + time * .15);
    float shoreFoam = smoothstep(.055, .0, depth + (ripple - .5) * .05);
    float phase = fract(time * .085 + valueNoise(p * 1.1) * 1.4);
    float foamLine = smoothstep(.022, .0, abs(depth - (.20 - phase * .19) + (ripple - .5) * .03)) * sin(phase * 3.14);
    float foam = clamp(shoreFoam * .75 + foamLine * .6, 0., 1.) * smoothstep(.25, .6, valueNoise(p * 17. + time * .3) + .25);
    color = mix(color, vec3(.93, .97, .96), foam * .85 * (1. - swamp));
    color = drawMarks(color, p, .85);
    color = mix(color * vec3(.45, .48, .52), color, smoothstep(.3, .8, fog.g));
    alpha = mix(.5, .97, smoothstep(.0, .26, depth)) * smoothstep(-.005, .02, depth);
    alpha = max(alpha, swamp * .8 * smoothstep(-.002, .012, depth));
    if (seen < .996) {
      color = mix(paperMap(p) * 2.05, color, seen);
      alpha = mix(1., alpha, seen);
    }
  }
  gl_FragColor = vec4(color, alpha);
#include <tonemapping_fragment>
#include <encodings_fragment>
}
