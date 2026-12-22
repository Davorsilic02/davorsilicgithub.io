import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/* ===== modelli.js — carica e ripulisce i file .glb del catalogo =====
   Usato da scheda.js e dallo strumento che prepara le immagini del catalogo:
   cosi' un paio di occhiali ha lo stesso aspetto ovunque. */

/* alcuni file hanno, insieme agli occhiali, una parte estranea molto più grande di
   loro (una testa su cui sono indossati, o il piedistallo d'appoggio di Rhino):
   la nascondiamo per coerenza con la scheda, che vuole mostrare solo l'occhiale
   (stessa lista usata in catalogo.js) */
const NODI_DA_NASCONDERE = {
    'glb/camilasaraviaruiz.glb': ['testa_sx', 'testa_dx'],
    'glb/federicacancello.glb': ['testa_sx', 'testa_dx'],
    'glb/occhiale-3dm.glb': ['mesh-0', 'mesh-16']
};

/* diversi file portano con sé anche le linee di quotatura/costruzione del disegno CAD
   originale (fino a 569 segmenti in alcuni casi): non sono triangoli pieni ma segmenti
   (THREE.Line), e si vedono come righe sottili vaganti sullo sfondo — le togliamo da
   ogni modello (stessa pulizia fatta in catalogo.js) */
function rimuoviLineeEPunti(modello) {
    const daRimuovere = [];
    modello.traverse(function(nodo) {
        if (nodo.isLine || nodo.isPoints) {
            daRimuovere.push(nodo);
        }
    });
    daRimuovere.forEach(function(nodo) {
        nodo.parent.remove(nodo);
    });
}

/* stessa palette di default usata in catalogo.js: ai materiali senza nessun colore
   assegnato (niente baseColorFactor, niente texture — restano bianco plastica)
   diamo un colore invece di lasciarli bianchi */
const PALETTE_DEFAULT = ['#ddb892', '#9c6644', '#91171f', '#588157', '#3a5a40', '#6b8aa6', '#caa976', '#413c58'];

function assegnaColoriDiDefault(modello) {
    const materialiVisti = new Set();
    let indice = 0;
    modello.traverse(function(nodo) {
        if (!nodo.isMesh || !nodo.material) {
            return;
        }
        const materiali = Array.isArray(nodo.material) ? nodo.material : [nodo.material];
        materiali.forEach(function(materiale) {
            if (!materiale || !materiale.color || materialiVisti.has(materiale.uuid)) {
                return;
            }
            materialiVisti.add(materiale.uuid);
            // la soglia è volutamente altissima: un baseColorFactor ASSENTE nel file
            // dà sempre bianco ESATTO (1,1,1); un bianco scelto apposta (come il
            // "Plastic" quasi bianco di Anna Porcellini, 0.957) non deve essere toccato
            const eBiancoNonImpostato = materiale.color.r > 0.999 && materiale.color.g > 0.999 && materiale.color.b > 0.999;
            if (eBiancoNonImpostato && !materiale.map) {
                materiale.color.set(PALETTE_DEFAULT[indice % PALETTE_DEFAULT.length]);
                indice += 1;
            }
        });
    });
}

/* stessa sovrascrittura di catalogo.js: alcuni file condividono geometria E colori
   (es. Anna Porcellini e Takwa Guezguez, entrambi bianco e arancione) e qui si
   ricolora il "secondo" membro di ogni coppia perché non sembrino duplicati */
const SOVRASCRIVI_COLORI = {
    'glb/takwaguezguez.glb': ['#2b2b2b', '#588157', null],
    'glb/francescagalli.glb': ['#91171f', '#3a5a40'],
    'glb/giuliacamasso.glb': ['#6b8aa6', '#413c58'],
    'glb/3d_occhiali_giuli.glb': ['#588157', '#7f5539'],
    'glb/lindagarnaroli.glb': ['#ba1f33', '#588157', '#1a1a1a', '#dad7cd', '#6b8aa6'],
    'glb/luigiboccarossa.glb': ['#91171f', null, '#ddb892'],
    'glb/federicacancello.glb': ['#3a5a40', null],
    'glb/SofiaBezzicheri.glb': ['#410b13', '#344e41', '#b08968', '#1a1a1a'],
    'glb/gianmarcotito.glb': ['#9c6644', '#410b13', '#dad7cd'],
    'glb/giacomocerioni.glb': ['#91171f', '#588157', '#1a1a1a'],
    'glb/Jacopo_Del_Bianco.glb': ['#344e41', '#b08968', '#7f5539']
};

function applicaSovrascritturaColori(datasrc, modello) {
    const sovrascrizioni = SOVRASCRIVI_COLORI[datasrc];
    if (!sovrascrizioni) {
        return;
    }
    const materialiVisti = new Set();
    let indice = 0;
    modello.traverse(function(nodo) {
        if (!nodo.isMesh || !nodo.material) {
            return;
        }
        const materiali = Array.isArray(nodo.material) ? nodo.material : [nodo.material];
        materiali.forEach(function(materiale) {
            if (!materiale || !materiale.color || materialiVisti.has(materiale.uuid)) {
                return;
            }
            materialiVisti.add(materiale.uuid);
            const colore = sovrascrizioni[indice];
            if (colore) {
                materiale.color.set(colore);
            }
            indice += 1;
        });
    });
}

/* stesso calcolo di catalogo.js: una sfera centrata sulla media reale dei vertici
   (non sul centro del bounding box), così il modello gira in modo stabile invece
   di oscillare intorno a un perno lontano dalla geometria vera */
function sferaDaiVertici(modello) {
    modello.updateMatrixWorld(true);
    const v = new THREE.Vector3();
    const somma = new THREE.Vector3();
    let conteggio = 0;

    modello.traverse(function(nodo) {
        if (!nodo.isMesh) {
            return;
        }
        const posizioni = nodo.geometry.attributes.position;
        if (!posizioni) {
            return;
        }
        for (let i = 0; i < posizioni.count; i++) {
            v.fromBufferAttribute(posizioni, i).applyMatrix4(nodo.matrixWorld);
            somma.add(v);
            conteggio += 1;
        }
    });

    if (conteggio === 0) {
        return new THREE.Sphere(new THREE.Vector3(), 0.0001);
    }

    const centro = somma.divideScalar(conteggio);
    let raggio = 0;

    modello.traverse(function(nodo) {
        if (!nodo.isMesh) {
            return;
        }
        const posizioni = nodo.geometry.attributes.position;
        if (!posizioni) {
            return;
        }
        for (let i = 0; i < posizioni.count; i++) {
            v.fromBufferAttribute(posizioni, i).applyMatrix4(nodo.matrixWorld);
            raggio = Math.max(raggio, v.distanceTo(centro));
        }
    });

    return new THREE.Sphere(centro, Math.max(raggio, 0.0001));
}

export const RAGGIO_BERSAGLIO = 1;

/* questi file guardano all'indietro o sono capovolti: qui si raddrizzano (radianti) */
const RADDRIZZA = {
    'glb/Jacopo_Del_Bianco.glb': [0, Math.PI, 0], 'glb/giacomocerioni.glb': [0, Math.PI, 0], 'glb/gianmarcotito.glb': [0, Math.PI, 0],
    'glb/fabbri_Edoardo.glb': [0, 0, Math.PI], 'glb/martinacarnevali.glb': [0, 0, Math.PI]
};

/* Grafite ha i suoi colori, gli stessi di index.html */
function vestiGrafite(pezzi) {
    const tinta = (hex, altro) => new THREE.MeshPhysicalMaterial(Object.assign({ color: hex, roughness: 0.4, metalness: 0.3 }, altro));
    const montatura = Object.assign(tinta(0x3b3d42), { name: 'Montatura' }), nasello = Object.assign(tinta(0xa9abb0), { name: 'Nasello' });
    const cerniere = Object.assign(tinta(0xb4b6ba, { metalness: 0.9 }), { name: 'Cerniere' });
    const lente = Object.assign(tinta(0x4a4e55, { roughness: 0.06, metalness: 0, clearcoat: 1, transparent: true, opacity: 0.46, depthWrite: false }), { name: 'Lente' });
    pezzi.forEach(function(n) {
        const i = +n.name.slice(5);
        n.material = i === 4 ? lente : i === 3 ? nasello : [7, 8, 9, 10, 12, 13, 14, 15].includes(i) ? cerniere : montatura;
        n.material.side = THREE.DoubleSide;
    });
}

/* carica un file e lo restituisce dentro un "perno" centrato sul baricentro, con la
   sfera che lo contiene di raggio 1: a girare e' il perno, mai il modello, che
   altrimenti orbiterebbe intorno all'origine lontana del file Rhino */
export async function caricaModello(file) {
    const gltf = await new GLTFLoader().loadAsync(encodeURI(file));
    const modello = gltf.scene;
    rimuoviLineeEPunti(modello);
    const via = NODI_DA_NASCONDERE[file] || [], trovati = [];
    modello.traverse(n => { if (via.includes(n.name)) trovati.push(n); });
    trovati.forEach(n => n.parent.remove(n));
    assegnaColoriDiDefault(modello);
    applicaSovrascritturaColori(file, modello);
    const pezzi = [], visti = new Set();
    modello.traverse(function(n) {
        if (!n.isMesh) return;
        pezzi.push(n);
        n.castShadow = n.receiveShadow = true;
        if (!n.geometry.attributes.normal) n.geometry.computeVertexNormals();
        const m = n.material;
        if (visti.has(m)) return;
        visti.add(m);
        // il vetro "vero" (transmission) sulla carta sparisce: diventa una lente velata
        if (m.transmission > 0) { m.transmission = 0; m.transparent = true; m.opacity = 0.42; m.depthWrite = false; }
        m.side = THREE.DoubleSide;
    });
    if (file === 'glb/occhiale-3dm.glb') vestiGrafite(pezzi);
    if (RADDRIZZA[file]) modello.rotation.set(...RADDRIZZA[file]);
    const sfera = sferaDaiVertici(modello);
    const scala = RAGGIO_BERSAGLIO / Math.max(sfera.radius, 0.0001);
    modello.scale.setScalar(scala);
    modello.position.copy(sfera.center).multiplyScalar(-scala);
    const perno = new THREE.Group();
    perno.add(modello);
    return { modello, perno, pezzi };
}
