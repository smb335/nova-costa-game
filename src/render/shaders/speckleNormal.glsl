// Дрібна нерівність поверхні моделей. На простій графіці вимкнена.
#ifndef LITE
{
  vec3 q = worldPos * 62.;
  float a = valueNoise(q.xz + q.y), b = valueNoise(q.xz + q.y + vec2(.6, 0.)), c = valueNoise(q.xz + q.y + vec2(0., .6));
  normal = normalize(normal - (viewMatrix * vec4(b - a, (a - .5) * .4, c - a, 0.)).xyz * SPECKLE_BUMP);
}
#endif
