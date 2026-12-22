/* ===== catalogo.js =====
   Ogni paio e' un disegno a matita; passandoci sopra diventa vero e gira con il mouse.
   Le viste sono gia' pronte in un'immagine sola (5 x 3), scaricata solo quando serve:
   la pagina non carica nessun modello 3D. */

const btnMenu = document.querySelector('.btn-menu'), menu = document.querySelector('.mobile-nav-wrapper');
function chiudiMenu() {
    menu.classList.remove('show');
    setTimeout(() => { if (!menu.classList.contains('show')) menu.style.display = 'none'; }, 300);
}
btnMenu.addEventListener('click', function() { menu.style.display = 'flex'; setTimeout(() => menu.classList.add('show'), 10); });
document.querySelector('.btn-close').addEventListener('click', chiudiMenu);
menu.addEventListener('click', e => { if (!e.target.closest('a')) chiudiMenu(); });

const VISTE = 15, COLONNE = 5, RIGHE = 3, VISTA_DEL_DISEGNO = 4;
const riquadri = [...document.querySelectorAll('.catalogo-viewer')];

function mostraVista(r, quanto) {
    const i = Math.max(0, Math.min(VISTE - 1, Math.floor(quanto * VISTE)));
    r.querySelector('.catalogo-vero').style.backgroundPosition =
        (i % COLONNE) / (COLONNE - 1) * 100 + '% ' + Math.floor(i / COLONNE) / (RIGHE - 1) * 100 + '%';
}
function prepara(r) {
    if (r.pronta) return r.pronta;
    const img = new Image();
    img.src = r.dataset.gira;
    r.pronta = img.decode().then(function() { r.querySelector('.catalogo-vero').style.backgroundImage = 'url("' + r.dataset.gira + '")'; });
    r.pronta.catch(() => { r.pronta = null; }); // resta il disegno, si riprova al prossimo passaggio
    return r.pronta;
}
function accendi(r, si) {
    r.acceso = si;
    if (!si) { r.classList.remove('vero'); return; }
    prepara(r).then(() => { if (r.acceso) r.classList.add('vero'); }, () => {});
}

riquadri.forEach(r => mostraVista(r, (VISTA_DEL_DISEGNO + 0.5) / VISTE));

if (window.matchMedia('(hover: hover)').matches) {
    riquadri.forEach(function(r) {
        const link = r.closest('a');
        link.addEventListener('pointerenter', () => accendi(r, true));
        link.addEventListener('pointerleave', () => accendi(r, false));
        link.addEventListener('focus', () => accendi(r, true));
        link.addEventListener('blur', () => accendi(r, false));
        r.addEventListener('pointermove', function(e) {
            const q = r.getBoundingClientRect();
            mostraVista(r, 1 - (e.clientX - q.left) / q.width);
        });
    });
} else {
    // senza mouse: diventa vero il paio che passa a meta' schermo, e gira scorrendo
    const visibili = new Set();
    const osservatore = new IntersectionObserver(voci => voci.forEach(function(v) {
        if (v.isIntersecting) { visibili.add(v.target); prepara(v.target).catch(() => {}); } else { visibili.delete(v.target); accendi(v.target, false); }
    }));
    riquadri.forEach(r => osservatore.observe(r));
    let inCoda = false;
    window.addEventListener('scroll', function() {
        if (inCoda) return;
        inCoda = true;
        requestAnimationFrame(function() {
            inCoda = false;
            visibili.forEach(function(r) {
                const q = r.getBoundingClientRect(), dove = (q.top + q.height / 2) / window.innerHeight;
                const si = dove > 0.22 && dove < 0.72;
                if (si !== !!r.acceso) accendi(r, si);
                mostraVista(r, (dove - 0.1) / 0.75);
            });
        });
    }, { passive: true });
}
