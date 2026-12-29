/* ===== colori.js — la gamma di colori di tutto il sito =====
   Un solo elenco di colori e di combinazioni, e un solo pannello per sceglierli.
   Lo usano la pagina iniziale (grafite.js), il configuratore (occhiali-configuratore.js)
   e la scheda di ogni paio (scheda.js): un colore aggiunto qui compare in tutte e tre. */

/* per famiglia (marroni, giallo, rossi, verdi, blu, grigi), ognuna da chiaro a scuro.
   Sono 24, che si divide bene in righe da 12 o da 8 */
export const COLORI = {
    'beige-latte': { hex: '#ede0d4', nome: 'Beige latte' },
    'beige-miele': { hex: '#ddb892', nome: 'Beige miele' },
    'marrone-cuoio': { hex: '#b08968', nome: 'Marrone cuoio' },
    'marrone-caffe': { hex: '#7f5539', nome: 'Marrone caffè' },
    'giallo-ocra': { hex: '#c9a227', nome: 'Giallo ocra' },
    'rosso-pesca': { hex: '#e5989b', nome: 'Rosso pesca' },
    'rosso-carminio': { hex: '#ba1f33', nome: 'Rosso carminio' },
    'rosso-mattone': { hex: '#91171f', nome: 'Rosso mattone' },
    'bordeaux-scuro': { hex: '#410b13', nome: 'Bordeaux scuro' },
    'verde-salvia': { hex: '#a3b18a', nome: 'Verde salvia' },
    'verde-foglia': { hex: '#588157', nome: 'Verde foglia' },
    'verde-bosco': { hex: '#3a5a40', nome: 'Verde bosco' },
    'verde-abete': { hex: '#344e41', nome: 'Verde abete' },
    'azzurro-bruma': { hex: '#b8ccd1', nome: 'Azzurro bruma' },
    'azzurro-polvere': { hex: '#7fa3ad', nome: 'Azzurro polvere' },
    'blu-cobalto': { hex: '#2f5d8a', nome: 'Blu cobalto' },
    'blu-petrolio': { hex: '#3c6e78', nome: 'Blu petrolio' },
    'blu-notte': { hex: '#1f3b42', nome: 'Blu notte' },
    'grigio-perla': { hex: '#dad7cd', nome: 'Grigio perla' },
    'grigio-nebbia': { hex: '#b5b0a6', nome: 'Grigio nebbia' },
    'grigio-medio': { hex: '#6b6b6b', nome: 'Grigio medio' },
    'grigio-antracite': { hex: '#58544c', nome: 'Grigio antracite' },
    'grafite': { hex: '#3b3d42', nome: 'Grafite' },
    'nero-opaco': { hex: '#211f1c', nome: 'Nero opaco' }
};

/* abbinamenti pronti: un colore per ognuno dei quattro ruoli */
export const COMBINAZIONI = {
    terra: { nome: 'Terra', colori: { montatura: 'marrone-caffe', lenti: 'beige-miele', dettaglio: 'beige-latte', cerniere: 'marrone-cuoio' } },
    wine: { nome: 'Wine', colori: { montatura: 'rosso-carminio', lenti: 'bordeaux-scuro', dettaglio: 'rosso-mattone', cerniere: 'bordeaux-scuro' } },
    leaf: { nome: 'Leaf', colori: { montatura: 'verde-bosco', lenti: 'verde-salvia', dettaglio: 'grigio-perla', cerniere: 'verde-abete' } },
    grafite: { nome: 'Grafite', colori: { montatura: 'grigio-antracite', lenti: 'nero-opaco', dettaglio: 'grigio-nebbia', cerniere: 'nero-opaco' } },
    oceano: { nome: 'Oceano', colori: { montatura: 'blu-petrolio', lenti: 'blu-notte', dettaglio: 'azzurro-bruma', cerniere: 'blu-petrolio' } }
};

function crea(tag, classe, testo) {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    if (testo) el.textContent = testo;
    return el;
}

function segna(bottoni, scelto) {
    bottoni.forEach(function(b) {
        b.classList.toggle('selected', b === scelto);
        b.setAttribute('aria-pressed', b === scelto);
    });
}

/* riempie "contenitore" con le combinazioni e una riga di campioni per ogni parte.
   parti: [{ nome, ruolo, hex, colora }]
     ruolo   'montatura' | 'lenti' | 'dettaglio' | 'cerniere', per le combinazioni
     hex     il colore di partenza, '#rrggbb'
     colora  funzione che riceve il nuovo colore e lo applica al modello */
export function creaPannelloColori(contenitore, parti) {
    contenitore.innerHTML = '';

    const blocco = crea('div', 'opzione');
    const titolo = crea('h2', 'opzione-titolo', 'Combinazioni');
    const valoreCombinazione = crea('span', 'opzione-valore', 'Nessuna');
    const fila = crea('div', 'combinazioni-colore');
    titolo.append(' ', valoreCombinazione);
    blocco.append(titolo, fila);

    const settori = crea('div', 'opzione settori-colore');
    const righe = parti.map(function(parte) {
        const riga = crea('div', 'settore');
        const nome = crea('h3', 'settore-nome');
        const valore = crea('span', 'opzione-valore');
        const campioni = crea('div', 'campioni');
        const bottoni = {};
        nome.append(crea('span', '', parte.nome), ' ', valore);
        riga.append(nome, campioni);

        function mostra(id) {
            valore.textContent = id ? COLORI[id].nome : 'Originale';
            segna(Object.values(bottoni), bottoni[id]);
        }
        function imposta(id) {
            parte.colora(COLORI[id].hex);
            mostra(id);
        }
        Object.keys(COLORI).forEach(function(id) {
            const b = bottoni[id] = crea('button', 'campione');
            b.type = 'button';
            b.style.backgroundColor = COLORI[id].hex;
            b.title = COLORI[id].nome;
            b.setAttribute('aria-label', parte.nome + ': ' + COLORI[id].nome);
            b.addEventListener('click', function() {
                imposta(id);
                segna(bottoniCombinazione, null);
                valoreCombinazione.textContent = 'Personale';
            });
            campioni.appendChild(b);
        });
        mostra(Object.keys(COLORI).find(id => COLORI[id].hex === parte.hex));
        settori.appendChild(riga);
        return { ruolo: parte.ruolo, imposta: imposta };
    });

    const bottoniCombinazione = Object.keys(COMBINAZIONI).map(function(id) {
        const c = COMBINAZIONI[id];
        // sfumatura continua fra i colori dei quattro ruoli, che si richiude sul primo
        const tappe = ['montatura', 'lenti', 'dettaglio', 'cerniere', 'montatura'].map(r => COLORI[c.colori[r]].hex);
        const b = crea('button', 'combinazione-colore');
        b.type = 'button';
        b.style.background = 'conic-gradient(' + tappe.join(', ') + ')';
        b.title = c.nome;
        b.dataset.idCombinazione = id;
        b.setAttribute('aria-label', 'Combinazione ' + c.nome);
        b.setAttribute('aria-pressed', false);
        b.addEventListener('click', function() {
            righe.forEach(r => r.imposta(c.colori[r.ruolo]));
            segna(bottoniCombinazione, b);
            valoreCombinazione.textContent = c.nome;
        });
        fila.appendChild(b);
        return b;
    });

    contenitore.append(blocco, settori);
}
