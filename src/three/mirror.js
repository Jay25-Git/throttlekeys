import * as THREE from 'three'

// Rear-view mirror. The scene is rendered a second time from a camera facing
// back down the road into an offscreen target, then that target is drawn as a
// rounded panel across the top of the screen.
//
// The rounding is done in the shader with a signed-distance box rather than a
// mask texture, so the corners stay crisp at any size, and the image is
// flipped in x because that is what a mirror does.

const WIDTH = 768
const HEIGHT = 208

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`

const fragmentShader = /* glsl */ `
  precision highp float;
  uniform sampler2D uMirror;
  uniform vec2 uHalfSize;   // panel half-size in clip space
  uniform vec2 uCentre;     // panel centre in clip space
  uniform float uRadius;    // corner radius in clip space
  uniform float uAspect;
  varying vec2 vUv;

  // Rounded-box signed distance, in aspect-corrected space so the corners are
  // circular rather than egg-shaped on a wide canvas.
  float roundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
  }

  void main() {
    vec2 clip = vUv * 2.0 - 1.0;
    vec2 p = (clip - uCentre) * vec2(uAspect, 1.0);
    vec2 b = uHalfSize * vec2(uAspect, 1.0);
    float d = roundedBox(p, b, uRadius);

    // Panel-local uv, mirrored horizontally.
    vec2 local = (clip - uCentre) / uHalfSize * 0.5 + 0.5;
    local.x = 1.0 - local.x;

    vec3 image = texture2D(uMirror, clamp(local, 0.0, 1.0)).rgb;

    float edge = fwidth(d) * 1.5;
    float inside = 1.0 - smoothstep(-edge, edge, d);
    // Bright hairline frame just outside the glass.
    float frame = (1.0 - smoothstep(0.0, edge * 2.0, abs(d))) * 0.85;

    vec3 colour = mix(image, vec3(0.78, 0.80, 0.86), frame);
    float alpha = max(inside, frame);
    if (alpha < 0.004) discard;
    gl_FragColor = vec4(colour, alpha);
  }
`

export default class RearMirror {
  constructor(renderer) {
    this.renderer = renderer
    this.enabled = false

    this.target = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
    })

    this.camera = new THREE.PerspectiveCamera(58, WIDTH / HEIGHT, 0.4, 900)
    this.lookTarget = new THREE.Vector3()

    // A clip-space triangle pair; the panel is cut out of it in the shader.
    this.overlayScene = new THREE.Scene()
    this.overlayCamera = new THREE.Camera()
    this.material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uMirror: { value: this.target.texture },
        uHalfSize: { value: new THREE.Vector2(0.21, 0.085) },
        uCentre: { value: new THREE.Vector2(0, 0.845) },
        uRadius: { value: 0.03 },
        uAspect: { value: 1 },
      },
    })
    this.overlayScene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material))
  }

  setEnabled(on) {
    this.enabled = on
  }

  resize(width, height) {
    this.material.uniforms.uAspect.value = width / Math.max(height, 1)
    // Keep the panel a sensible fraction of the screen on any shape of window.
    const halfW = Math.min(0.26, (height / Math.max(width, 1)) * 0.52)
    this.material.uniforms.uHalfSize.value.set(halfW, halfW * 0.34)
    this.material.uniforms.uCentre.value.set(0, 1 - halfW * 0.34 - 0.045)
  }

  // Render the view behind the car into the offscreen target.
  renderView(scene, { lane, distance, height = 1.0 }) {
    if (!this.enabled) return
    this.camera.position.set(lane, height, distance - 0.4)
    this.lookTarget.set(lane, height * 0.78, distance - 60)
    this.camera.lookAt(this.lookTarget)

    const prevTarget = this.renderer.getRenderTarget()
    this.renderer.setRenderTarget(this.target)
    this.renderer.clear()
    this.renderer.render(scene, this.camera)
    this.renderer.setRenderTarget(prevTarget)
  }

  // Composite the panel over the finished frame.
  draw() {
    if (!this.enabled) return
    const prevAutoClear = this.renderer.autoClear
    this.renderer.autoClear = false
    this.renderer.render(this.overlayScene, this.overlayCamera)
    this.renderer.autoClear = prevAutoClear
  }

  dispose() {
    this.target.dispose()
    this.material.dispose()
  }
}
