// Some com os braços aos poucos: perto do sax a mão fica inteira, e dali para
// fora o braço se desfaz até sumir, como no filme.
import * as THREE from 'three';

const NEAR = 0.12; // metros do eixo do sax: até aqui, inteiro
const FAR = 0.2;   // daqui em diante, nada
const SECONDS = 0.45;

export class ArmFade {
  goal: number;
  uniforms: { armFade: { value: number; }; armAxis: { value: THREE.Vector2; }; };
  materials: Set<any>;

  constructor() {
    this.goal = 0;
    this.uniforms = { armFade: { value: 0 }, armAxis: { value: new THREE.Vector2() } };
    this.materials = new Set();
  }

  // Eixo vertical do sax, no espaço da cena.
  around(point) {
    this.uniforms.armAxis.value.set(point.x, point.z);
  }

  add(root) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      for (const material of [o.material].flat()) {
        if (this.materials.has(material)) continue;
        this.materials.add(material);
        material.onBeforeCompile = (shader) => {
          Object.assign(shader.uniforms, this.uniforms);
          shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vArm;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nvArm = (modelMatrix * vec4(transformed, 1.0)).xyz;');
          shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vArm;\nuniform float armFade;\nuniform vec2 armAxis;')
            .replace('#include <opaque_fragment>', `#include <opaque_fragment>
  float armKeep = 1.0 - armFade * smoothstep(${NEAR.toFixed(3)}, ${FAR.toFixed(3)}, length(vArm.xz - armAxis));
  if (armKeep < 1.0) {
    // a raiz compensa contar duas vezes: na mistura e nas amostras cobertas
    float armGrain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    armKeep = sqrt(armKeep) + (armGrain - 0.5) * 0.25 * step(0.0001, armKeep);
    if (armKeep < 0.12) discard;
    gl_FragColor.a *= min(armKeep, 1.0);
  }`);
        };
      }
    });
    this._blend();
  }

  // `on`: braços apagados. `instant`: sem a passagem gradual.
  set(on, instant) {
    this.goal = on ? 1 : 0;
    if (instant) this.uniforms.armFade.value = this.goal;
    this._blend();
  }

  // Um passo da passagem; diz se ainda falta.
  step(dt) {
    const { armFade } = this.uniforms;
    if (armFade.value === this.goal) return false;
    const way = Math.sign(this.goal - armFade.value);
    armFade.value = THREE.MathUtils.clamp(armFade.value + way * dt / SECONDS, 0, 1);
    this._blend();
    return true;
  }

  // Só mistura com o fundo quando há o que apagar: inteiro, o braço é opaco. O
  // alphaToCoverage faz o pedaço quase apagado ocupar só parte do pixel; sem ele, o
  // braço invisível na frente da mão abriria um buraco nela.
  _blend() {
    const fading = this.goal > 0 || this.uniforms.armFade.value > 0;
    for (const material of this.materials) {
      if (material.transparent === fading) continue;
      material.transparent = fading;
      material.alphaToCoverage = fading;
      material.needsUpdate = true;
    }
  }
}
