// « Ce que fait Claude » : un panneau qui observe seulement.
// Aucun hook ne bloque, ne réécrit, n'envoie ni ne supprime quoi que ce soit :
// chaque tool.call passe `e` tel quel à next(e) et rend son résultat intact.
// Seuls les boutons voix agissent, et seulement quand on appuie dessus : écouter au
// micro puis envoyer la phrase, ou lire les réponses à voix haute (MCP « voix »).
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Action, Humeur } from '../types'
import type { MicroProps, Morceau } from './micro'

const PANE = 'robot-activite'
const TITRE = 'Ce que fait Claude'

const humeur = atom({ plugin: 'robot-activite', key: 'humeur' } as const, 'dort' as Humeur, {
  shape: 'humeur-1',
})
const actions = atom({ plugin: 'robot-activite', key: 'actions' } as const, [] as Action[], {
  shape: 'actions-1',
})
// Lire les réponses de Claude à voix haute (MCP voix, outil speak).
const voixLue = atom({ plugin: 'robot-activite', key: 'voixLue' } as const, false, { shape: 'voixLue-1' })

// Le serveur MCP de voix locale (~/mcp/voix) : listen, speak.
const SERVEUR_VOIX = 'voix'

// ───────────────────── Le robot : une IA holographique façon HUD ─────────────────────
// Une seule géométrie (viewBox 64×64) sert à la fois au SVG animé (bureau, VS Code,
// mobile) et aux pixels du terminal, qui n'a pas d'élément Svg. Fond bleu nuit, anneaux
// qui tournent, visage d'androïde en hologramme cyan ; la couleur d'accent dit l'humeur.

type Forme =
  | { k: 'rect'; x: number; y: number; w: number; h: number; r?: number; c: string }
  | { k: 'cercle'; x: number; y: number; r: number; c: string }
  | { k: 'ellipse'; x: number; y: number; rx: number; ry: number; c: string }
  | { k: 'trait'; x1: number; y1: number; x2: number; y2: number; l: number; c: string }
  | { k: 'poly'; p: [number, number][]; c: string }
  // un arc de cercle épais ; angles en degrés, 0 en haut, sens horaire
  | { k: 'arc'; x: number; y: number; r: number; l: number; a0: number; a1: number; c: string }

const CYAN = '#3FD0FF'
const VEILLE = '#2A6F9E'
const BLANC = '#E8FDFF'
const FOND = '#050C17'
const ROUGE = '#FF3355'
const ACCENTS: Record<Humeur, string> = {
  dort: VEILLE,
  lit: CYAN,
  ecrit: '#FFB547',
  cherche: '#4DFFB4',
  joie: '#FFD34D',
  ecoute: '#B48CFF', // violet doux : attentif, pas une alarme
  parle: '#7FE7FF',
}
const NB_IMAGES = 12 // 3 s de boucle à 4 images par seconde

// '#RRGGBB' + opacité → '#RRGGBBAA'
const al = (c: string, opacite: number): string =>
  c.slice(0, 7) + Math.round(Math.max(0, Math.min(1, opacite)) * 255).toString(16).padStart(2, '0')

const trait = (x1: number, y1: number, x2: number, y2: number, l: number, c: string): Forme => ({
  k: 'trait', x1, y1, x2, y2, l, c,
})
const cercle = (x: number, y: number, r: number, c: string): Forme => ({ k: 'cercle', x, y, r, c })
const rect = (x: number, y: number, w: number, h: number, c: string, r = 0): Forme => ({
  k: 'rect', x, y, w, h, r, c,
})
const arc = (r: number, l: number, a0: number, a1: number, c: string, x = 32, y = 32): Forme => ({
  k: 'arc', x, y, r, l, a0, a1, c,
})
const point = (angle: number, r: number, x = 32, y = 32): [number, number] => {
  const rad = (angle * Math.PI) / 180
  return [x + r * Math.sin(rad), y - r * Math.cos(rad)]
}

// Un arc lumineux : un halo large et pâle sous un trait net.
function arcLumineux(r: number, l: number, a0: number, a1: number, c: string, force = 1, halo = true): Forme[] {
  const net = arc(r, l, a0, a1, al(c, 0.95 * force))
  return halo ? [arc(r, l + 2.4, a0, a1, al(c, 0.22 * force)), net] : [net]
}

function lettreZ(x: number, y: number, s: number, c: string): Forme[] {
  return [trait(x, y, x + s, y, 0.9, c), trait(x + s, y, x, y + s, 0.9, c), trait(x, y + s, x + s, y + s, 0.9, c)]
}

// Le visage : un masque d'androïde aux arêtes vives, en hologramme translucide.
const MASQUE: [number, number][] = [
  [25, 15], [39, 15], [43, 19], [44, 27], [42, 36], [37, 43], [32, 45], [27, 43], [22, 36], [20, 27], [21, 19],
]

type Yeux = 'ouverts' | 'fermes' | 'heureux' | 'bas'
type Bouche = 'ligne' | 'sourire' | 'parle'

function visage(s: string, yeux: Yeux, bouche: Bouche, t: number, dx = 0): Forme[] {
  const f: Forme[] = [{ k: 'poly', p: MASQUE, c: al(s, 0.13) }]
  for (let i = 0; i < MASQUE.length; i++) {
    const [x1, y1] = MASQUE[i] ?? [0, 0]
    const [x2, y2] = MASQUE[(i + 1) % MASQUE.length] ?? [0, 0]
    f.push(trait(x1, y1, x2, y2, 0.9, al(s, 0.85)))
  }
  // coutures du masque : front, arête du nez, pommettes, cou
  f.push(
    trait(32, 15, 32, 21, 0.6, al(s, 0.45)),
    trait(25, 21, 39, 21, 0.6, al(s, 0.35)),
    trait(32, 30, 32, 35, 0.6, al(s, 0.4)),
    trait(22, 33, 28, 37.5, 0.6, al(s, 0.5)),
    trait(42, 33, 36, 37.5, 0.6, al(s, 0.5)),
    trait(29, 44.5, 28.5, 49, 0.8, al(s, 0.4)),
    trait(35, 44.5, 35.5, 49, 0.8, al(s, 0.4)),
  )
  const dy = yeux === 'bas' ? 1.2 : 0
  if (yeux === 'fermes') {
    f.push(trait(24, 29.5, 29.5, 29.8, 0.7, al(s, 0.7)), trait(40, 29.5, 34.5, 29.8, 0.7, al(s, 0.7)))
  } else if (yeux === 'heureux') {
    f.push(arc(3, 1, 290, 70, BLANC, 27, 31), arc(3, 1, 290, 70, BLANC, 37, 31))
  } else {
    f.push(
      { k: 'ellipse', x: 27 + dx, y: 29 + dy, rx: 5, ry: 2.6, c: al(s, 0.3) },
      { k: 'ellipse', x: 37 + dx, y: 29 + dy, rx: 5, ry: 2.6, c: al(s, 0.3) },
      { k: 'poly', p: [[23.5 + dx, 27.5 + dy], [30 + dx, 28.6 + dy], [29.6 + dx, 30.2 + dy], [24.5 + dx, 29.6 + dy]], c: BLANC },
      { k: 'poly', p: [[40.5 + dx, 27.5 + dy], [34 + dx, 28.6 + dy], [34.4 + dx, 30.2 + dy], [39.5 + dx, 29.6 + dy]], c: BLANC },
    )
  }
  switch (bouche) {
    case 'ligne':
      f.push(trait(28.5, 39.5, 35.5, 39.5, 0.9, al(s, 0.8)))
      break
    case 'sourire':
      f.push(arc(5, 1, 125, 235, BLANC, 32, 35))
      break
    case 'parle': {
      const ouvert = [0.4, 1.4, 2.2, 1, 1.8, 0.6, 2.4, 1.2, 0.5, 1.9, 1, 0.4][t] ?? 1
      f.push({ k: 'ellipse', x: 32, y: 39.5, rx: 3.6, ry: 0.5 + ouvert * 0.6, c: al(BLANC, 0.9) })
      break
    }
  }
  return f
}

// L'écoute : des ondes arrivent des deux côtés et se resserrent vers le visage ;
// les « oreilles » (récepteurs sur les tempes) s'allument quand une onde les atteint.
function ondesEntrantes(c: string, t: number): Forme[] {
  const f: Forme[] = []
  for (let k = 0; k < 3; k++) {
    const phase = ((t + k * 4) % NB_IMAGES) / NB_IMAGES // 0 = loin, 1 = arrivée
    const r = 30 - phase * 9
    const o = 0.15 + 0.75 * phase
    f.push(arc(r, 1.1, 245, 295, al(c, o)), arc(r, 1.1, 65, 115, al(c, o)))
  }
  const capte = 0.45 + 0.55 * Math.abs(Math.sin((t * Math.PI) / 4))
  for (const [x, a0, a1] of [[19.2, 200, 340], [44.8, 20, 160]] as const) {
    f.push(arc(2.6, 2.2, a0, a1, al(c, 0.25 * capte), x, 28), arc(2.6, 0.9, a0, a1, al(c, capte), x, 28))
  }
  return f
}

// Le cercle d'égaliseur autour du visage : la voix rendue visible.
function egaliseurCirculaire(c: string, t: number): Forme[] {
  const f: Forme[] = []
  for (let i = 0; i < 36; i++) {
    const v =
      Math.abs(Math.sin(i * 1.7 + (t * Math.PI) / 3)) * (0.45 + 0.55 * Math.abs(Math.sin(i * 0.45 - (t * Math.PI) / 2)))
    const [x1, y1] = point(i * 10, 20.5)
    const [x2, y2] = point(i * 10, 21.2 + v * 5)
    f.push(trait(x1, y1, x2, y2, 1.2, al(c, 0.45 + v * 0.55)))
  }
  return f
}

function image(h: Humeur, t: number, halo = true): Forme[] {
  const dort = h === 'dort'
  const s = dort ? VEILLE : CYAN
  const accent = ACCENTS[h]
  const f: Forme[] = []

  // fond, halo et coins de viseur
  f.push(rect(0, 0, 64, 64, FOND, 9))
  const souffle = dort ? 0.6 + 0.4 * Math.abs(Math.sin((t * Math.PI) / 12)) : 1
  f.push(cercle(32, 32, 30, al(s, 0.07 * souffle)), cercle(32, 32, 19.5, al(s, 0.08 * souffle)))
  for (const [cx, cy, sx, sy] of [[3, 3, 1, 1], [61, 3, -1, 1], [3, 61, 1, -1], [61, 61, -1, -1]] as const) {
    f.push(trait(cx, cy, cx + 6 * sx, cy, 1, al(s, 0.75)), trait(cx, cy, cx, cy + 6 * sy, 1, al(s, 0.75)))
  }

  // graduations fixes, anneau extérieur qui tourne, anneau d'accent en sens inverse
  for (let i = 0; i < 24; i++) f.push(arc(25.5, 1.3, i * 15 - 1.5, i * 15 + 1.5, al(s, i % 6 === 0 ? 0.85 : 0.35)))
  const rot = dort ? 0 : t * 7.5
  for (let k = 0; k < 4; k++) f.push(...arcLumineux(28.5, 1.1, k * 90 + rot, k * 90 + rot + 62, s, dort ? 0.5 : 1, halo))
  if (h === 'parle') {
    f.push(...egaliseurCirculaire(BLANC, t))
  } else if (h === 'ecoute') {
    f.push(...ondesEntrantes(accent, t))
  } else {
    const inv = dort ? 0 : -t * 10
    for (let k = 0; k < 3; k++) f.push(...arcLumineux(22.5, 1.8, k * 120 + inv, k * 120 + inv + 75, accent, dort ? 0.45 : 1, halo))
  }
  f.push(arc(19.5, 0.6, 0, 360, al(s, 0.35)))

  // ce qui passe derrière le visage
  if (h === 'cherche') {
    const balai = t * 30
    for (let j = 0; j < 4; j++) {
      const a0 = balai - 48 + j * 12
      f.push({ k: 'poly', p: [[32, 32], point(a0, 27), point(a0 + 6, 27), point(a0 + 12, 27)], c: al(accent, 0.06 + j * 0.06) })
    }
    const [bx, by] = point(balai, 27)
    f.push(trait(32, 32, bx, by, 0.9, al(accent, 0.9)))
    for (const [angle, r] of [[40, 24], [130, 17], [215, 22], [300, 14]] as const) {
      const depuis = (((balai - angle) % 360) + 360) % 360
      const [px, py] = point(angle, r)
      if (depuis < 200) f.push(cercle(px, py, 1.3, al(accent, 1 - depuis / 200)))
    }
  }
  if (h === 'joie') {
    for (let k = 0; k < 2; k++) {
      const r = 6 + (((t + k * 6) % NB_IMAGES) / NB_IMAGES) * 26
      f.push(arc(r, 1.2, 0, 360, al(accent, 0.85 * (1 - r / 33))))
    }
  }
  if (h === 'ecrit') {
    f.push(...arcLumineux(19.5, 1.4, 0, (t + 1) * 30, accent, 1, halo))
  }

  // le visage
  const yeux: Yeux = dort ? 'fermes' : h === 'joie' ? 'heureux' : h === 'ecrit' ? 'bas' : 'ouverts'
  const bouche: Bouche = h === 'joie' ? 'sourire' : h === 'parle' ? 'parle' : 'ligne'
  const regard = h === 'cherche' ? ([-1.5, -1, 0, 1, 1.5, 1, 0, -1, -1.5, -1, 0, 1][t] ?? 0) : 0
  f.push(...visage(s, yeux, bouche, t, regard))

  // ce qui passe devant
  if (h === 'lit') {
    const y = 14 + (t / (NB_IMAGES - 1)) * 32
    f.push(rect(20, y - 5, 24, 5, al(CYAN, 0.1)), rect(20, y - 2, 24, 2, al(CYAN, 0.22)), trait(18.5, y, 45.5, y, 0.8, BLANC))
  }
  if (dort) {
    for (let i = 0; i < 3; i++) {
      const phase = (t + i * 4) % NB_IMAGES
      if (phase > 8) continue
      f.push(...lettreZ(50 + phase * 0.5, 15 - phase * 1.2, 2.5 + phase * 0.3, al(VEILLE, 1 - phase / 10)))
    }
  }
  if (h === 'ecrit' || h === 'lit') {
    // un petit bloc de « texte » holographique dans le coin, qui se remplit
    for (let i = 0; i < 3; i++) {
      const n = Math.min(1, Math.max(0, (t - i * 3) / 3))
      if (n > 0) f.push(trait(6, 51 + i * 2.6, 6 + n * [8, 6, 7][i]!, 51 + i * 2.6, 1, al(accent, 0.8)))
    }
    if (t % 2 === 0) f.push(rect(6 + [8, 6, 7][Math.min(2, Math.floor(t / 4))]! + 1, 57.6, 1.4, 1.8, accent))
  }
  return f
}

// ───────────── Le micro et le haut-parleur : même géométrie, en viewBox 40×40 ─────────────
// Dessinés comme le robot (SVG animé ailleurs, pixels dans le terminal) : un bouton natif
// du bureau n'affiche qu'une ligne de texte, un dessin ASCII y était écrasé.

const ARGENT = '#C9D6E3'
const ACIER = '#6F8296'
const VB_BOUTON = 40

// La teinte d'une onde qui part : vive, puis qui s'éteint en s'éloignant.
function vague(k: number, t: number, vive: string, moyenne: string, eteinte: string): string {
  const v = (((t - k) % 3) + 3) % 3
  return v === 0 ? vive : v === 1 ? moyenne : eteinte
}

// Le micro de studio : capsule à grille, étrier, pied ; en écoute, grille violette et ondes.
function microFormes(actif: boolean, t: number): Forme[] {
  const acc = actif ? ACCENTS.ecoute : CYAN
  const f: Forme[] = [rect(0, 0, 40, 40, FOND, 7)]
  f.push(cercle(20, 15, 15, al(acc, actif ? (t % 2 === 0 ? 0.16 : 0.1) : 0.07)))
  for (let k = 0; k < 3; k++) {
    const r = 12.5 + k * 3
    const c = actif
      ? vague(k, t, al(BLANC, 0.95), al(acc, 0.8), al(acc, 0.22))
      : al(CYAN, 0.5 - k * 0.13)
    f.push(arc(r, 1.3, 245, 295, c, 20, 14), arc(r, 1.3, 65, 115, c, 20, 14))
  }
  // la capsule : un cadre argent, la grille à l'intérieur
  f.push(rect(13.5, 3, 13, 21, ARGENT, 6.5), rect(15, 4.5, 10, 18, '#16222F', 5))
  for (let i = 0; i < 5; i++) {
    const y = 7.5 + i * 3
    const force = actif ? 0.55 + 0.45 * Math.abs(Math.sin(i * 1.3 + (t * Math.PI) / 3)) : 0.8
    f.push(trait(16.5, y, 23.5, y, 1.1, al(acc, force)))
  }
  f.push(trait(13.6, 13.5, 26.4, 13.5, 1.2, ARGENT))
  // l'étrier, le pied, le socle
  f.push(arc(8.5, 1.5, 90, 270, ACIER, 20, 17), trait(11.5, 12.5, 11.5, 17, 1.5, ACIER), trait(28.5, 12.5, 28.5, 17, 1.5, ACIER))
  f.push(trait(20, 25.5, 20, 32, 1.6, ACIER), rect(12, 32, 16, 2.6, ACIER, 1.3))
  if (actif) f.push(cercle(34.5, 5.5, 2.2, al(acc, t % 2 === 0 ? 1 : 0.35)))
  return f
}

// Le haut-parleur : caisse, cône, membrane ; activé, des ondes ; coupé, une croix rouge.
function hautParleurFormes(actif: boolean, parle: boolean, t: number): Forme[] {
  const corps = actif ? ARGENT : ACIER
  const f: Forme[] = [rect(0, 0, 40, 40, FOND, 7)]
  f.push(cercle(17, 20, 15, al(actif ? CYAN : ACIER, actif ? 0.08 : 0.05)))
  f.push(rect(4.5, 14.5, 7, 11, corps, 1.5))
  f.push({ k: 'poly', p: [[11, 14.5], [20, 7], [20, 33], [11, 25.5]], c: corps })
  f.push({ k: 'poly', p: [[12.6, 16.2], [18.4, 10.8], [18.4, 29.2], [12.6, 23.8]], c: actif ? al(CYAN, 0.6) : al(FOND, 0.6) })
  f.push(rect(19.2, 6.5, 2, 27, actif ? CYAN : ACIER, 1))
  if (actif) {
    for (let k = 0; k < 3; k++) {
      const c = parle ? vague(k, t, BLANC, CYAN, '#1D5D78') : al(CYAN, 0.95 - k * 0.22)
      f.push(arc(6 + k * 4.5, 1.6, 50, 130, c, 22, 20))
    }
  } else {
    f.push(trait(26, 14.5, 34, 25.5, 2, ROUGE), trait(34, 14.5, 26, 25.5, 2, ROUGE))
  }
  return f
}

// ─── En SVG : les images empilées, chacune visible à son tour (animation SMIL) ───

function peinture(c: string, quoi: 'fill' | 'stroke'): string {
  return c.length === 9
    ? `${quoi}="${c.slice(0, 7)}" ${quoi}-opacity="${(parseInt(c.slice(7), 16) / 255).toFixed(2)}"`
    : `${quoi}="${c}"`
}

const n2 = (x: number) => Number(x.toFixed(1))

function formeSvg(f: Forme): string {
  switch (f.k) {
    case 'rect': return `<rect x="${n2(f.x)}" y="${n2(f.y)}" width="${n2(f.w)}" height="${n2(f.h)}" rx="${f.r ?? 0}" ${peinture(f.c, 'fill')}/>`
    case 'cercle': return `<circle cx="${n2(f.x)}" cy="${n2(f.y)}" r="${n2(f.r)}" ${peinture(f.c, 'fill')}/>`
    case 'ellipse': return `<ellipse cx="${n2(f.x)}" cy="${n2(f.y)}" rx="${n2(f.rx)}" ry="${n2(f.ry)}" ${peinture(f.c, 'fill')}/>`
    case 'trait': return `<line x1="${n2(f.x1)}" y1="${n2(f.y1)}" x2="${n2(f.x2)}" y2="${n2(f.y2)}" ${peinture(f.c, 'stroke')} stroke-width="${f.l}" stroke-linecap="round"/>`
    case 'poly': return `<polygon points="${f.p.map(([x, y]) => `${n2(x)},${n2(y)}`).join(' ')}" ${peinture(f.c, 'fill')}/>`
    case 'arc': {
      const etendue = (((f.a1 - f.a0) % 360) + 360) % 360 || 360
      if (etendue >= 360) return `<circle cx="${f.x}" cy="${f.y}" r="${f.r}" fill="none" ${peinture(f.c, 'stroke')} stroke-width="${f.l}"/>`
      const [x0, y0] = point(f.a0, f.r, f.x, f.y)
      const [x1, y1] = point(f.a0 + etendue, f.r, f.x, f.y)
      return `<path d="M${n2(x0)} ${n2(y0)}A${f.r} ${f.r} 0 ${etendue > 180 ? 1 : 0} 1 ${n2(x1)} ${n2(y1)}" fill="none" ${peinture(f.c, 'stroke')} stroke-width="${f.l}" stroke-linecap="round"/>`
    }
  }
}

// Ce qui ne bouge pas d'une image à l'autre n'est écrit qu'une fois, sous les images
// animées : le SVG reste sous la limite de taille des surfaces (128 Kio).
const cacheSvg = new Map<string, string>()
function svgAnime(cle: string, faire: (t: number) => Forme[], vb: number, taille: number): string {
  const deja = cacheSvg.get(cle)
  if (deja) return deja
  const images = Array.from({ length: NB_IMAGES }, (_, i) => faire(i).map(formeSvg))
  const premiere = images[0] ?? []
  const partout = new Set(premiere.filter(x => images.every(im => im.includes(x))))
  const fixe = premiere.filter(x => partout.has(x))
  const [fond, ...dessus] = fixe
  const bouge = images.some(im => im.some(x => !partout.has(x)))
  const temps = Array.from({ length: NB_IMAGES }, (_, i) => (i / NB_IMAGES).toFixed(3)).join(';')
  const groupes = !bouge ? '' : images.map((im, i) => {
    const valeurs = Array.from({ length: NB_IMAGES }, (_, j) => (i === j ? 1 : 0)).join(';')
    return `<g opacity="${i === 0 ? 1 : 0}"><animate attributeName="opacity" values="${valeurs}" keyTimes="${temps}" calcMode="discrete" dur="${NB_IMAGES / 4}s" repeatCount="indefinite"/>${im.filter(x => !partout.has(x)).join('')}</g>`
  }).join('')
  const flou = (vb / 90).toFixed(2)
  const filtre = `<defs><filter id="lueur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="${flou}" result="flou"/><feMerge><feMergeNode in="flou"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vb} ${vb}" width="${taille}" height="${taille}">${filtre}${fond ?? ''}<g filter="url(#lueur)">${dessus.join('')}${groupes}</g></svg>`
  cacheSvg.set(cle, svg)
  return svg
}

const robotSvg = (h: Humeur): string => svgAnime(`robot:${h}`, t => image(h, t), 64, 180)
const microSvg = (actif: boolean): string => svgAnime(`micro:${actif}`, t => microFormes(actif, t), VB_BOUTON, 112)
const hautParleurSvg = (actif: boolean, parle: boolean): string =>
  svgAnime(`hp:${actif}:${parle}`, t => hautParleurFormes(actif, parle, t), VB_BOUTON, 112)

// ─── Dans le terminal : la même géométrie en quarts de bloc (2×2 pixels par case) ───
// Chaque case prend ses deux couleurs dominantes : deux fois plus de détail en largeur
// que les demi-blocs, et des bords nets au lieu d'un dégradé boueux.

const COLS = 36
const LIGNES = 18
const BOUTON_COLS = 18
const BOUTON_LIGNES = 9
const PAR_DEFAUT = 0x01000000
const SUR = 3 // 3×3 échantillons par pixel : des bords lissés

function dedans(f: Forme, x: number, y: number): boolean {
  switch (f.k) {
    case 'rect': {
      if (x < f.x || x > f.x + f.w || y < f.y || y > f.y + f.h) return false
      const r = Math.min(f.r ?? 0, f.w / 2, f.h / 2)
      if (r <= 0) return true
      const cx = Math.min(Math.max(x, f.x + r), f.x + f.w - r)
      const cy = Math.min(Math.max(y, f.y + r), f.y + f.h - r)
      return (x - cx) ** 2 + (y - cy) ** 2 <= r * r
    }
    case 'cercle': return (x - f.x) ** 2 + (y - f.y) ** 2 <= f.r * f.r
    case 'ellipse': return ((x - f.x) / f.rx) ** 2 + ((y - f.y) / f.ry) ** 2 <= 1
    case 'trait': {
      const dx = f.x2 - f.x1
      const dy = f.y2 - f.y1
      const n = dx * dx + dy * dy
      const k = n === 0 ? 0 : Math.max(0, Math.min(1, ((x - f.x1) * dx + (y - f.y1) * dy) / n))
      const ex = f.x1 + k * dx - x
      const ey = f.y1 + k * dy - y
      return ex * ex + ey * ey <= (Math.max(f.l, 0.9) / 2) ** 2
    }
    case 'poly': {
      let interieur = false
      for (let i = 0, j = f.p.length - 1; i < f.p.length; j = i++) {
        const [xi, yi] = f.p[i] ?? [0, 0]
        const [xj, yj] = f.p[j] ?? [0, 0]
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) interieur = !interieur
      }
      return interieur
    }
    case 'arc': {
      const dx = x - f.x
      const dy = y - f.y
      if (Math.abs(Math.hypot(dx, dy) - f.r) > Math.max(f.l, 0.9) / 2) return false
      const etendue = (((f.a1 - f.a0) % 360) + 360) % 360 || 360
      if (etendue >= 360) return true
      const angle = (Math.atan2(dx, -dy) * 180) / Math.PI
      return (((angle - f.a0) % 360) + 360) % 360 <= etendue
    }
  }
}

type Peinte = { f: Forme; r: number; g: number; b: number; a: number; x0: number; y0: number; x1: number; y1: number }

function preparer(f: Forme): Peinte {
  const r = parseInt(f.c.slice(1, 3), 16)
  const g = parseInt(f.c.slice(3, 5), 16)
  const b = parseInt(f.c.slice(5, 7), 16)
  const a = f.c.length === 9 ? parseInt(f.c.slice(7, 9), 16) / 255 : 1
  const boite = ((): [number, number, number, number] => {
    switch (f.k) {
      case 'rect': return [f.x, f.y, f.x + f.w, f.y + f.h]
      case 'cercle': return [f.x - f.r, f.y - f.r, f.x + f.r, f.y + f.r]
      case 'ellipse': return [f.x - f.rx, f.y - f.ry, f.x + f.rx, f.y + f.ry]
      case 'trait': {
        const m = Math.max(f.l, 0.9) / 2
        return [Math.min(f.x1, f.x2) - m, Math.min(f.y1, f.y2) - m, Math.max(f.x1, f.x2) + m, Math.max(f.y1, f.y2) + m]
      }
      case 'poly': {
        const xs = f.p.map(p => p[0])
        const ys = f.p.map(p => p[1])
        return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
      }
      case 'arc': {
        const m = f.r + Math.max(f.l, 0.9) / 2
        return [f.x - m, f.y - m, f.x + m, f.y + m]
      }
    }
  })()
  return { f, r, g, b, a, x0: boite[0], y0: boite[1], x1: boite[2], y1: boite[3] }
}

// Couleur d'un point : les formes peintes l'une sur l'autre, avec leur transparence.
// undefined : hors du fond, laissé à la couleur du terminal.
function echantillon(formes: Peinte[], x: number, y: number): [number, number, number] | undefined {
  let c: [number, number, number] | undefined
  for (const p of formes) {
    if (x < p.x0 || x > p.x1 || y < p.y0 || y > p.y1 || !dedans(p.f, x, y)) continue
    if (!c || p.a >= 1) c = [p.r, p.g, p.b]
    else c = [c[0] + (p.r - c[0]) * p.a, c[1] + (p.g - c[1]) * p.a, c[2] + (p.b - c[2]) * p.a]
  }
  return c
}

// Un pixel : la moyenne de ses échantillons, ou undefined s'il est surtout hors du dessin.
function pixel(formes: Peinte[], x: number, y: number, w: number, h: number): [number, number, number] | undefined {
  let r = 0, g = 0, b = 0, n = 0
  for (let i = 0; i < SUR; i++) {
    for (let j = 0; j < SUR; j++) {
      const c = echantillon(formes, x + ((i + 0.5) / SUR) * w, y + ((j + 0.5) / SUR) * h)
      if (!c) continue
      r += c[0]; g += c[1]; b += c[2]; n++
    }
  }
  return n * 2 < SUR * SUR ? undefined : [r / n, g / n, b / n]
}

// masque des quarts allumés (haut-gauche 1, haut-droit 2, bas-gauche 4, bas-droit 8) → caractère
const QUARTS = [
  0x20, 0x2598, 0x259d, 0x2580, 0x2596, 0x258c, 0x259e, 0x259b,
  0x2597, 0x259a, 0x2590, 0x259c, 0x2584, 0x2599, 0x259f, 0x2588,
]

function couleur(px: [number, number, number][]): number {
  let r = 0, g = 0, b = 0
  for (const c of px) { r += c[0]; g += c[1]; b += c[2] }
  // arrondi à 4 près : moins de teintes différentes pour la palette du terminal
  const q = (v: number) => Math.min(255, Math.round(v / px.length / 4) * 4)
  return (q(r) << 16) | (q(g) << 8) | q(b)
}

const ecart = (a: [number, number, number], b: [number, number, number]) =>
  (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2

function caseQuarts(q: ([number, number, number] | undefined)[]): [number, number, number] {
  const peints = q.flatMap(c => (c ? [c] : []))
  if (peints.length === 0) return [0x20, PAR_DEFAUT, PAR_DEFAUT]
  if (peints.length < 4) {
    // un bord du dessin : les quarts peints sur le fond du terminal
    const masque = q.reduce((m, c, i) => (c ? m | (1 << i) : m), 0)
    return [QUARTS[masque]!, couleur(peints), PAR_DEFAUT]
  }
  // les deux couleurs les plus éloignées, puis chaque quart à la plus proche
  let a = 0, b = 1, max = -1
  for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) {
    const d = ecart(peints[i]!, peints[j]!)
    if (d > max) { max = d; a = i; b = j }
  }
  if (max < 18 * 18) return [0x2588, couleur(peints), couleur(peints)]
  const ca = peints[a]!, cb = peints[b]!
  let masque = 0
  const avant: [number, number, number][] = []
  const arriere: [number, number, number][] = []
  peints.forEach((c, i) => {
    if (ecart(c, ca) <= ecart(c, cb)) { masque |= 1 << i; avant.push(c) } else arriere.push(c)
  })
  return [QUARTS[masque]!, couleur(avant), couleur(arriere)]
}

function motsQuarts(formes: Forme[], vb: number, cols: number, lignes: number): Uint32Array {
  const peintes = formes.map(preparer)
  const w = vb / (cols * 2)
  const h = vb / (lignes * 2)
  const mots = new Uint32Array(cols * lignes * 3)
  for (let row = 0; row < lignes; row++) {
    for (let col = 0; col < cols; col++) {
      const q = [
        pixel(peintes, col * 2 * w, row * 2 * h, w, h),
        pixel(peintes, (col * 2 + 1) * w, row * 2 * h, w, h),
        pixel(peintes, col * 2 * w, (row * 2 + 1) * h, w, h),
        pixel(peintes, (col * 2 + 1) * w, (row * 2 + 1) * h, w, h),
      ]
      mots.set(caseQuarts(q), (row * cols + col) * 3)
    }
  }
  return mots
}

const casesQuarts = (formes: Forme[], vb: number, cols: number, lignes: number): string =>
  (new Uint8Array(motsQuarts(formes, vb, cols, lignes).buffer) as Uint8Array & { toBase64: () => string }).toBase64()

// Les mêmes cases en lignes de morceaux [texte, couleur, fond] pour le micro (un Client,
// qui dessine en Text) : les cases voisines de mêmes couleurs se regroupent.
const hex = (c: number): string | null => (c === PAR_DEFAUT ? null : `#${c.toString(16).padStart(6, '0')}`)
// Bureau : police monospace mais interligne plus haut que les caractères, donc un fond
// laisse des bandes entre les lignes ; on ne garde que le trait (la plus claire des deux couleurs).
const clarte = (c: number) => ((c >> 16) & 255) * 0.3 + ((c >> 8) & 255) * 0.59 + (c & 255) * 0.11
function morceaux(mots: Uint32Array, cols: number, lignes: number, bureau = false): Morceau[][] {
  const sortie: Morceau[][] = []
  for (let row = 0; row < lignes; row++) {
    const ligne: Morceau[] = []
    for (let col = 0; col < cols; col++) {
      const k = (row * cols + col) * 3
      let code = mots[k]!
      let trait = mots[k + 1]!
      const arriere = mots[k + 2]!
      if (bureau && arriere !== PAR_DEFAUT && code !== 0x2588) {
        // deux couleurs dans la case : le fond plus clair que le trait → on dessine ses quarts à lui
        if (clarte(arriere) > clarte(trait)) {
          const i = QUARTS.indexOf(code)
          code = QUARTS[15 - i]!
          trait = arriere
        }
      }
      const car = String.fromCharCode(code)
      const c = code === 0x20 ? null : hex(trait)
      const fond = bureau ? null : hex(arriere)
      const dernier = ligne[ligne.length - 1]
      if (dernier && dernier[1] === c && dernier[2] === fond) dernier[0] += car
      else ligne.push([car, c, fond])
    }
    sortie.push(ligne)
  }
  return sortie
}

const cacheCases = new Map<string, string>()
function enCache(cle: string, faire: () => string): string {
  const deja = cacheCases.get(cle)
  if (deja) return deja
  const cases = faire()
  cacheCases.set(cle, cases)
  return cases
}

// Le terminal reçoit le robot sans halos : ils y brouillent les traits au lieu de les faire briller.
const robotCases = (h: Humeur, t: number): string =>
  enCache(`robot:${h}:${t}`, () => casesQuarts(image(h, t, false), 64, COLS, LIGNES))
// Les images du micro pour le Client : une au repos, toute l'animation pendant l'écoute.
// Sur le bureau, sans le carré de fond ni le halo (les deux premières formes).
const sansFond = (f: Forme[], bureau: boolean) => (bureau ? f.slice(2) : f)
const cacheMicro = new Map<string, Morceau[][][]>()
function microImages(actif: boolean, bureau = false): Morceau[][][] {
  const cle = `${actif}:${bureau}`
  const deja = cacheMicro.get(cle)
  if (deja) return deja
  const images = Array.from({ length: actif ? NB_IMAGES : 1 }, (_, t) =>
    morceaux(motsQuarts(sansFond(microFormes(actif, t), bureau), VB_BOUTON, BOUTON_COLS, BOUTON_LIGNES), BOUTON_COLS, BOUTON_LIGNES, bureau))
  cacheMicro.set(cle, images)
  return images
}
// Les images du haut-parleur pour le Client : fixe, ou toute l'animation pendant qu'il parle.
const cacheHp = new Map<string, Morceau[][][]>()
function hautParleurImages(actif: boolean, parle: boolean, bureau = false): Morceau[][][] {
  const cle = `${actif}:${parle}:${bureau}`
  const deja = cacheHp.get(cle)
  if (deja) return deja
  const images = Array.from({ length: parle ? NB_IMAGES : 1 }, (_, t) =>
    morceaux(motsQuarts(sansFond(hautParleurFormes(actif, parle, t), bureau), VB_BOUTON, BOUTON_COLS, BOUTON_LIGNES), BOUTON_COLS, BOUTON_LIGNES, bureau))
  cacheHp.set(cle, images)
  return images
}
const hautParleurCases = (actif: boolean, parle: boolean, t: number): string =>
  enCache(`hp:${actif}:${parle}:${parle ? t : 0}`, () =>
    casesQuarts(hautParleurFormes(actif, parle, t), VB_BOUTON, BOUTON_COLS, BOUTON_LIGNES))

// ───────────────────────── Les actions, en français simple ─────────────────────────

function nomLisible(chemin: unknown): string {
  if (typeof chemin !== 'string' || chemin === '') return 'un fichier'
  const nom = chemin.split('/').filter(Boolean).pop() ?? chemin
  return `« ${nom} »`
}

function court(texte: unknown, max = 40): string {
  const s = typeof texte === 'string' ? texte.trim().replace(/\s+/g, ' ') : ''
  return s.length > max ? s.slice(0, max - 1) + '…' : s
}

function domaine(url: unknown): string {
  try {
    return new URL(String(url)).hostname
  } catch {
    return 'une page web'
  }
}

// « mcp__voix__listen » → 'listen' (tolère un serveur nommé autrement mais contenant « voix » ou « voice »)
function outilVoix(outil: string): string | undefined {
  const [prefixe, serveur, action] = outil.split('__')
  if (prefixe !== 'mcp' || !serveur || !/voix|voice/i.test(serveur)) return undefined
  return action
}

type Decrit = { icone: string; texte: string; humeur?: Humeur }

function decrire(outil: string, e: Record<string, unknown>): Decrit {
  switch (outil) {
    case 'Read':
      return { icone: '📖', texte: `Je lis ${nomLisible(e.file_path)}`, humeur: 'lit' }
    case 'Write':
      return { icone: '✏️', texte: `Je crée ${nomLisible(e.file_path)}`, humeur: 'ecrit' }
    case 'Edit':
    case 'MultiEdit':
      return { icone: '✏️', texte: `Je modifie ${nomLisible(e.file_path)}`, humeur: 'ecrit' }
    case 'NotebookEdit':
      return { icone: '✏️', texte: `Je modifie le carnet ${nomLisible(e.notebook_path)}`, humeur: 'ecrit' }
    case 'Grep':
      return { icone: '🔭', texte: `Je cherche « ${court(e.pattern, 30)} » dans les fichiers`, humeur: 'cherche' }
    case 'Glob':
      return { icone: '🔭', texte: `Je cherche des fichiers (${court(e.pattern, 30)})`, humeur: 'cherche' }
    case 'WebSearch':
      return { icone: '🔭', texte: `Je cherche sur le web « ${court(e.query, 30)} »`, humeur: 'cherche' }
    case 'WebFetch':
      return { icone: '🌐', texte: `Je lis une page de ${domaine(e.url)}`, humeur: 'lit' }
    case 'Bash': {
      const commande = typeof e.command === 'string' ? e.command.trim() : ''
      const premier = commande.split(/\s+/)[0] ?? ''
      const h: Humeur = /^(grep|rg|find|fd|locate|which)$/.test(premier)
        ? 'cherche'
        : /^(cat|head|tail|less|sed|ls|tree|wc|jq|stat)$/.test(premier)
          ? 'lit'
          : 'ecrit'
      const quoi = court(e.description, 44) || court(commande, 44)
      return { icone: '⚙️', texte: `Je lance une commande : ${quoi}`, humeur: h }
    }
    case 'Agent':
    case 'Task':
      return { icone: '🤝', texte: `Je confie une tâche à un assistant : ${court(e.description, 30)}` }
    case 'TodoWrite':
      return { icone: '📝', texte: 'Je mets à jour ma liste de tâches', humeur: 'ecrit' }
    case 'AskUserQuestion':
      return { icone: '❓', texte: 'Je te pose une question' }
    case 'Skill':
      return { icone: '🧰', texte: `J'ouvre le mode d'emploi « ${court(e.skill, 30)} »`, humeur: 'lit' }
    case 'ToolSearch':
      return { icone: '🧰', texte: 'Je prépare mes outils', humeur: 'cherche' }
    case 'Artifact':
      return { icone: '🖼️', texte: 'Je prépare une page à partager', humeur: 'ecrit' }
    default: {
      const voix = outilVoix(outil)
      if (voix === 'listen')
        return { icone: '🎤', texte: "Je t'écoute au micro", humeur: 'ecoute' }
      if (voix === 'speak')
        return { icone: '🔊', texte: `Je parle : « ${court(e.text, 34)} »`, humeur: 'parle' }
      if (outil.startsWith('mcp__')) {
        const morceaux = outil.split('__')
        const service = (morceaux[1] ?? '').replace(/^claude_ai_/, '').replace(/_/g, ' ')
        const action = (morceaux[2] ?? '').replace(/[_-]/g, ' ')
        return { icone: '🔌', texte: `J'utilise ${service} : ${action}` }
      }
      return { icone: '🔧', texte: `J'utilise l'outil ${outil}` }
    }
  }
}

function heure(ms: number): string {
  const d = new Date(ms)
  const deux = (n: number) => String(n).padStart(2, '0')
  return `${deux(d.getHours())}:${deux(d.getMinutes())}`
}

const LEGENDES: Record<Humeur, string> = {
  dort: 'En veille · je me repose',
  lit: 'Analyse : je lis attentivement',
  ecrit: "Écriture en cours…",
  cherche: 'Balayage : je cherche',
  joie: "Mission accomplie : j'ai terminé !",
  ecoute: "Je t'écoute…",
  parle: 'Je te réponds…',
}

function texteMcp(r: { content: readonly unknown[] }): string {
  return r.content
    .map(b => (b && typeof b === 'object' && 'text' in b && typeof b.text === 'string' ? b.text : ''))
    .join(' ')
    .trim()
}

// Une réponse écrite rendue lisible à l'oral : sans code, sans markdown, pas trop longue.
function pourLOral(texte: string, max = 700): string {
  const s = texte
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*[#>|-]+\s*/gm, '')
    .replace(/[*_~]+/g, '')
    .replace(/https?:\/\/\S+/g, 'un lien')
    .replace(/\s+/g, ' ')
    .trim()
  if (s.length <= max) return s
  const coupe = s.slice(0, max)
  const fin = Math.max(coupe.lastIndexOf('. '), coupe.lastIndexOf('! '), coupe.lastIndexOf('? '))
  return fin > max / 3 ? coupe.slice(0, fin + 1) : coupe + '…'
}

// ───────────────────────────────────── Les hooks ─────────────────────────────────────

// État du module (repart à zéro à chaque rechargement, ce qui est voulu).
let image0 = 0
// surfaces où le micro en Client a échoué (repli sur le Svg et un bouton)
const clientEnPanne = new Set<string>()
let finJoie: { cancel: () => void } | undefined
let enEcoute = false
// Claude a déjà parlé lui-même (outil speak) pendant ce tour : ne pas relire sa réponse.
let aParleCeTour = false
// Fred vient de dicter sa demande au micro : on lui répondra à voix haute, haut-parleur activé ou non.
let dicteeEnAttente = false

let compteur = 0
async function noter($: EngineInterface, icone: string, texte: string): Promise<void> {
  const maintenant = await $.clock.now()
  const quand = heure(maintenant)
  const id = `voix-${maintenant}-${compteur++}`
  await update($, actions, liste => [...liste, { id, icone, texte, heure: quand }].slice(-100))
}

// Le bouton « Parler à Claude » : écoute au micro (MCP voix), puis envoie ce qui a été dit.
async function parler($: EngineInterface): Promise<void> {
  if (enEcoute) return
  enEcoute = true
  try {
    finJoie?.cancel()
    const branche = await $.mcp.connect(SERVEUR_VOIX)
    if (!branche.isConnected) {
      await noter($, '⚠️', `Le micro n'est pas disponible (MCP « ${SERVEUR_VOIX} » non connecté)`)
      return
    }
    await update($, humeur, () => 'ecoute' as Humeur)
    await noter($, '🎤', "Je t'écoute… parle après le bip")
    const r = await $.mcp.call(branche.server, 'listen', {})
    const dit = texteMcp(r)
    if (r.isError) {
      await noter($, '⚠️', `Le micro a eu un souci : ${court(dit, 40)}`)
    } else if (dit === '' || dit.startsWith('(')) {
      await noter($, '🙉', "Je n'ai rien entendu")
    } else {
      await noter($, '🗣️', `Tu as dit : « ${court(dit, 50)} »`)
      dicteeEnAttente = true
      void $.prompt.submit({ text: dit, asUser: true })
    }
  } catch {
    await noter($, '⚠️', 'Le micro ne répond pas').catch(() => undefined)
  } finally {
    enEcoute = false
    await update($, humeur, h => (h === 'ecoute' ? 'dort' : h)).catch(() => undefined)
  }
}

async function lireAVoixHaute($: EngineInterface): Promise<void> {
  const messages = await $.session.messages()
  const derniere = [...messages].reverse().find(m => m.role === 'assistant' && m.text.trim() !== '')
  const texte = derniere ? pourLOral(derniere.text) : ''
  if (texte === '') return
  const branche = await $.mcp.connect(SERVEUR_VOIX)
  if (!branche.isConnected) return
  await update($, humeur, h => (h === 'joie' || h === 'dort' ? ('parle' as Humeur) : h))
  try {
    await $.mcp.call(branche.server, 'speak', { text: texte })
  } finally {
    await update($, humeur, h => (h === 'parle' ? 'dort' : h)).catch(() => undefined)
  }
}


// exposé pour les tests : la taille du SVG de chaque humeur
export const tailleSvg = (h: Humeur): number => robotSvg(h).length
export const pourApercu = { robotSvg, robotCases, microSvg, microImages, hautParleurSvg, hautParleurCases, hautParleurImages, image }

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'ce-que-fait-claude',
      description: 'Ouvrir le panneau « Ce que fait Claude »',
    })
    void $.ui.open({ id: PANE, title: TITRE, columns: 44 })

    // Anime le robot du terminal ; ailleurs le SVG s'anime tout seul.
    $.clock.every(250, async () => {
      image0 = (image0 + 1) % NB_IMAGES
      const etat = await read($, humeur)
      await $.ui.blit({ requestId: PANE, key: 'robot', cells: robotCases(etat, image0) })
    })

    return next(e)
  })

  on('command.run', { command: 'ce-que-fait-claude' }, async $ => {
    await $.ui.open({ id: PANE, title: TITRE, columns: 44 })
    return { text: 'Panneau « Ce que fait Claude » ouvert.' }
  })

  // Observe chaque outil sans rien y changer.
  on('tool.call', async ($, e, next) => {
    try {
      finJoie?.cancel()
      const d = decrire(e.tool, e as unknown as Record<string, unknown>)
      const action: Action = { id: e.tool_use_id, icone: d.icone, texte: d.texte, heure: heure(await $.clock.now()) }
      await update($, actions, liste => [...liste, action].slice(-100))
      if (d.humeur) await update($, humeur, () => d.humeur as Humeur)
    } catch {
      // le panneau ne doit jamais gêner le travail
    }
    const voix = outilVoix(e.tool)
    if (voix !== 'listen' && voix !== 'speak') return next(e)
    // Claude écoute ou parle lui-même : le robot le montre jusqu'à la fin de l'appel.
    if (voix === 'speak') {
      if (!(e as { agentId?: string }).agentId) aParleCeTour = true
      await update($, humeur, () => 'parle' as Humeur).catch(() => undefined)
    }
    try {
      return await next(e)
    } finally {
      await update($, humeur, h => (h === 'ecoute' || h === 'parle' ? 'dort' : h)).catch(() => undefined)
    }
  })

  on('turn.complete', async ($, e, next) => {
    const fini = await next(e)
    try {
      if (!(e as { agentId?: string }).agentId) {
        if (e.reason === 'answer') {
          await update($, humeur, () => 'joie' as Humeur)
          const quand = heure(await $.clock.now())
          await update($, actions, liste =>
            [...liste, { id: e.turnId, icone: '🎉', texte: "J'ai terminé", heure: quand }].slice(-100),
          )
          finJoie?.cancel()
          finJoie = $.clock.after(6000, () => void update($, humeur, x => (x === 'joie' ? 'dort' : x)))
          if (!aParleCeTour && (dicteeEnAttente || (await read($, voixLue)))) void lireAVoixHaute($).catch(() => undefined)
          dicteeEnAttente = false
        } else {
          await update($, humeur, () => 'dort' as Humeur)
        }
        aParleCeTour = false
      }
    } catch {
      // idem : observer seulement
    }
    return fini
  })

  // Le micro (Client) a été cliqué, ou la barre espace pressée pendant qu'il a le clavier.
  on('ui.message', async ($, e, next) => {
    const d = e.data as { action?: string } | null
    if (e.element === 'micro' && d && typeof d === 'object' && d.action === 'parler') void parler($)
    if (e.element === 'hp' && d && typeof d === 'object' && d.action === 'lire') await update($, voixLue, x => !x)
    return next(e)
  })

  // Si une surface ne sait pas dessiner le micro en Client, on revient au dessin + bouton.
  on('ui.fault', async ($, e, next) => {
    if (e.element === 'micro' || e.element === 'hp') clientEnPanne.add(e.surface)
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const etat = await read($, humeur)
    const liste = await read($, actions)
    const lue = await read($, voixLue)
    const ecoute = etat === 'ecoute'
    const parle = etat === 'parle'
    const place = Math.max(3, (e.viewport?.rows ?? 30) - 38)
    const appuiParler = () => void parler($)
    const appuiLire = () => void update($, voixLue, x => !x)
    const recentes = liste.slice(-place).reverse()
    const legendeMicro = ecoute ? "● J'ÉCOUTE…" : 'clic ou espace : parler'
    const microProps: MicroProps = { images: microImages(ecoute), actif: ecoute }
    const hpProps: MicroProps = { images: hautParleurImages(lue, parle), actif: parle, action: 'lire', touche: 'v' }
    const legendeHp = lue ? '🔊 VOIX ACTIVÉE' : '🔇 VOIX COUPÉE'
    const couleurHp = lue ? CYAN : undefined
    const altRobot = `Le robot : ${LEGENDES[etat]}`
    const accent = ACCENTS[etat] === VEILLE ? CYAN : ACCENTS[etat]

    if (e.surface === 'terminal') {
      const { Box, Text: T, Raster, Client } = $.ui.resolve(e)
      return (
        <Box flexDirection="column" gap={1}>
          <Box flexDirection="column" alignItems="center">
            <Raster key="robot" columns={COLS} rows={LIGNES} cells={robotCases(etat, image0)} />
            <T color={accent} bold>{LEGENDES[etat]}</T>
          </Box>
          <Box flexDirection="column" flexGrow={1}>
            {recentes.length === 0 && <T dimColor>Rien pour l'instant.</T>}
            {recentes.map(a => (
              <T wrap="truncate-end">
                <T dimColor>{a.heure}</T> {a.icone} {a.texte}
              </T>
            ))}
          </Box>
          <Box flexDirection="column" alignItems="center">
            <T color={CYAN} dimColor>{'─'.repeat(40)}</T>
            <Box flexDirection="row" gap={3}>
              <Box flexDirection="column" alignItems="center">
                <Client key="micro" module="./micro.tsx" props={microProps} width={BOUTON_COLS} height={BOUTON_LIGNES} />
                <T color={ecoute ? ACCENTS.ecoute : CYAN} bold={ecoute}>{legendeMicro}</T>
              </Box>
              <Box flexDirection="column" alignItems="center">
                <Client key="hp" module="./micro.tsx" props={hpProps} width={BOUTON_COLS} height={BOUTON_LIGNES} />
                <T color={couleurHp} dimColor={!lue} bold={lue}>{legendeHp}</T>
              </Box>
            </Box>
          </Box>
        </Box>
      )
    }

    // Bureau : micro et haut-parleur cliquables (Client) en police monospace et sans fond,
    // pour que les lignes ne soient ni coupées ni rayées ; un Svg ne prend aucun clic.
    // Mobile, éditeur, ou Client en panne : dessins vectoriels + boutons natifs.
    const table = $.ui.resolve(e)
    const { Box, Text, Svg, Button } = table
    const Client = e.surface === 'desktop' && 'Client' in table && !clientEnPanne.has(e.surface) ? table.Client : undefined
    const microBureau: MicroProps = { images: microImages(ecoute, true), actif: ecoute, mono: true }
    const hpBureau: MicroProps = { images: hautParleurImages(lue, parle, true), actif: parle, action: 'lire', touche: 'v', mono: true }
    return (
      <Box flexDirection="column" gap={1}>
        <Box flexDirection="column" alignItems="center">
          <Svg source={robotSvg(etat)} alt={altRobot} width={180} height={180} isInteractive />
          <Text color={accent} bold>{LEGENDES[etat]}</Text>
        </Box>
        <Box flexDirection="column" flexGrow={1}>
          {recentes.length === 0 && <Text dimColor>Rien pour l'instant.</Text>}
          {recentes.map(a => (
            <Text wrap="truncate-end">
              <Text dimColor>{a.heure}</Text> {a.icone} {a.texte}
            </Text>
          ))}
        </Box>
        <Box flexDirection="column" alignItems="center" gap={1}>
          <Box flexDirection="row" gap={4} justifyContent="center">
            {Client ? (
              <Box flexDirection="column" alignItems="center" gap={1}>
                <Client key="micro" module="./micro.tsx" props={microBureau} width={BOUTON_COLS} height={BOUTON_LIGNES} />
                <Text color={ecoute ? ACCENTS.ecoute : CYAN} bold>{ecoute ? "● J'ÉCOUTE…" : '🎤 MICRO PRÊT'}</Text>
              </Box>
            ) : (
              <Box flexDirection="column" alignItems="center" gap={1}>
                <Svg source={microSvg(ecoute)} alt={ecoute ? 'Micro : écoute en cours' : 'Micro : prêt'} width={112} height={112} isInteractive />
                <Button key="parler" hotkey="p" variant="primary" label={ecoute ? "● J'ÉCOUTE…" : '🎤 Parler'} onPress={appuiParler} />
              </Box>
            )}
            {Client ? (
              <Box flexDirection="column" alignItems="center" gap={1}>
                <Client key="hp" module="./micro.tsx" props={hpBureau} width={BOUTON_COLS} height={BOUTON_LIGNES} />
                <Text color={couleurHp} dimColor={!lue} bold={lue}>{legendeHp}</Text>
              </Box>
            ) : (
              <Box flexDirection="column" alignItems="center" gap={1}>
                <Svg source={hautParleurSvg(lue, parle)} alt={lue ? 'Haut-parleur : réponses lues' : 'Haut-parleur : coupé'} width={112} height={112} isInteractive />
                <Button key="lire" hotkey="v" variant="secondary" label={legendeHp} onPress={appuiLire} />
              </Box>
            )}
          </Box>
          <Text dimColor size="footnote">Clique le micro et parle ; 1,5 s de silence et c'est envoyé. Clique le haut-parleur pour la voix.</Text>
        </Box>
      </Box>
    )
  })
}
