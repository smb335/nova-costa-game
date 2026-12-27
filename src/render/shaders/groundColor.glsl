// Колір землі: трава, холми, скелі, сніг, болото, джунглі, пісок, поля колоній.
vec2 p = worldPos.xz;
vec2 fog = fogAt(p);
float seen = smoothstep(.42, .58, fog.r);
if (seen < .004) diffuseColor.rgb = paperMap(p);
else {
  float noiseLarge = fbm(p * 1.3), noiseMedium = fbm(p * 5.),
#ifdef LITE
  noiseFine = valueNoise(p * 31.)
#else
  noiseFine = fbm(p * 22.)
#endif
  , noiseGrain = valueNoise(p * 70.);
  float slope = 1. - normalize(worldNormal).y;
  float height = worldPos.y;
  vec3 lush = mix(vec3(.105, .19, .035), vec3(.21, .29, .06), noiseMedium), dry = mix(vec3(.36, .31, .11), vec3(.27, .27, .08), noiseMedium);
  vec3 grass = mix(lush, dry, smoothstep(.42, .68, noiseLarge + (noiseFine - .5) * .25));
  grass *= .72 + noiseFine * .62;
  grass *= .88 + noiseGrain * .24;
  vec3 dirt = mix(vec3(.21, .13, .065), vec3(.36, .25, .13), noiseFine);
  vec3 hillColor = mix(mix(vec3(.30, .27, .085), vec3(.20, .23, .06), noiseLarge), vec3(.42, .35, .14), noiseMedium * .7) * (.72 + noiseFine * .55);
  hillColor = mix(hillColor, dirt, smoothstep(.10, .26, slope + (noiseFine - .5) * .12));
  float strata = fbm(vec2(p.x * 1.5 + p.y * .7, height * 13. + noiseMedium * 2.));
  vec3 rock = mix(vec3(.13, .12, .11), vec3(.37, .34, .30), strata) * (.65 + noiseFine * .75);
  vec3 mountain = mix(mix(vec3(.17, .19, .06), vec3(.25, .23, .09), noiseMedium), rock, smoothstep(.07, .24, slope + (noiseMedium - .5) * .14 + max(0., height - .75) * .35));
  float snow = smoothstep(1.02, 1.22, height + (noiseMedium - .5) * .34 - slope * .42);
  mountain = mix(mountain, vec3(.86, .90, .96) * (.9 + noiseFine * .12), snow);
  vec3 swamp = mix(vec3(.05, .075, .022), vec3(.13, .15, .045), noiseMedium) * (.65 + noiseFine * .7);
  swamp = mix(swamp, vec3(.06, .05, .028), smoothstep(.06, .0, height));
  vec3 jungle = mix(vec3(.03, .055, .018), vec3(.085, .13, .035), noiseMedium) * (.7 + noiseFine * .6);
  float weightSum = mainWeights.x + mainWeights.y + mainWeights.z + mainWeights.w + extraWeights.x + .0001;
  vec4 weight = max(vec4(0.), mainWeights / weightSum + (noiseMedium - .5) * .18 * step(.02, mainWeights));
  weight = pow(weight, vec4(1.6));
  float jungleWeight = pow(max(0., extraWeights.x / weightSum + (noiseMedium - .5) * .18 * step(.02, extraWeights.x)), 1.6);
  float total = weight.x + weight.y + weight.z + weight.w + jungleWeight + .0001;
  vec3 color = (grass * weight.x + hillColor * weight.y + mountain * weight.z + swamp * weight.w + jungle * jungleWeight) / total;
  vec3 sand = mix(vec3(.60, .47, .28), vec3(.74, .62, .41), noiseMedium) * (.86 + noiseGrain * .2);
  float beach = smoothstep(.115, .055, height + (noiseMedium - .5) * .05) * (1. - smoothstep(.12, .5, mainWeights.w)) * smoothstep(.02, .16, extraWeights.y);
  color = mix(color, sand, beach);
  color = mix(color, vec3(.36, .36, .26), smoothstep(-.02, -.3, height) * (1. - smoothstep(.2, .6, mainWeights.w)));
  color *= mix(1., .72, smoothstep(.03, -.01, height));
  float edge = hexEdge(p);
  vec4 field = tileData(markMap, nearTile);
  if (field.a > .2 && beach < .4) {
    float inField = smoothstep(.34, .42, edge + (noiseMedium - .5) * .08);
    vec2 tileCenter = vec2(1.7320508 * (nearTile.x + .5 * mod(nearTile.y, 2.)), 1.5 * nearTile.y);
    float angle = floor(mod(nearTile.x * 3. + nearTile.y * 5., 6.)) * .5236;
    vec2 local = mat2(cos(angle), sin(angle), -sin(angle), cos(angle)) * (p - tileCenter);
    float side = step(.0, local.x) * 2. - 1.;
    float furrow = smoothstep(.25, .6, abs(fract((side > 0. ? local.y : local.x) * 9.) - .5) * 2.);
    vec3 crop = field.a > .8 ? vec3(.62, .46, .10) : field.a > .6 ? vec3(.16, .30, .05) : vec3(.62, .62, .52);
    vec3 fieldColor = mix(vec3(.17, .10, .05), crop * (.7 + noiseFine * .6), furrow);
    fieldColor = mix(vec3(.22, .24, .07), fieldColor, smoothstep(.02, .05, abs(local.x)));
    color = mix(color, fieldColor, inField);
  }
  color = drawMarks(color, p, 1. - .8 * smoothstep(.12, .45, slope));
  float visible = smoothstep(.3, .8, fog.g);
  color = mix(color * vec3(.40, .43, .50), color, visible);
  if (seen < .996) color = mix(paperMap(p), color, seen);
  diffuseColor.rgb = color;
}
