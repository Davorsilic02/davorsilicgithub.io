import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/* ===== matita.js — disegna una scena 3D come a matita, o come oggetto vero =====
   Ogni pezzo ha il suo valore "disegno" (1 = tratto a matita, 0 = materiale reale),
   quindi nella stessa immagine un pezzo puo' essere vero e gli altri solo tracciati.
   Tre passaggi: 1) la scena normale, 2) una mappa con normali, numero del pezzo e
   valore "disegno", 3) un foglio finale che unisce contorni, tratteggio e materiali. */

const VERTICI_FOGLIO = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';

const FRAMMENTI_FOGLIO = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tVero, tMappa, tFondo;
uniform vec2 uRis; uniform float uDpr, uSeme, uTraccia, uOmbraDisegnata, uVicino, uLontano, uCorpo;
uniform vec3 uGrafite, uCarta;

float caso(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float rumore(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(caso(i), caso(i + vec2(1., 0.)), f.x), mix(caso(i + vec2(0., 1.)), caso(i + vec2(1., 1.)), f.x), f.y);
}
float metri(vec2 uv){ float z = texture2D(tFondo, uv).x * 2. - 1.; return 2. * uVicino * uLontano / (uLontano + uVicino - z * (uLontano - uVicino)); }

// contorno: dove cambiano pezzo, profondita' o inclinazione. In y quanto il pezzo e' "disegnato"
vec2 contorno(vec2 uv, float r){
  vec2 d = r * uDpr / uRis;
  vec4 a = texture2D(tMappa, uv + vec2(d.x, d.y)), b = texture2D(tMappa, uv - vec2(d.x, d.y));
  vec4 c = texture2D(tMappa, uv + vec2(-d.x, d.y)), e = texture2D(tMappa, uv + vec2(d.x, -d.y));
  float pieno = max(max(a.a, b.a), max(c.a, e.a));
  if (pieno < .5) return vec2(0.);
  float bordo = step(.5, abs(a.b - b.b) + abs(c.b - e.b));
  float piega = smoothstep(.22, .75, length(a.xy - b.xy) + length(c.xy - e.xy));
  float za = metri(uv + d), zb = metri(uv - d), zc = metri(uv + vec2(-d.x, d.y)), ze = metri(uv + vec2(d.x, -d.y));
  float salto = smoothstep(.02, .05, (abs(za - zb) + abs(zc - ze)) / min(min(za, zb), min(zc, ze)));
  return vec2(max(bordo, max(salto, piega * .75)), clamp(pieno - 1., 0., 1.));
}
float tratto(vec2 p, float ang, float passo, float forza){
  float c = cos(ang), s = sin(ang);
  vec2 q = vec2(c * p.x + s * p.y, -s * p.x + c * p.y);
  q.y += (rumore(q * vec2(.011, .04) + uSeme) - .5) * 6.;
  float riga = floor(q.y / passo), f = abs(fract(q.y / passo) - .5) * 2.;
  float vuoti = rumore(vec2(q.x * .022 + riga * 17.3, riga * 3.1 + uSeme));
  float largo = forza * (.45 + .7 * vuoti);
  return smoothstep(largo + .28, largo - .12, f) * smoothstep(0., .2, forza);
}
void main(){
  vec2 p = gl_FragCoord.xy / uDpr;
  vec4 vero = texture2D(tVero, vUv), mappa = texture2D(tMappa, vUv);
  vec3 col = vero.a > .001 ? vero.rgb / vero.a : vec3(0.);
  col = linearToOutputTexel(vec4(toneMapping(col), 1.)).rgb;
  float grana = rumore(p * .95) * .6 + rumore(p * 2.1) * .4;
  float gd = smoothstep(.12, .55, grana);

  // il disegno compare come tracciato a mano, da sinistra a destra
  float mano = rumore(p * .012 + 3.) * .35 + vUv.x * .75;
  float fatto = smoothstep(mano, mano + .06, uTraccia * 1.25);

  float dis = mappa.a > .5 ? clamp(mappa.a - 1., 0., 1.) : 0.;
  vec4 esce = vec4(col, vero.a);
  if (mappa.a > .5) {
    float L = dot(col, vec3(.3, .59, .11));
    float h1 = tratto(p, -.85, 5.2, clamp((.80 - L) / .55, 0., 1.));
    float h2 = tratto(p, -.35, 4.6, clamp((.46 - L) / .40, 0., 1.));
    float h3 = tratto(p, .75, 4.2, clamp((.25 - L) / .25, 0., .9));
    float segno = 1. - (1. - .50 * h1) * (1. - .55 * h2) * (1. - .55 * h3);
    segno *= mix(.45, 1., gd) * fatto;
    esce = mix(esce, vec4(mix(uCarta, uGrafite, segno), uCorpo * fatto), dis);
  } else if (vero.a > .001) {
    // ombra a terra: sfumata con l'oggetto vero, tratteggiata con il disegno
    float o = tratto(p, -.2, 5.5, clamp(vero.a * 2.2, 0., .8)) * gd * .55 * fatto;
    esce = mix(vec4(uGrafite * 0. + .08, vero.a), vec4(uGrafite, o), uOmbraDisegnata);
  }
  // due passate di contorno leggermente diverse, come un tratto ripassato
  vec2 m1 = (vec2(rumore(p * .028 + uSeme), rumore(p * .028 + uSeme + 9.)) - .5) * 2.6 * uDpr / uRis;
  vec2 m2 = (vec2(rumore(p * .017 + uSeme + 21.), rumore(p * .017 + uSeme + 33.)) - .5) * 7. * uDpr / uRis;
  vec2 c1 = contorno(vUv + m1, .62), c2 = contorno(vUv + m2, .4);
  float linea = max(c1.x * c1.y * mix(.72, 1., gd), c2.x * c2.y * .42 * gd) * fatto;
  esce.rgb = mix(esce.rgb, uGrafite, linea / max(linea + esce.a * (1. - linea), .0001));
  esce.a = linea + esce.a * (1. - linea);
  gl_FragColor = vec4(esce.rgb * esce.a, esce.a);
}`;

const VERTICI_MAPPA = 'varying vec3 vN; varying vec3 vW; void main(){ vN = normalMatrix * normal; vec4 w = modelMatrix * vec4(position, 1.); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }';
const FRAMMENTI_MAPPA = 'varying vec3 vN; varying vec3 vW; uniform float uNumero, uDisegno, uTaglio; void main(){ vec3 n = normalize(vN) * (gl_FrontFacing ? 1. : -1.); float d = max(uDisegno, smoothstep(uTaglio - .004, uTaglio + .004, vW.x)); gl_FragColor = vec4(n.xy, uNumero, 1. + d); }';

export class Matita {
    constructor(contenitore, opzioni = {}) {
        this.contenitore = contenitore;
        this.fermo = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.dprMax = opzioni.dprMax || 1.75;
        const r = this.renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'high-performance' });
        r.setClearColor(0x000000, 0);
        r.toneMapping = THREE.NeutralToneMapping;
        r.toneMappingExposure = opzioni.esposizione || 1.0;
        r.shadowMap.enabled = true;
        r.shadowMap.type = THREE.PCFSoftShadowMap;
        contenitore.appendChild(r.domElement);

        this.scena = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(opzioni.fov || 24, 1, 0.02, 6);
        // ogni scena ha la propria luce ambientale: quella di un altro renderer non si vede
        const pm = new THREE.PMREMGenerator(r);
        this.scena.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture;
        this.scena.environmentIntensity = opzioni.ambiente || 0.9;
        this.luci();

        this.uTaglio = { value: 1e3 };
        this.vero = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
        this.mappa = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
        this.mappa.depthTexture = new THREE.DepthTexture(4, 4);
        this.foglio = new THREE.ShaderMaterial({
            vertexShader: VERTICI_FOGLIO, fragmentShader: FRAMMENTI_FOGLIO,
            uniforms: {
                tVero: { value: this.vero.texture }, tMappa: { value: this.mappa.texture }, tFondo: { value: this.mappa.depthTexture },
                uRis: { value: new THREE.Vector2(1, 1) }, uDpr: { value: 1 }, uSeme: { value: 0 }, uTraccia: { value: 1 },
                uOmbraDisegnata: { value: 0 }, uVicino: { value: this.camera.near }, uLontano: { value: this.camera.far }, uCorpo: { value: 1 },
                uGrafite: { value: new THREE.Color(0x232427).convertLinearToSRGB().convertSRGBToLinear() }, uCarta: { value: new THREE.Vector3(.957, .957, .949) }
            },
            depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor
        });
        this.foglio.uniforms.uGrafite.value = new THREE.Vector3(.137, .141, .153);
        this.scenaFoglio = new THREE.Scene();
        const quadro = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.foglio);
        quadro.frustumCulled = false;
        this.scenaFoglio.add(quadro);
        this.cameraFoglio = new THREE.Camera();
        this.pezzi = [];
        this.senzaMappa = [];
        this.misura();
        new ResizeObserver(() => { this.misura(); if (this.fuoriCiclo) this.fuoriCiclo(); }).observe(contenitore);
    }
    luci() {
        const chiave = new THREE.DirectionalLight(0xffffff, 2.4);
        chiave.position.set(-0.35, 0.75, 0.55);
        chiave.castShadow = true;
        chiave.shadow.mapSize.set(1024, 1024);
        Object.assign(chiave.shadow.camera, { near: 0.05, far: 3, left: -0.25, right: 0.25, top: 0.25, bottom: -0.25 });
        chiave.shadow.radius = 6; chiave.shadow.bias = -0.0006; chiave.shadow.normalBias = 0.0006;
        const bordo = new THREE.DirectionalLight(0xffffff, 1.6);
        bordo.position.set(0.5, 0.35, -0.5);
        this.scena.add(chiave, bordo, new THREE.AmbientLight(0xffffff, 0.35));
    }
    aggiungiPezzo(mesh) {
        const m = new THREE.ShaderMaterial({
            vertexShader: VERTICI_MAPPA, fragmentShader: FRAMMENTI_MAPPA, side: THREE.DoubleSide,
            uniforms: { uNumero: { value: this.pezzi.length + 1 }, uDisegno: { value: 1 }, uTaglio: this.uTaglio }
        });
        this.pezzi.push({ mesh, mappa: m });
        return m.uniforms.uDisegno;
    }
    aggiungiOmbra(raggio, y) {
        const piano = new THREE.Mesh(new THREE.PlaneGeometry(raggio * 2, raggio * 2), new THREE.ShadowMaterial({ opacity: 0.3 }));
        piano.rotation.x = -Math.PI / 2; piano.position.y = y; piano.receiveShadow = true;
        this.scena.add(piano); this.senzaMappa.push(piano);
        return piano;
    }
    misura() {
        const l = Math.max(1, this.contenitore.clientWidth), a = Math.max(1, this.contenitore.clientHeight);
        const dpr = Math.min(window.devicePixelRatio || 1, this.dprMax);
        this.larghezza = l; this.altezza = a;
        this.renderer.setPixelRatio(dpr); this.renderer.setSize(l, a);
        const L = Math.floor(l * dpr), A = Math.floor(a * dpr);
        this.vero.setSize(L, A); this.mappa.setSize(L, A);
        this.foglio.uniforms.uRis.value.set(L, A); this.foglio.uniforms.uDpr.value = dpr;
        this.camera.aspect = l / a; this.camera.updateProjectionMatrix();
    }
    disegna(tempo) {
        const r = this.renderer;
        // il tratto "respira" otto volte al secondo, come fogli ridisegnati a mano
        if (!this.fermo) this.foglio.uniforms.uSeme.value = Math.floor(tempo * 6) % 4 * 1.7;
        r.setRenderTarget(this.vero); r.clear(); r.render(this.scena, this.camera);
        const prima = this.pezzi.map(q => q.mesh.material);
        this.pezzi.forEach(q => { q.mesh.material = q.mappa; });
        const vis = this.senzaMappa.map(o => o.visible);
        this.senzaMappa.forEach(o => { o.visible = false; });
        const ombre = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
        r.setRenderTarget(this.mappa); r.clear(); r.render(this.scena, this.camera);
        r.shadowMap.autoUpdate = ombre;
        this.pezzi.forEach((q, i) => { q.mesh.material = prima[i]; });
        this.senzaMappa.forEach((o, i) => { o.visible = vis[i]; });
        r.setRenderTarget(null); r.render(this.scenaFoglio, this.cameraFoglio);
    }
    // chiama fn(tempo, dt) a ogni fotogramma, ma solo mentre il riquadro si vede
    ciclo(fn) {
        let vivo = false, ultimo = 0;
        const passo = (ms) => {
            if (!vivo) return;
            requestAnimationFrame(passo);
            const t = ms / 1000, dt = Math.min(.05, t - ultimo); ultimo = t;
            fn(t, dt); this.disegna(t);
        };
        new IntersectionObserver(voci => {
            const si = voci[voci.length - 1].isIntersecting;
            if (si && !vivo) { vivo = true; requestAnimationFrame(passo); } else if (!si) vivo = false;
        }, { rootMargin: '80px' }).observe(this.contenitore);
    }
}
