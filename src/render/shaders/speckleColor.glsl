// Дрібна зернистість кольору, щоб моделі не здавалися пластиковими.
float grain = valueNoise(worldPos.xz * 52. + worldPos.y * 37.) * .6 + valueNoise(worldPos.zy * 93.) * .4;
diffuseColor.rgb *= mix(1., .42 + grain * 1.15, SPECKLE);
float visible = texture2D(fogMap, (worldPos.xz - mapBox.xy) / mapBox.zw).g;
diffuseColor.rgb *= mix(.42, 1., smoothstep(.3, .8, visible));
