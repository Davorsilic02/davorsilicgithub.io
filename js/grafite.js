import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Matita } from './matita.js';

/* ===== pagina prodotto "Grafite" — modello "occhiale-3dm" =====
   L'idea: Grafite e' la matita. La pagina e' un foglio, gli occhiali nascono
   disegnati e diventano veri mentre si scorre. Il disegno a matita sta in matita.js;
   qui ci sono il racconto legato allo scroll, i tre dettagli e i colori. */

document.addEventListener('DOMContentLoaded', function() {
    const btnMenu = document.querySelector('.btn-menu');
    const btnClose = document.querySelector('.btn-close');
    const mobileNavWrapper = document.querySelector('.mobile-nav-wrapper');
    if (!btnMenu || !mobileNavWrapper) return;
    const navLinks = document.querySelectorAll('.mobile-nav-wrapper .nav-link');
    btnMenu.addEventListener('click', function() {
        mobileNavWrapper.style.display = 'flex';
        setTimeout(() => mobileNavWrapper.classList.add('show'), 10);
    });
    function closeMenu() {
        mobileNavWrapper.classList.remove('show');
        setTimeout(() => { if (!mobileNavWrapper.classList.contains('show')) mobileNavWrapper.style.display = 'none'; }, 300);
    }
    btnClose.addEventListener('click', closeMenu);
    mobileNavWrapper.addEventListener('click', function(e) {
        let isLink = false;
        navLinks.forEach(l => { if (l.contains(e.target)) isLink = true; });
        if (!isLink) closeMenu();
    });
});


/* ===== i pezzi del file: non hanno nomi leggibili ("mesh-N"), la mappa viene dalle
   coordinate reali. "mesh-0" e' il piedistallo d'appoggio di Rhino e "mesh-16" una
   briciola di pochi millesimi di millimetro: non sono pezzi degli occhiali. */
const DA_TOGLIERE = ['mesh-0', 'mesh-16'];
const GRUPPI_MATERIALE = {
    montatura: ['mesh-1', 'mesh-2', 'mesh-5', 'mesh-6', 'mesh-11', 'mesh-17', 'mesh-18'],
    lenti: ['mesh-4'],
    dettaglio: ['mesh-3'],
    cerniere: ['mesh-9', 'mesh-14', 'mesh-7', 'mesh-8', 'mesh-10', 'mesh-12', 'mesh-13', 'mesh-15']
};
const NOMI_GRUPPO = { montatura: 'Montatura', lenti: 'Lente', dettaglio: 'Nasello', cerniere: 'Cerniere' };
const GRUPPO_DESTRA = ['mesh-6', 'mesh-18', 'mesh-7', 'mesh-8', 'mesh-9', 'mesh-10'];
const GRUPPO_SINISTRA = ['mesh-11', 'mesh-17', 'mesh-12', 'mesh-13', 'mesh-14', 'mesh-15'];
const CERNIERA_DESTRA = ['mesh-7', 'mesh-8', 'mesh-9', 'mesh-10'];
const CERNIERA_SINISTRA = ['mesh-12', 'mesh-13', 'mesh-14', 'mesh-15'];
// il file non porta quote reali: la larghezza frontale media di un occhiale fa da scala
const LARGHEZZA_RIFERIMENTO_M = 0.14;

function trovaGruppoMateriale(nome) {
    for (const chiave in GRUPPI_MATERIALE) if (GRUPPI_MATERIALE[chiave].includes(nome)) return chiave;
    return 'montatura';
}

function nuovoSetMateriali() {
    return {
        montatura: new THREE.MeshPhysicalMaterial({ color: 0x3b3d42, metalness: 0.35, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.45, side: THREE.DoubleSide }),
        lenti: new THREE.MeshPhysicalMaterial({ color: 0x4a4e55, metalness: 0, roughness: 0.06, clearcoat: 1, clearcoatRoughness: 0.04, transparent: true, opacity: 0.46, side: THREE.DoubleSide, depthWrite: false }),
        dettaglio: new THREE.MeshPhysicalMaterial({ color: 0xa9abb0, metalness: 0.2, roughness: 0.35, clearcoat: 0.3, side: THREE.DoubleSide }),
        cerniere: new THREE.MeshStandardMaterial({ color: 0xb4b6ba, metalness: 0.9, roughness: 0.28, side: THREE.DoubleSide })
    };
}

/* ===== costruisce una copia pronta all'uso del modello: ricalcola i normali
   mancanti, nasconde il piedistallo, scala il file alle unità reali (metri) e lo
   ricentra sull'origine. Restituisce anche l'elenco dei pezzi con il loro gruppo
   materiale/lato, pronto per essere colorato o animato da chi la chiama. ===== */
function preparaModello(scenaGltf) {
    const daRimuovere = [];
    scenaGltf.traverse(function(nodo) {
        if (nodo.isLine || nodo.isPoints) daRimuovere.push(nodo);
        if (DA_TOGLIERE.includes(nodo.name)) daRimuovere.push(nodo);
    });
    daRimuovere.forEach(n => n.parent.remove(n));

    scenaGltf.updateMatrixWorld(true);

    const schede = [];
    scenaGltf.traverse(function(nodo) {
        if (!nodo.isMesh) return;
        if (!nodo.geometry.attributes.normal) {
            nodo.geometry.computeVertexNormals();
        }
        const box = new THREE.Box3().setFromObject(nodo);
        const centro = new THREE.Vector3();
        box.getCenter(centro);
        schede.push({
            mesh: nodo,
            centro: centro,
            box: box,
            gruppoMateriale: trovaGruppoMateriale(nodo.name),
            lato: GRUPPO_DESTRA.includes(nodo.name) ? 'dx' : (GRUPPO_SINISTRA.includes(nodo.name) ? 'sx' : 'fronte')
        });
    });

    const boxTotale = new THREE.Box3();
    schede.forEach(s => boxTotale.union(s.box));
    const dimensioniGrezze = new THREE.Vector3();
    boxTotale.getSize(dimensioniGrezze);

    // fattore di scala: la larghezza grezza del file diventa 14 cm reali
    const scalaModello = LARGHEZZA_RIFERIMENTO_M / dimensioniGrezze.x;
    scenaGltf.scale.setScalar(scalaModello);
    scenaGltf.updateMatrixWorld(true);

    // ricalcola centro e box in metri, dopo la scala
    const boxFinale = new THREE.Box3();
    schede.forEach(function(s) {
        s.box.setFromObject(s.mesh);
        s.box.getCenter(s.centro);
        boxFinale.union(s.box);
    });
    const centroTotale = new THREE.Vector3();
    boxFinale.getCenter(centroTotale);
    const dimensioni = new THREE.Vector3();
    boxFinale.getSize(dimensioni);

    scenaGltf.position.sub(centroTotale);
    schede.forEach(s => s.centro.sub(centroTotale));

    function mediaCentri(nomiNodi) {
        const trovati = schede.filter(s => nomiNodi.includes(s.mesh.name));
        const media = new THREE.Vector3();
        trovati.forEach(s => media.add(s.centro));
        if (trovati.length) media.divideScalar(trovati.length);
        return media;
    }

    return {
        schede: schede,
        misure: { larghezza: dimensioni.x * 100, altezza: dimensioni.y * 100, profondita: dimensioni.z * 100 },
        pernoDx: mediaCentri(CERNIERA_DESTRA),
        pernoSx: mediaCentri(CERNIERA_SINISTRA)
    };
}

/* ===== un solo caricamento del file, una copia per ogni scena ===== */
const modelloPronto = new GLTFLoader().loadAsync('glb/occhiale-3dm.glb').then(function(gltf) {
    gltf.scene.traverse(n => { if (n.isMesh && !n.geometry.attributes.normal) n.geometry.computeVertexNormals(); });
    return gltf.scene;
});
modelloPronto.catch(errore => console.error('Errore nel caricamento del modello:', errore));

const stringi = (v, a, b) => Math.max(a, Math.min(b, v));
const rampa = (v, a, b) => { const t = stringi((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mescola = (a, b, t) => a + (b - a) * t;

/* monta gli occhiali in una scena: ogni pezzo sta in un proprio nodo centrato su se
   stesso (in metri), cosi' puo' spostarsi e girare da solo; le stanghette e la loro
   minuteria stanno sul perno della cerniera */
const pezzoDi = new WeakMap(); // non in userData: clone() lo copierebbe e andrebbe in errore
function montaOcchiali(matita, scenaGltf) {
    const preparato = preparaModello(scenaGltf);
    const materiali = nuovoSetMateriali();
    const radice = new THREE.Group();
    matita.scena.add(radice);
    radice.add(scenaGltf);
    const perni = { dx: new THREE.Group(), sx: new THREE.Group() };
    perni.dx.position.copy(preparato.pernoDx);
    perni.sx.position.copy(preparato.pernoSx);
    radice.add(perni.dx, perni.sx);
    radice.updateMatrixWorld(true);
    const pezzi = preparato.schede.map(function(s) {
        const nodo = new THREE.Group();
        const padre = perni[s.lato] || radice;
        nodo.position.copy(s.centro).sub(padre === radice ? new THREE.Vector3() : padre.position);
        padre.add(nodo);
        nodo.updateMatrixWorld(true);
        nodo.attach(s.mesh);
        s.mesh.material = materiali[s.gruppoMateriale];
        s.mesh.castShadow = s.mesh.receiveShadow = true;
        const p = { nome: s.mesh.name, numero: +s.mesh.name.slice(5), mesh: s.mesh, nodo, fermo: nodo.position.clone(), gruppo: s.gruppoMateriale, lato: s.lato };
        p.disegno = matita.aggiungiPezzo(s.mesh);
        pezzoDi.set(s.mesh, p);
        return p;
    });
    return { radice, perni, pezzi, materiali, misure: preparato.misure, preparato };
}

/* ======================================================================
   PARTE 1 — il racconto legato allo scroll
   ====================================================================== */
const palco = document.getElementById('palco-3d');
const wrapper = document.getElementById('stage-wrapper');
const matita = new Matita(palco, { fov: 24 });
matita.camera.near = 0.004;
matita.foglio.uniforms.uVicino.value = 0.004;
matita.camera.updateProjectionMatrix();

/* le inquadrature: p = punto dello scroll. giro/alto = da dove si guarda, dist = metri,
   mira = punto guardato, sx/sy = spostamento sullo schermo, E = quanto e' smontato,
   V = quanto sono aperte le viti, chiuse = stanghette ripiegate, taglio = confine fra
   disegno (a destra) e oggetto vero (a sinistra), veri = gruppi veri (gli altri a matita) */
const TUTTI = 'montatura lenti dettaglio cerniere';
const INQUADRATURE_LARGHE = [
    { p: 0.00, giro: -0.52, alto: 0.20, dist: 0.41, mira: [0, 0.000, 0.03], sx: 0, sy: 0, taglio: -0.13, veri: TUTTI },
    { p: 0.05, giro: -0.52, alto: 0.20, dist: 0.41, mira: [0, 0.000, 0.03], sx: 0, sy: 0, taglio: -0.13, veri: TUTTI },
    { p: 0.15, giro: -0.20, alto: 0.16, dist: 0.42, mira: [0, 0.000, 0.03], sx: 0, sy: 0, taglio: 0.13, veri: TUTTI },
    { p: 0.20, giro: 0.35, alto: 0.42, dist: 0.46, mira: [0, 0, 0.02], sx: 0.12, sy: 0, veri: TUTTI },
    { p: 0.28, giro: 0.75, alto: 0.62, dist: 0.46, mira: [0, 0, 0.03], sx: 0.12, sy: 0, chiuse: 1, veri: TUTTI },
    { p: 0.34, giro: 0.20, alto: 0.34, dist: 0.50, mira: [0, 0, 0.02], sx: 0.05, sy: 0, veri: TUTTI },
    { p: 0.43, giro: -0.86, alto: 0.30, dist: 0.62, mira: [0, 0, 0.03], sx: 0.05, sy: 0, E: 1, veri: TUTTI },
    { p: 0.49, giro: -1.02, alto: 0.24, dist: 0.58, mira: [0, 0, 0.03], sx: 0.05, sy: 0, E: 1, veri: TUTTI },
    { p: 0.54, giro: -0.92, alto: 0.38, dist: 0.58, mira: [0, 0, 0.01], sx: 0.05, sy: 0, E: 1, veri: 'montatura' },
    { p: 0.59, giro: -0.78, alto: 0.34, dist: 0.56, mira: [0, 0, 0.01], sx: 0.05, sy: 0, E: 1, veri: 'montatura' },
    { p: 0.63, giro: 0.42, alto: 0.10, dist: 0.36, mira: [0, 0, 0.13], sx: 0.15, sy: 0, E: 1, veri: 'lenti' },
    { p: 0.68, giro: 0.62, alto: 0.10, dist: 0.35, mira: [0, 0, 0.13], sx: 0.15, sy: 0, E: 1, veri: 'lenti' },
    { p: 0.72, giro: -0.50, alto: 0.05, dist: 0.20, mira: [0, -0.012, 0.19], sx: 0.15, sy: 0, E: 1, veri: 'dettaglio' },
    { p: 0.76, giro: -0.25, alto: 0.02, dist: 0.19, mira: [0, -0.012, 0.19], sx: 0.15, sy: 0, E: 1, veri: 'dettaglio' },
    { p: 0.81, giro: 0.95, alto: 0.45, dist: 0.040, mira: [0.0683, 0.0245, 0.0407], sx: 0.12, sy: -0.16, V: 1, veri: 'cerniere' },
    { p: 0.86, giro: 1.25, alto: 0.38, dist: 0.036, mira: [0.0683, 0.0245, 0.0407], sx: 0.12, sy: -0.16, V: 1, veri: 'cerniere' },
    { p: 0.92, giro: 0.62, alto: 0.50, dist: 0.56, mira: [0, 0, 0], sx: 0.10, sy: 0, veri: '' },
    { p: 1.00, giro: 0.55, alto: 0.46, dist: 0.55, mira: [0, 0, 0], sx: 0.10, sy: 0, veri: '' }
].map(q => Object.assign({ E: 0, V: 0, chiuse: 0, taglio: 0.4 }, q));

/* sullo schermo stretto lo smontaggio si guarda dall'alto: i pezzi si aprono in verticale */
const SUL_TELEFONO = {
    0.20: { dist: 0.40 }, 0.28: { dist: 0.37 }, 0.34: { dist: 0.40 },
    0.43: { giro: -0.30, alto: 0.98, dist: 0.49, sx: -0.03, mira: [0, 0, 0.03] }, 0.49: { giro: -0.12, alto: 0.90, dist: 0.48, sx: -0.02, mira: [0, 0, 0.03] },
    0.54: { giro: -0.20, alto: 0.80, dist: 0.46, sx: -0.02, mira: [0, 0, 0.00] }, 0.59: { giro: -0.34, alto: 0.66, dist: 0.46, sx: -0.04, mira: [0, 0, 0.00] },
    0.92: { dist: 0.50, sx: -0.06 }, 1.00: { dist: 0.49, sx: -0.06 }
};
const INQUADRATURE_STRETTE = INQUADRATURE_LARGHE.map(q => Object.assign({}, q, { sx: 0 }, SUL_TELEFONO[q.p]));

function inquadra(p, stretto) {
    const INQUADRATURE = stretto ? INQUADRATURE_STRETTE : INQUADRATURE_LARGHE;
    let i = 0;
    while (i < INQUADRATURE.length - 2 && p > INQUADRATURE[i + 1].p) i++;
    const a = INQUADRATURE[i], b = INQUADRATURE[i + 1], t = rampa(p, a.p, b.p), r = {};
    ['giro', 'alto', 'sx', 'sy', 'E', 'V', 'chiuse'].forEach(k => { r[k] = mescola(a[k], b[k], t); });
    r.taglio = p < 0.15 ? mescola(a.taglio, b.taglio, t) : 0.4;
    // la distanza cambia in proporzione: avvicinarsi a una vite di 1 mm resta fluido
    r.dist = Math.exp(mescola(Math.log(a.dist), Math.log(b.dist), t));
    r.mira = a.mira.map((v, k) => mescola(v, b.mira[k], t));
    r.veri = t > 0.45 ? b.veri : a.veri;
    return r;
}

/* dove va ogni pezzo quando gli occhiali si smontano (metri) e quando parte:
   non tutti insieme, ma uno dopo l'altro come a smontarli con le mani */
const VOLO = {
    'mesh-4': [0, 0, 0.070, 0.00], 'mesh-3': [0, -0.004, 0.118, 0.18], 'mesh-2': [0, -0.034, 0.030, 0.32], 'mesh-1': [0, 0.040, 0.026, 0.40],
    'mesh-5': [0, 0, 0, 0], 'mesh-18': [0.034, 0, -0.040, 0.46], 'mesh-17': [-0.034, 0, -0.040, 0.46],
    'mesh-6': [0.018, 0.010, -0.014, 0.60], 'mesh-11': [-0.018, 0.010, -0.014, 0.60],
    'mesh-7': [0.012, 0.030, -0.006, 0.66], 'mesh-8': [0.012, 0.040, -0.006, 0.70], 'mesh-9': [0.006, 0.024, -0.010, 0.74], 'mesh-10': [0.018, 0.024, -0.002, 0.78],
    'mesh-12': [-0.012, 0.030, -0.006, 0.66], 'mesh-13': [-0.012, 0.040, -0.006, 0.70], 'mesh-14': [-0.006, 0.024, -0.010, 0.74], 'mesh-15': [-0.018, 0.024, -0.002, 0.78]
};
// la cerniera da vicino: le viti si sfilano di pochi millimetri
const SFILA = { 'mesh-8': [0, 0.0034, 0], 'mesh-7': [0, 0.0018, 0], 'mesh-10': [0.0012, 0.0010, 0.0012], 'mesh-9': [-0.0014, 0.0008, 0.0010], 'mesh-18': [0, -0.0015, -0.006], 'mesh-6': [0, -0.0030, 0] };

const testi = [...document.querySelectorAll('.testo-fase')].map(el => ({ el, da: +el.dataset.da, a: +el.dataset.a }));
const titolone = document.getElementById('titolone');
const etichette = [...document.querySelectorAll('.etichetta-componente')];
const svgNote = document.getElementById('svg-note');
const ANCORE = { montatura: 'mesh-5', lenti: 'mesh-4', dettaglio: 'mesh-3', cerniere: 'mesh-8' };

const puntatore = { x: 0, y: 0, px: 0, py: 0, dentro: false, tieni: false, giro: 0, alto: 0 };
palco.addEventListener('pointermove', function(e) {
    const r = palco.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * 2 - 1, y = ((e.clientY - r.top) / r.height) * 2 - 1;
    if (puntatore.tieni) {
        puntatore.giro += (x - puntatore.px) * 1.9;
        puntatore.alto = stringi(puntatore.alto + (y - puntatore.py) * 0.9, -0.7, 0.7);
    }
    puntatore.x = x; puntatore.y = y; puntatore.px = x; puntatore.py = y;
    puntatore.dentro = e.pointerType === 'mouse';
});
palco.addEventListener('pointerdown', function(e) {
    const r = palco.getBoundingClientRect();
    puntatore.px = ((e.clientX - r.left) / r.width) * 2 - 1; puntatore.py = ((e.clientY - r.top) / r.height) * 2 - 1;
    puntatore.tieni = true; palco.classList.add('presa');
    if (e.pointerType === 'mouse') palco.setPointerCapture(e.pointerId);
});
['pointerup', 'pointercancel', 'pointerleave'].forEach(n => palco.addEventListener(n, function() {
    puntatore.tieni = false; palco.classList.remove('presa');
    if (n === 'pointerleave') puntatore.dentro = false;
}));

function progresso() {
    const spazio = wrapper.offsetHeight - window.innerHeight;
    return spazio <= 0 ? 0 : stringi(-wrapper.getBoundingClientRect().top / spazio, 0, 1);
}

modelloPronto.then(function(originale) {
    const occhiali = montaOcchiali(matita, originale.clone(true));
    matita.aggiungiOmbra(0.4, -0.031);
    mostraMisure(occhiali.misure);
    document.body.classList.add('pronto');

    const cam = matita.camera, uni = matita.foglio.uniforms, raggio = new THREE.Raycaster(), v = new THREE.Vector3();
    const maglie = occhiali.pezzi.map(q => q.mesh);
    const ombra = matita.senzaMappa[0];
    occhiali.pezzi.forEach(q => { q.vero = 1; q.spinta = 0; });
    let p = progresso(), giro = 0, alto = 0, nascita = 0, sopra = null, conta = 0;
    uni.uTraccia.value = 0;

    matita.ciclo(function(t, dt) {
        // lo scroll e' il binario, ma l'oggetto ci arriva con un po' di inerzia
        const meta = progresso();
        p = matita.fermo ? meta : p + (meta - p) * (1 - Math.exp(-dt * 7));
        const rapporto = matita.larghezza / matita.altezza, stretto = rapporto < 1.1;
        const q = inquadra(p, stretto);
        nascita = matita.fermo ? 1 : Math.min(1, nascita + dt / 2.6);
        uni.uTraccia.value = nascita;

        // mouse: gli occhiali seguono appena; trascinando si girano davvero, poi tornano
        if (!puntatore.tieni) { const k = Math.exp(-dt * 0.9); puntatore.giro *= k; puntatore.alto *= k; }
        const macro = 1 - q.V * 0.75;
        giro += ((puntatore.dentro ? puntatore.x * 0.16 : 0) * macro + puntatore.giro - giro) * (1 - Math.exp(-dt * 6));
        alto += ((puntatore.dentro ? puntatore.y * 0.07 : 0) * macro + puntatore.alto - alto) * (1 - Math.exp(-dt * 6));
        const g = -(q.giro + giro), a = stringi(q.alto + alto, -0.5, 1.35);

        const dist = q.dist * stringi(1.35 / rapporto, 1, 2.3) * (stretto ? 1.14 + 0.18 * q.E + 0.18 * rampa(p, 0.88, 0.92) : 1);
        cam.position.set(q.mira[0] + Math.sin(g) * Math.cos(a) * dist, q.mira[1] + Math.sin(a) * dist, q.mira[2] + Math.cos(g) * Math.cos(a) * dist);
        cam.lookAt(q.mira[0], q.mira[1], q.mira[2]);
        const W = matita.larghezza, H = matita.altezza;
        cam.setViewOffset(W, H, -q.sx * W, stretto ? H * (-0.075 + 0.195 * rampa(p, 0.13, 0.2) - 0.06 * q.E * (1 - rampa(p, 0.59, 0.63)) - 0.22 * q.V) : H * q.sy, W, H);
        cam.updateMatrixWorld();

        matita.uTaglio.value = q.taglio;
        uni.uOmbraDisegnata.value = q.veri === '' ? 1 : 1 - rampa(p, 0.06, 0.14);
        ombra.material.opacity = 0.30 * (1 - Math.max(q.E, q.V)) * (1 - 0.4 * rampa(p, 0.88, 0.92));

        // passando il mouse su un pezzo smontato, quel pezzo diventa vero e si fa avanti
        if (puntatore.dentro && !puntatore.tieni && q.E > 0.9 && conta++ % 4 === 0) {
            raggio.setFromCamera(new THREE.Vector2(puntatore.x, -puntatore.y), cam);
            const colpito = raggio.intersectObjects(maglie, false)[0];
            sopra = colpito ? pezzoDi.get(colpito.object) : null;
        } else if (!puntatore.dentro || q.E <= 0.9) sopra = null;
        palco.classList.toggle('sopra', !!sopra);

        occhiali.perni.dx.rotation.y = q.chiuse * 1.40;
        occhiali.perni.sx.rotation.y = -q.chiuse * 1.28;
        const vive = matita.fermo ? 0 : 1;
        occhiali.pezzi.forEach(function(z) {
            const volo = VOLO[z.nome] || [0, 0, 0, 0], sf = SFILA[z.nome] || [0, 0, 0];
            const e = rampa(q.E, volo[3] * 0.8, volo[3] * 0.8 + 0.36), n = z.numero;
            z.spinta += ((z === sopra ? 1 : 0) - z.spinta) * (1 - Math.exp(-dt * 9));
            // sospesi: ognuno respira con un tempo suo, e in volo fa una mezza capriola
            const onda = e * vive * 0.0026;
            z.nodo.position.set(
                z.fermo.x + volo[0] * e + sf[0] * q.V + Math.sin(t * 0.7 + n * 1.7) * onda,
                z.fermo.y + volo[1] * e + sf[1] * q.V + Math.sin(t * 0.9 + n * 2.3) * onda * 1.5,
                z.fermo.z + volo[2] * e + sf[2] * q.V + Math.sin(t * 0.6 + n * 0.9) * onda + z.spinta * 0.012);
            const capriola = Math.sin(Math.PI * e) * 0.55 * (n % 2 ? 1 : -1), culla = e * vive * 0.05;
            z.nodo.rotation.set(capriola * 0.5 + Math.sin(t * 0.5 + n) * culla, Math.sin(t * 0.4 + n * 3) * culla, capriola * 0.3);
            if (q.V > 0 && z.gruppo === 'cerniere') z.nodo.rotation.y += q.V * t * vive * (n % 2 ? 0.5 : -0.5);
            const voglio = z === sopra || q.veri.includes(z.gruppo) ? 1 : 0;
            z.vero += (voglio - z.vero) * (matita.fermo ? 1 : 1 - Math.exp(-dt * 6));
            z.disegno.value = 1 - z.vero;
        });

        scriviTesti(p);
        annota(rampa(p, 0.40, 0.43) * (1 - rampa(p, 0.495, 0.515)), rampa(p, 0.91, 0.945));
    });

    function scriviTesti(p) {
        testi.forEach(function(x) {
            const su = rampa(p, x.da, x.da + 0.015), via = x.a >= 1 ? 0 : rampa(p, x.a - 0.015, x.a);
            const o = su * (1 - via);
            x.el.style.opacity = o; x.el.style.visibility = o < 0.01 ? 'hidden' : 'visible';
            x.el.style.transform = 'translateY(' + ((1 - su) * 24 - via * 24) + 'px)';
        });
        const via = rampa(p, 0.13, 0.19);
        titolone.style.transform = 'translate(-50%, ' + (-via * 130) + '%)';
        titolone.style.visibility = via > 0.99 ? 'hidden' : 'visible';
    }

    function schermo(x, y, z) {
        v.set(x, y, z).project(cam);
        return [(v.x * 0.5 + 0.5) * matita.larghezza, (0.5 - v.y * 0.5) * matita.altezza];
    }
    /* note e quote a matita rossa, come le correzioni su un disegno tecnico */
    function annota(oPezzi, oMisure) {
        let linee = '';
        const tratto = (a, b) => { linee += 'M' + a[0].toFixed(1) + ' ' + a[1].toFixed(1) + 'L' + b[0].toFixed(1) + ' ' + b[1].toFixed(1); };
        etichette.forEach(function(el) {
            el.style.opacity = oPezzi;
            if (oPezzi < 0.02) return;
            const z = occhiali.pezzi.find(k => k.nome === ANCORE[el.dataset.gruppo]);
            z.nodo.getWorldPosition(v);
            if (el.dataset.gruppo === 'montatura') { v.y += 0.009; v.z += 0.018; } // il centro del frontale curvo cade nel vuoto
            const c = schermo(v.x, v.y, v.z), su = el.dataset.verso === 'su' ? -1 : 1, lungo = matita.altezza * (+el.dataset.lungo) * (matita.larghezza < matita.altezza ? 0.6 : 1);
            const f = [stringi(c[0], 60, matita.larghezza - 60), stringi(c[1] + su * lungo, 90, matita.altezza - 40)];
            // sul telefono la nota della lente esce di lato, per non finire su quella del nasello
            if (el.dataset.gruppo === 'lenti' && matita.larghezza < matita.altezza) { f[0] = c[0] + matita.larghezza * 0.26; f[1] = c[1] + matita.altezza * 0.085; }
            if (el.dataset.gruppo === 'cerniere') { // viti da 1 mm: un cerchietto le fa trovare
                const g = matita.altezza * 0.026; c[1] += g * 0.5;
                linee += 'M' + (c[0] - g) + ' ' + c[1] + 'a' + g + ' ' + g + ' 0 1 0 ' + (2 * g) + ' 0a' + g + ' ' + g + ' 0 1 0 ' + (-2 * g) + ' 0';
                c[1] -= g;
            }
            tratto(c, f);
            el.style.transform = 'translate(' + f[0] + 'px,' + (f[1] + su * 14) + 'px) translate(-50%,-50%)';
        });
        const m = occhiali.misure, X = m.larghezza / 200, Y = m.altezza / 200, Z = m.profondita / 200;
        const quote = { larghezza: [[-X, -Y, Z + 0.016], [X, -Y, Z + 0.016], [0, 0, 1]], profondita: [[-X - 0.016, -Y, Z], [-X - 0.016, -Y, -Z], [-1, 0, 0]], altezza: [[X + 0.012, -Y, Z], [X + 0.012, Y, Z], [1, 0, 0]] };
        Object.keys(quote).forEach(function(k) {
            const el = document.getElementById('etichetta-' + k);
            el.style.opacity = rampa(oMisure, 0.7, 1);
            if (oMisure < 0.02) return;
            const [a, b, d] = quote[k], s = 0.004;
            const fine = b.map((c, i) => mescola(a[i], c, oMisure));
            tratto(schermo(...a), schermo(...fine));
            [a, fine].forEach(c => tratto(schermo(c[0] - d[0] * s * 3, c[1], c[2] - d[2] * s * 3), schermo(c[0] + d[0] * s, c[1], c[2] + d[2] * s)));
            const c = schermo((a[0] + b[0]) / 2 + d[0] * 0.012, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + d[2] * 0.012);
            el.style.transform = 'translate(' + c[0] + 'px,' + c[1] + 'px) translate(-50%,-50%)';
        });
        svgNote.setAttribute('d', linee);
        svgNote.style.opacity = Math.max(oPezzi, oMisure);
    }
});

function mostraMisure(m) {
    ['larghezza', 'altezza', 'profondita'].forEach(function(k) {
        const testo = m[k].toFixed(1).replace('.', ',') + ' cm';
        ['misura-', 'specifica-'].forEach(pre => { const el = document.getElementById(pre + k); if (el) el.textContent = testo; });
    });
}

/* ======================================================================
   PARTE 2 — tre immagini dal vivo, ognuna mostra una cosa precisa
   ====================================================================== */
function seguiMouse(el) {
    const s = { x: 0, dentro: false };
    el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(); s.x = ((e.clientX - r.left) / r.width) * 2 - 1; s.dentro = true; });
    el.addEventListener('pointerleave', () => { s.dentro = false; });
    return s;
}
function guarda(m, da, verso) { m.camera.position.set(...da); m.camera.lookAt(...verso); }

// 1) meta' disegno e meta' occhiale: il confine segue il mouse
(function() {
    const box = document.getElementById('dettaglio-disegno'); if (!box) return;
    const m = new Matita(box, { fov: 20 }), s = seguiMouse(box);
    modelloPronto.then(function(o) {
        const occ = montaOcchiali(m, o.clone(true));
        occ.pezzi.forEach(z => { z.disegno.value = 0; });
        m.aggiungiOmbra(0.4, -0.031);
        m.foglio.uniforms.uOmbraDisegnata.value = 0.5;
        let x = 0;
        m.ciclo(function(t) {
            const meta = s.dentro ? s.x * 0.1 : (m.fermo ? 0 : Math.sin(t * 0.5) * 0.035);
            x += (meta - x) * 0.09;
            m.uTaglio.value = x;
            const k = stringi(1.5 / m.camera.aspect, 1, 1.6);
            guarda(m, [0, 0.055 * k, 0.03 + 0.37 * k], [0, -0.002, 0.03]);
        });
    });
})();

// 2) la lente passa sopra una frase stampata: si continua a leggere
(function() {
    const box = document.getElementById('dettaglio-lente'); if (!box) return;
    const m = new Matita(box, { fov: 20 }), s = seguiMouse(box);
    const c = document.createElement('canvas'); c.width = 2048; c.height = 1536;
    const x2 = c.getContext('2d');
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    function scrivi() {
        x2.clearRect(0, 0, 2048, 1536);
        x2.fillStyle = '#141416'; x2.textAlign = 'center'; x2.textBaseline = 'middle';
        x2.font = '900 430px "Big Shoulders", "Arial Narrow", sans-serif';
        ['SI LEGGE', 'ANCHE', 'DA QUI'].forEach((r, i) => x2.fillText(r, 1024, 330 + i * 440));
        tex.needsUpdate = true;
    }
    scrivi();
    document.fonts.load('900 100px "Big Shoulders"').then(scrivi);
    const foglio = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.165), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    foglio.position.set(0, 0, -0.03); foglio.renderOrder = -1;
    m.scena.add(foglio); m.senzaMappa.push(foglio);
    modelloPronto.then(function(o) {
        const occ = montaOcchiali(m, o.clone(true));
        occ.pezzi.forEach(z => { z.disegno.value = 0; z.nodo.visible = z.gruppo === 'lenti' || z.nome === 'mesh-5'; });
        let x = 0, y = 0;
        m.ciclo(function(t) {
            const meta = s.dentro ? s.x * 0.05 : (m.fermo ? 0 : Math.sin(t * 0.45) * 0.03);
            x += (meta - x) * 0.07; y = m.fermo ? 0.004 : Math.sin(t * 0.7) * 0.022;
            occ.radice.position.set(x, y, 0); occ.radice.rotation.y = -x * 4;
            guarda(m, [0, 0, 0.56 * stringi(1.33 / m.camera.aspect, 1, 1.5)], [0, 0, 0]);
        });
    });
})();

// 3) la vite della cerniera sulla punta di una matita: la scala si capisce subito
(function() {
    const box = document.getElementById('dettaglio-vite'); if (!box) return;
    const m = new Matita(box, { fov: 20 }), s = seguiMouse(box);
    m.camera.near = 0.003; m.foglio.uniforms.uVicino.value = 0.003; m.camera.updateProjectionMatrix();
    const lapis = new THREE.Group(); m.scena.add(lapis);
    const parte = function(geo, mat, y) {
        const q = new THREE.Mesh(geo, mat); q.position.y = y; q.castShadow = q.receiveShadow = true;
        lapis.add(q); m.aggiungiPezzo(q).value = 0;
    };
    const mm = 0.001;
    // mina Ø 2 mm temperata a punta, legno, corpo esagonale da 7 mm
    parte(new THREE.CylinderGeometry(0.22 * mm, 1.0 * mm, 5 * mm, 40), new THREE.MeshStandardMaterial({ color: 0x3b3d42, metalness: 0.6, roughness: 0.35 }), -2.5 * mm);
    parte(new THREE.CylinderGeometry(1.0 * mm, 3.7 * mm, 13 * mm, 48), new THREE.MeshStandardMaterial({ color: 0xd9b98c, roughness: 0.75 }), -11.5 * mm);
    parte(new THREE.CylinderGeometry(3.9 * mm, 3.9 * mm, 60 * mm, 6), new THREE.MeshPhysicalMaterial({ color: 0xc8261c, roughness: 0.35, clearcoat: 0.6, flatShading: true }), -46 * mm);
    modelloPronto.then(function(o) {
        const occ = montaOcchiali(m, o.clone(true));
        const vite = ['mesh-7', 'mesh-8'];
        occ.pezzi.forEach(z => { z.disegno.value = 0; z.nodo.visible = vite.includes(z.nome); });
        const base = occ.pezzi.find(z => z.nome === 'mesh-7');
        const centro = base.nodo.getWorldPosition(new THREE.Vector3());
        const giostra = new THREE.Group(); m.scena.add(giostra);
        occ.radice.position.copy(centro).negate(); giostra.add(occ.radice);
        let g = 0;
        m.ciclo(function(t, dt) {
            g += dt * (m.fermo ? 0 : 0.5) + (s.dentro ? s.x * dt * 2 : 0);
            giostra.rotation.y = g; giostra.position.y = 0.56 * mm + (m.fermo ? 0 : Math.abs(Math.sin(t * 1.3)) * 0.10 * mm);
            guarda(m, [0.003, 0.0045, 0.025 * stringi(1.33 / m.camera.aspect, 1, 1.4)], [0, -1.7 * mm, 0]);
        });
    });
})();

/* ======================================================================
   PARTE 3 — i colori, e la prova con la fotocamera (MediaPipe FaceLandmarker)
   ====================================================================== */
const palco2 = document.getElementById('palco-personalizza');
if (palco2) avviaPersonalizzazione();

function avviaPersonalizzazione() {
    const m = new Matita(palco2, { fov: 24 }), s = seguiMouse(palco2);
    let modelloPersonalizza = null;
    modelloPronto.then(function(o) {
        const occ = montaOcchiali(m, o.clone(true));
        m.aggiungiOmbra(0.4, -0.031);
        modelloPersonalizza = occ.radice;
        costruisciPannelloColori(occ);
        occ.pezzi.forEach(z => { z.vero = 1; z.colpo = 0; });
        let g = -0.5;
        m.ciclo(function(t, dt) {
            g += dt * (s.dentro ? s.x * 1.6 : (m.fermo ? 0 : 0.22));
            occ.radice.rotation.y = g;
            // il gruppo appena colorato torna disegno per un attimo e si "ripassa" col nuovo colore
            occ.pezzi.forEach(function(z) { z.colpo = Math.max(0, z.colpo - dt * 1.6); z.disegno.value = m.fermo ? 0 : rampa(z.colpo, 0, 0.8); });
            guarda(m, [0, 0.13, 0.50 * stringi(1.33 / m.camera.aspect, 1, 1.5)], [0, -0.004, 0]);
        });
    });

    /* ----- pannello colori: una riga per gruppo, 6 colori ciascuna ----- */
    const PALETTE = [
        { hex: '#3b3d42', nome: 'Grafite' }, { hex: '#7f5539', nome: 'Marrone' }, { hex: '#2f5d8a', nome: 'Blu' },
        { hex: '#91171f', nome: 'Rosso' }, { hex: '#3a5a40', nome: 'Verde' }, { hex: '#c9a227', nome: 'Giallo' }
    ];
    function costruisciPannelloColori(occ) {
        const contenitore = document.getElementById('personalizza-colori');
        if (!contenitore) return;
        contenitore.innerHTML = '';
        Object.keys(NOMI_GRUPPO).forEach(function(chiave) {
            const riga = document.createElement('div');
            riga.className = 'settore';
            const nomeRiga = document.createElement('h3');
            nomeRiga.className = 'settore-nome';
            nomeRiga.textContent = NOMI_GRUPPO[chiave];
            riga.appendChild(nomeRiga);
            PALETTE.forEach(function(colore) {
                const campione = document.createElement('button');
                campione.type = 'button';
                campione.className = 'campione';
                campione.style.backgroundColor = colore.hex;
                campione.title = colore.nome;
                campione.setAttribute('aria-label', NOMI_GRUPPO[chiave] + ': ' + colore.nome);
                const scelto = chiave === 'montatura' && colore.nome === 'Grafite';
                campione.classList.toggle('selected', scelto);
                campione.setAttribute('aria-pressed', scelto);
                campione.addEventListener('click', function() {
                    occ.materiali[chiave].color.set(colore.hex);
                    occ.pezzi.forEach(z => { if (z.gruppo === chiave) z.colpo = 1; });
                    riga.querySelectorAll('.campione').forEach(c => { c.classList.toggle('selected', c === campione); c.setAttribute('aria-pressed', c === campione); });
                });
                riga.appendChild(campione);
            });
            contenitore.appendChild(riga);
        });
    }

    /* ===== prova virtuale con la fotocamera: stessa tecnica di scheda.js
       (MediaPipe FaceLandmarker, interamente nel browser) applicata al modello
       con i colori appena scelti qui sopra ===== */
    const btnApriProva = document.getElementById('apri-prova-virtuale');
    const btnChiudiProva = document.getElementById('chiudi-prova-virtuale');
    const pannelloProva = document.getElementById('prova-virtuale');
    const videoProva = document.getElementById('prova-video');
    const canvasProva = document.getElementById('prova-canvas');
    const statoProva = document.getElementById('prova-stato');
    const regolazioneProva = document.getElementById('prova-regolazione');
    const btnRimpicciolisci = document.getElementById('prova-rimpicciolisci');
    const btnIngrandisci = document.getElementById('prova-ingrandisci');
    const btnScatta = document.getElementById('prova-scatta');
    const risultatoProva = document.getElementById('prova-risultato');
    const fotoProva = document.getElementById('prova-foto');
    const btnCondividi = document.getElementById('prova-condividi');
    const btnScarica = document.getElementById('prova-scarica');
    const btnRiprova = document.getElementById('prova-riprova');
    const linkWhatsapp = document.getElementById('prova-whatsapp');
    const linkTelegram = document.getElementById('prova-telegram');
    const btnInstagram = document.getElementById('prova-instagram');

    if (!btnApriProva) return; // markup della prova virtuale non presente in pagina

    let provaAttiva = false;
    let faceLandmarkerPromise = null;
    let flussoCamera = null;
    let rendererProva = null;
    let sceneProva = null;
    let cameraProva = null;
    let pernoVoltoProva = null;
    let contenitoreScalaProva = null;
    let ultimaFotoUrl = null;

    // stessa calibrazione, verificata dal vivo, già usata in scheda.js: le unità
    // della matrice di posa di MediaPipe sono centimetri
    const SCALA_VOLTO = 54;
    const SPOSTAMENTO_VOLTO = new THREE.Vector3(-1.4, 5.2, 1);
    let moltiplicatoreDimensione = 1;

    btnApriProva.addEventListener('click', avviaProvaVirtuale);
    if (btnChiudiProva) btnChiudiProva.addEventListener('click', chiudiProvaVirtuale);
    if (btnRimpicciolisci) btnRimpicciolisci.addEventListener('click', () => regolaDimensione(0.92));
    if (btnIngrandisci) btnIngrandisci.addEventListener('click', () => regolaDimensione(1 / 0.92));
    if (btnScatta) btnScatta.addEventListener('click', scattaFoto);
    if (btnRiprova) btnRiprova.addEventListener('click', tornaAllaFotocamera);
    if (btnScarica) btnScarica.addEventListener('click', scaricaFoto);
    if (btnCondividi) btnCondividi.addEventListener('click', condividiFoto);
    if (btnInstagram) btnInstagram.addEventListener('click', condividiFoto);
    window.addEventListener('keydown', function(e) {
        if (e.key === 'Escape' && provaAttiva) chiudiProvaVirtuale();
    });

    function regolaDimensione(fattore) {
        moltiplicatoreDimensione *= fattore;
        if (contenitoreScalaProva) contenitoreScalaProva.scale.setScalar(SCALA_VOLTO * moltiplicatoreDimensione);
    }

    async function caricaFaceLandmarker() {
        if (!faceLandmarkerPromise) {
            faceLandmarkerPromise = (async function() {
                const { FaceLandmarker, FilesetResolver } = await import('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14');
                const risolutore = await FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm');
                return FaceLandmarker.createFromOptions(risolutore, {
                    baseOptions: {
                        modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task',
                        delegate: 'GPU'
                    },
                    outputFaceBlendshapes: false,
                    outputFacialTransformationMatrixes: true,
                    runningMode: 'VIDEO',
                    numFaces: 1
                });
            })();
        }
        return faceLandmarkerPromise;
    }

    async function avviaProvaVirtuale() {
        if (!modelloPersonalizza || provaAttiva) return;
        provaAttiva = true;
        pannelloProva.hidden = false;
        statoProva.textContent = 'Attivazione della fotocamera…';

        try {
            flussoCamera = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
        } catch (errore) {
            statoProva.textContent = 'Non riesco ad accedere alla fotocamera' + (errore && errore.message ? ': ' + errore.message : '.');
            console.error('Errore nell\'accesso alla fotocamera:', errore);
            return;
        }
        if (!provaAttiva) { fermaTracce(); return; }

        videoProva.srcObject = flussoCamera;
        await videoProva.play();

        statoProva.textContent = 'Caricamento del riconoscimento del volto…';
        let faceLandmarker;
        try {
            faceLandmarker = await caricaFaceLandmarker();
        } catch (errore) {
            statoProva.textContent = 'Non riesco a caricare il riconoscimento del volto in questo momento.';
            console.error('Errore nel caricare FaceLandmarker:', errore);
            return;
        }
        if (!provaAttiva) { fermaTracce(); return; }

        statoProva.textContent = 'Inquadra il tuo viso.';
        impostaScenaProva();
        animaProva(faceLandmarker);
    }

    function impostaScenaProva() {
        canvasProva.width = videoProva.videoWidth;
        canvasProva.height = videoProva.videoHeight;

        sceneProva = new THREE.Scene();
        cameraProva = new THREE.PerspectiveCamera(63, videoProva.videoWidth / videoProva.videoHeight, 0.01, 100);

        rendererProva = new THREE.WebGLRenderer({ canvas: canvasProva, antialias: true, alpha: true });
        rendererProva.setSize(videoProva.videoWidth, videoProva.videoHeight, false);
        rendererProva.setPixelRatio(Math.min(window.devicePixelRatio, 2));

        sceneProva.add(new THREE.AmbientLight(0xffffff, 1.0));
        const luceProva = new THREE.DirectionalLight(0xffffff, 0.8);
        luceProva.position.set(0, 1, 2);
        sceneProva.add(luceProva);

        // clone() copia la gerarchia ma condivide gli stessi materiali (quelli già
        // colorati dal pannello qui sopra): è proprio quello che vogliamo
        const copiaModello = modelloPersonalizza.clone();
        copiaModello.rotation.set(0, 0, 0); // nel riquadro dei colori gira: sul viso no
        contenitoreScalaProva = new THREE.Group();
        contenitoreScalaProva.add(copiaModello);
        contenitoreScalaProva.scale.setScalar(SCALA_VOLTO * moltiplicatoreDimensione);
        contenitoreScalaProva.position.copy(SPOSTAMENTO_VOLTO);

        pernoVoltoProva = new THREE.Group();
        pernoVoltoProva.add(contenitoreScalaProva);
        pernoVoltoProva.matrixAutoUpdate = false;
        pernoVoltoProva.visible = false;
        sceneProva.add(pernoVoltoProva);

        if (regolazioneProva) regolazioneProva.hidden = false;
        if (btnScatta) btnScatta.hidden = false;
    }

    function animaProva(faceLandmarker) {
        if (!provaAttiva) return;
        requestAnimationFrame(function() { animaProva(faceLandmarker); });

        if (videoProva.readyState >= 2) {
            const risultati = faceLandmarker.detectForVideo(videoProva, performance.now());
            const matrice = risultati.facialTransformationMatrixes;
            if (matrice && matrice.length > 0) {
                pernoVoltoProva.visible = true;
                pernoVoltoProva.matrix.fromArray(matrice[0].data);
                pernoVoltoProva.matrixWorldNeedsUpdate = true;
                statoProva.textContent = '';
            } else {
                pernoVoltoProva.visible = false;
                statoProva.textContent = 'Non trovo un viso: avvicinati e inquadra bene il volto.';
            }
        }
        rendererProva.render(sceneProva, cameraProva);
    }

    function fermaTracce() {
        if (flussoCamera) {
            flussoCamera.getTracks().forEach(t => t.stop());
            flussoCamera = null;
        }
        videoProva.srcObject = null;
    }

    function chiudiProvaVirtuale() {
        provaAttiva = false;
        pannelloProva.hidden = true;
        fermaTracce();
        if (rendererProva) { rendererProva.dispose(); rendererProva = null; }
        sceneProva = null;
        cameraProva = null;
        pernoVoltoProva = null;
        contenitoreScalaProva = null;
        moltiplicatoreDimensione = 1;
        if (regolazioneProva) regolazioneProva.hidden = true;
        if (btnScatta) btnScatta.hidden = true;
        nascondiRisultatoFoto();
    }

    function scattaFoto() {
        if (!rendererProva) return;
        try {
            rendererProva.render(sceneProva, cameraProva);
            const larghezza = videoProva.videoWidth || canvasProva.width;
            const altezza = videoProva.videoHeight || canvasProva.height;
            if (!larghezza || !altezza) {
                statoProva.textContent = 'La fotocamera non è ancora pronta: riprova tra un istante.';
                return;
            }
            const canvasFoto = document.createElement('canvas');
            canvasFoto.width = larghezza;
            canvasFoto.height = altezza;
            const ctx = canvasFoto.getContext('2d');
            ctx.translate(larghezza, 0);
            ctx.scale(-1, 1);
            ctx.drawImage(videoProva, 0, 0, larghezza, altezza);
            ctx.drawImage(canvasProva, 0, 0, larghezza, altezza);
            canvasFoto.toBlob(function(blob) {
                if (!blob) {
                    statoProva.textContent = 'Non sono riuscito a creare la foto: riprova.';
                    return;
                }
                mostraRisultatoFoto(blob);
            }, 'image/jpeg', 0.92);
        } catch (errore) {
            statoProva.textContent = 'Non sono riuscito a scattare la foto: riprova.';
            console.error('Errore nello scatto della foto:', errore);
        }
    }

    function mostraRisultatoFoto(blob) {
        if (ultimaFotoUrl) URL.revokeObjectURL(ultimaFotoUrl);
        ultimaFotoUrl = URL.createObjectURL(blob);
        fotoProva.src = ultimaFotoUrl;

        const testoCondivisione = 'Ho provato gli occhiali Grafite con la fotocamera';
        const urlPagina = window.location.href;
        if (linkWhatsapp) linkWhatsapp.href = 'https://wa.me/?text=' + encodeURIComponent(testoCondivisione + ' ' + urlPagina);
        if (linkTelegram) linkTelegram.href = 'https://t.me/share/url?url=' + encodeURIComponent(urlPagina) + '&text=' + encodeURIComponent(testoCondivisione);
        risultatoProva.hidden = false;
    }

    function nascondiRisultatoFoto() {
        risultatoProva.hidden = true;
        if (ultimaFotoUrl) { URL.revokeObjectURL(ultimaFotoUrl); ultimaFotoUrl = null; }
        fotoProva.removeAttribute('src');
    }

    function tornaAllaFotocamera() { nascondiRisultatoFoto(); }

    function scaricaFoto() {
        if (!ultimaFotoUrl) return;
        const link = document.createElement('a');
        link.href = ultimaFotoUrl;
        link.download = 'grafite-virtuale.jpg';
        link.click();
    }

    async function condividiFoto() {
        if (!ultimaFotoUrl) return;
        try {
            const risposta = await fetch(ultimaFotoUrl);
            const blob = await risposta.blob();
            const file = new File([blob], 'grafite-virtuale.jpg', { type: 'image/jpeg' });
            if (navigator.canShare && navigator.canShare({ files: [file] })) {
                await navigator.share({ files: [file], title: 'Grafite', text: 'I miei occhiali Grafite, provati virtualmente' });
                return;
            }
        } catch (errore) {
            if (errore && errore.name === 'AbortError') return;
            console.error('Errore nella condivisione:', errore);
        }
        scaricaFoto();
    }
}
