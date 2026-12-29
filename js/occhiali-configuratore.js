import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { Matita } from './matita.js';
import { COLORI, creaPannelloColori } from './colori.js';

document.addEventListener('DOMContentLoaded', function() {
    const btnMenu = document.querySelector('.btn-menu');
    const btnClose = document.querySelector('.btn-close');
    const mobileNavWrapper = document.querySelector('.mobile-nav-wrapper');
    const navLinks = document.querySelectorAll('.mobile-nav-wrapper .nav-link');

    btnMenu.addEventListener('click', function() {
        mobileNavWrapper.style.display = 'flex';
        setTimeout(() => {
            mobileNavWrapper.classList.add('show');
        }, 10);
    });

    function closeMenu() {
        mobileNavWrapper.classList.remove('show');
        setTimeout(() => {
            if (!mobileNavWrapper.classList.contains('show')) {
                mobileNavWrapper.style.display = 'none';
            }
        }, 300);
    }

    btnClose.addEventListener('click', closeMenu);

    mobileNavWrapper.addEventListener('click', function(e) {
        let isLink = false;
        navLinks.forEach(function(link) {
            if (link.contains(e.target)) {
                isLink = true;
            }
        });

        if (!isLink) {
            closeMenu();
        }
    });
});

/* ===== visore: stesso disegno a matita del resto del sito (matita.js) ===== */
const contenitore = document.getElementById('visore');
const matita = new Matita(contenitore, { fov: 24 });
const scena = matita.scena;
const camera = matita.camera;

const coloreDiPartenza = 'beige-latte';

/* ===== componenti degli occhiali =====
   il file esportato non porta nomi leggibili sui singoli pezzi (sono tutti "mesh-N"), quindi li ho
   identificati uno per uno dai materiali/posizioni originali di Rhino e raggruppati in 4 parti colorabili:
   la montatura (frontale + stanghette), le lenti, il dettaglio decorativo e le cerniere/minuterie metalliche.
   Il "mesh-0" (la base di appoggio su cui sono fotografati gli occhiali) non si mostra mai. */
const gruppiColorabili = {
    montatura: ['mesh-1', 'mesh-2', 'mesh-5', 'mesh-6', 'mesh-11', 'mesh-17', 'mesh-18'],
    lenti: ['mesh-4'],
    dettaglio: ['mesh-3'],
    cerniere: ['mesh-9', 'mesh-14', 'mesh-7', 'mesh-8', 'mesh-10', 'mesh-12', 'mesh-13', 'mesh-15']
};

const nomiGruppi = {
    montatura: 'Montatura',
    lenti: 'Lente',
    dettaglio: 'Nasello',
    cerniere: 'Cerniere'
};

// da nome-nodo a id-gruppo colorabile, per sapere a quale parte appartiene ogni mesh durante il caricamento
const nodoAGruppo = {};
Object.keys(gruppiColorabili).forEach(function(idGruppo) {
    gruppiColorabili[idGruppo].forEach(function(nomeNodo) {
        nodoAGruppo[nomeNodo] = idGruppo;
    });
});

/* ===== materiali: un materiale "vero" diverso per ogni componente, non più una finitura unica
   applicata a tutto l'oggetto. Il colore scelto dall'utente (per componente o da una combinazione
   pronta) va solo a tingere queste basi, non ne cambia il tipo. ===== */
const materialiGruppo = {
    // montatura: plastica opaca, tipica di una montatura iniettata
    montatura: function(colore) {
        return new THREE.MeshStandardMaterial({
            color: colore,
            metalness: 0,
            roughness: 0.5
        });
    },
    // lenti: materiale da lenti per occhiali, trasparente e leggermente rifrattivo
    lenti: function(colore) {
        return new THREE.MeshPhysicalMaterial({
            color: colore,
            metalness: 0,
            roughness: 0.05,
            clearcoat: 1,
            clearcoatRoughness: 0.03,
            transparent: true,
            opacity: 0.55,
            depthWrite: false,
            side: THREE.DoubleSide
        });
    },
    // dettaglio: plastica lucida, con un velo trasparente che dà il riflesso "a specchio"
    dettaglio: function(colore) {
        return new THREE.MeshPhysicalMaterial({
            color: colore,
            metalness: 0,
            roughness: 0.12,
            clearcoat: 1,
            clearcoatRoughness: 0.06
        });
    },
    // cerniere: la minuteria metallica che tiene insieme montatura e stanghette
    cerniere: function(colore) {
        return new THREE.MeshStandardMaterial({
            color: colore,
            metalness: 0.85,
            roughness: 0.3
        });
    }
};

function creaMaterialeGruppo(idGruppo, colore) {
    return materialiGruppo[idGruppo](colore);
}

// parti: una voce per ogni GRUPPO colorabile, con tutte le sue mesh e il materiale condiviso tra loro
const parti = {};

let modelloOcchiali = null;
let scalaBase = 1;
let centroModello = new THREE.Vector3();

// pivot centrato nell'origine: il modello viene centrato AL SUO INTERNO (position/scale), mentre
// la rotazione continua va applicata al pivot, altrimenti ruotando attorno all'origine "grezza"
// del gruppo il centro vero degli occhiali si allontanerebbe periodicamente dall'inquadratura
const pivotOcchiali = new THREE.Group();
pivotOcchiali.scale.setScalar(0.085); // matita.js lavora in metri
scena.add(pivotOcchiali);

/* ===== vista esplosa: ogni pezzo si allontana dal centro del modello lungo la propria direzione
   radiale, o vi ritorna, a seconda della modalità scelta col bottone "Vista esplosa/assemblata".
   Il passaggio tra le due modalità è animato (non uno scatto secco). ===== */
const pezziEsplosione = [];
const DISTANZA_ESPLOSIONE = 0.42; // distanza massima raggiunta da un pezzo, nello spazio del visore
const DURATA_TRANSIZIONE_ESPLOSIONE = 1200; // millisecondi per passare da una modalità all'altra

let vistaEsplosa = false;
let ampiezzaEsplosione = 0; // 0 = pezzi assemblati, 1 = pezzi esplosi: valore animato ad ogni fotogramma
let transizioneEsplosioneInizio = 0;
let transizioneEsplosioneDa = 0;
let transizioneEsplosioneA = 0;

// carica gli occhiali (convertiti da "occhiale-3dm.3dm") e li inserisce nel riquadro .visore
const gltfLoader = new GLTFLoader();

gltfLoader.load('glb/occhiale-3dm.glb', function(gltf) {
    modelloOcchiali = gltf.scene;

    modelloOcchiali.traverse(function(nodo) {
        if (!nodo.isMesh) {
            return;
        }

        // "mesh-0" è il piano/piedistallo d'appoggio su cui erano fotografati gli occhiali in Rhino:
        // è enormemente più grande degli occhiali stessi (1287x480x1287 contro ~333 di diagonale),
        // quindi una volta applicata la stessa scala finirebbe per inghiottire la camera. Resta
        // nella gerarchia (per coerenza) ma non va mai mostrato in questo visore ravvicinato.
        if (nodo.name === 'mesh-0' || nodo.name === 'mesh-16') {
            nodo.visible = false;
            return;
        }

        nodo.castShadow = true;
        nodo.receiveShadow = true;

        const idGruppo = nodoAGruppo[nodo.name];
        if (!idGruppo) {
            return;
        }

        if (!parti[idGruppo]) {
            const colorePartenza = COLORI[coloreDiPartenza].hex;
            parti[idGruppo] = { mesh: [], disegni: [], colpo: 1, materiale: creaMaterialeGruppo(idGruppo, colorePartenza), colore: colorePartenza };
        }
        nodo.material = parti[idGruppo].materiale;
        parti[idGruppo].disegni.push(matita.aggiungiPezzo(nodo));
        parti[idGruppo].mesh.push(nodo);
    });

    // centra il modello e lo scala per adattarlo al riquadro: la base di appoggio ("mesh-0") viene
    // esclusa dal calcolo, altrimenti sposterebbe il centro verso il basso, lontano dagli occhiali.
    // nello stesso giro salvo anche il centro di ogni singolo pezzo, per calcolare poi la direzione
    // in cui farlo "esplodere".
    const box = new THREE.Box3();
    const centriPezzi = [];
    modelloOcchiali.traverse(function(nodo) {
        if (nodo.isMesh && nodo.visible) {
            box.expandByObject(nodo);
            const boxPezzo = new THREE.Box3().expandByObject(nodo);
            centriPezzi.push({ nodo: nodo, centro: boxPezzo.getCenter(new THREE.Vector3()) });
        }
    });
    const dimensione = box.getSize(new THREE.Vector3());
    box.getCenter(centroModello);
    scalaBase = 2 / Math.max(dimensione.x, dimensione.y, dimensione.z);

    modelloOcchiali.scale.setScalar(scalaBase);
    modelloOcchiali.position.set(-centroModello.x * scalaBase, -centroModello.y * scalaBase, -centroModello.z * scalaBase);

    centriPezzi.forEach(function(voce) {
        const direzione = voce.centro.clone().sub(centroModello);
        if (direzione.lengthSq() < 1e-6) {
            direzione.set(0, 0, 1); // pezzo esattamente al centro: direzione di riserva
        }
        direzione.normalize();
        // la distanza va espressa nello spazio LOCALE del nodo (prima della scala del modello),
        // perché è lì che imposteremo la sua position ad ogni fotogramma
        pezziEsplosione.push({ nodo: voce.nodo, direzione: direzione, distanza: DISTANZA_ESPLOSIONE / scalaBase });
    });

    pivotOcchiali.add(modelloOcchiali);
    pivotOcchiali.rotation.y = -0.6;
    matita.aggiungiOmbra(0.5, -0.032);
    document.querySelector('[data-id-combinazione="grafite"]').click();
}, undefined, function(errore) {
    console.error('Errore nel caricamento di occhiale-3dm.glb:', errore);
    const messaggio = document.createElement('p');
    messaggio.className = 'visore-segnaposto';
    messaggio.textContent = 'Errore nel caricamento del modello 3D degli occhiali (vedi console).';
    contenitore.appendChild(messaggio);
});

const controlli = new OrbitControls(camera, matita.renderer.domElement);
controlli.enableDamping = true;
controlli.enablePan = false;
controlli.enableZoom = false; // per ingrandire c'e' "Grandezza"; la rotella scorre la pagina
matita.renderer.domElement.style.touchAction = 'pan-y';
const distanzaVista = 0.5 * Math.max(1, 1.1 / camera.aspect);
camera.position.set(0, Math.sin(0.26) * distanzaVista, Math.cos(0.26) * distanzaVista);
controlli.update();

matita.ciclo(function(t, dt) {
    if (!matita.fermo) pivotOcchiali.rotation.y += dt * 0.12;
    if (pezziEsplosione.length > 0) {
        const progresso = Math.min(1, (performance.now() - transizioneEsplosioneInizio) / DURATA_TRANSIZIONE_ESPLOSIONE);
        const progressoAttenuato = progresso * progresso * (3 - 2 * progresso); // smoothstep: parte e arriva morbida
        ampiezzaEsplosione = transizioneEsplosioneDa + (transizioneEsplosioneA - transizioneEsplosioneDa) * progressoAttenuato;
        pezziEsplosione.forEach(function(pezzo) {
            pezzo.nodo.position.copy(pezzo.direzione).multiplyScalar(pezzo.distanza * ampiezzaEsplosione);
        });
    }
    // chi ha appena cambiato colore torna disegno per un attimo e si ripassa
    Object.values(parti).forEach(function(parte) {
        parte.colpo = Math.max(0, parte.colpo - dt * 1.5);
        parte.disegni.forEach(d => { d.value = matita.fermo ? 0 : Math.min(1, parte.colpo * 1.4); });
    });
});

/* ===== combinazioni e colori: il pannello, uguale in tutto il sito, sta in colori.js ===== */
creaPannelloColori(document.getElementById('pannello-colori'), Object.keys(gruppiColorabili).map(function(idGruppo) {
    return {
        nome: nomiGruppi[idGruppo],
        ruolo: idGruppo,
        hex: COLORI[coloreDiPartenza].hex,
        colora: function(hex) {
            const parte = parti[idGruppo];
            if (!parte) {
                return;
            }
            parte.colore = hex;
            parte.materiale.color.set(hex);
            parte.colpo = 1;
        }
    };
}));

// ingrandisce/rimpicciolisce il modello trascinando lo slider Grandezza
const sliderGrandezza = document.getElementById('grandezza');
const grandezzaValore = document.getElementById('grandezza-valore');

sliderGrandezza.addEventListener('input', function() {
    const scala = sliderGrandezza.value / 100;
    if (modelloOcchiali) {
        const nuovaScala = scala * scalaBase;
        modelloOcchiali.scale.setScalar(nuovaScala);
        modelloOcchiali.position.set(-centroModello.x * nuovaScala, -centroModello.y * nuovaScala, -centroModello.z * nuovaScala);
    }
    grandezzaValore.textContent = sliderGrandezza.value + '%';
});

// "Vista esplosa" / "Vista assemblata": alterna tra le due modalità, con una transizione animata
// (non uno scatto secco) tra la posizione assemblata e quella con i pezzi allontanati dal centro.
const bottoneEsploso = document.getElementById('toggle-esploso');

bottoneEsploso.addEventListener('click', function() {
    vistaEsplosa = !vistaEsplosa;
    transizioneEsplosioneInizio = performance.now();
    transizioneEsplosioneDa = ampiezzaEsplosione;
    transizioneEsplosioneA = vistaEsplosa ? 1 : 0;
    bottoneEsploso.textContent = vistaEsplosa ? 'Vista assemblata' : 'Vista esplosa';
});
