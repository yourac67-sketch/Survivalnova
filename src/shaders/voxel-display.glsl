precision highp float;
varying vec2 vUV;
uniform sampler2D textureSampler;
uniform vec2 screenSize;
uniform float pixelStep;
void main(void) {
  vec2 safeSize = max(screenSize, vec2(1.0));
  float stepSize = max(pixelStep, 1.0);
  vec2 snappedUV = (floor(vUV * safeSize / stepSize) + 0.5) * stepSize / safeSize;
  vec4 color = texture2D(textureSampler, snappedUV);
  color.rgb = (color.rgb - 0.5) * 1.055 + 0.5;
  float edge = length((vUV - 0.5) * vec2(1.0, 0.82));
  float vignette = 1.0 - smoothstep(0.38, 0.9, edge) * 0.12;
  color.rgb *= vignette;
  gl_FragColor = color;
}
