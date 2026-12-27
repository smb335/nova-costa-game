// Дрібна нерівність поверхні. На простій графіці вимкнена.
#ifndef LITE
if (seen > .004) {
  float amount = (.05 + .13 * mainWeights.z + .05 * mainWeights.y) * seen;
  float here = fbm(p * 16.), east = fbm(p * 16. + vec2(.16, 0.)), south = fbm(p * 16. + vec2(0., .16));
  normal = normalize(normal - (viewMatrix * vec4((east - here), 0., (south - here), 0.)).xyz * amount * 13.4);
}
#endif
