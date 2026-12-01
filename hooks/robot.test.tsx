import { expect, test } from 'claude-code/testing'

import { pourApercu, tailleSvg } from './register'

const PANE = {
  plugin: 'robot-activite',
  component: 'Pane',
  requestId: 'robot-activite',
  props: {
    title: 'Ce que fait Claude',
    isFocused: false,
    bodyColumns: 44,
    placement: 'dock',
    scroll: { offset: 0, bodyRows: 30 },
    view: {},
  },
} as const

test('une lecture s’affiche en français, le robot lit, et l’outil tourne normalement', async ($, on) => {
  on('command.register', () => ({ value: { command: 'ce-que-fait-claude' } }))
  on('ui.open', () => ({ value: { isPlaced: true } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('tool.call', () => ({ result: { ok: 'contenu' } }))
  on('clock.every', () => ({ value: undefined }))
  on('ui.blit', () => ({ value: {} }))
  on('clock.now', () => ({ value: 1763380800000 }))

  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })
  const r = await $.tool.call({ tool: 'Read', file_path: '/home/x/devis-ondine.pdf' })
  expect(JSON.stringify(r)).toContain('contenu')

  for (const surface of ['terminal', 'desktop', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    const ligne = await ui.find({ type: 'Text', text: /devis/ })
    expect(ligne?.text).toContain('📖 Je lis « devis-ondine.pdf »')
    expect((await ui.find({ type: 'Text', text: /attentivement/ }))?.text).toBe('Analyse : je lis attentivement')
    await ui.unmount()
  }
})

test('le bouton « Parler à Claude » écoute au micro puis envoie ce qui a été dit', async ($, on) => {
  const appels: string[] = []
  const envoyes: string[] = []
  on('clock.now', () => ({ value: 1763380800000 }))
  on('mcp.connect', () => ({ value: { isConnected: true, server: 'voix' } }))
  on('mcp.call', (_, e) => {
    appels.push(e.tool)
    return { value: { content: [{ type: 'text', text: 'Quelle heure est-il ?' }], isError: false } }
  })
  on('prompt.submit', (_, e) => {
    envoyes.push(e.text)
    return { text: e.text }
  })

  // le micro est un Client (terminal et bureau) ; le haut-parleur reste dessiné à part
  const t = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await t.find({ type: 'Client' }))?.props.key).toBe('micro')
  expect(await t.find({ type: 'Raster', key: 'dessin-hp' })).toBeTruthy()
  expect((await t.find({ type: 'Text', text: /espace : parler/ }))?.text).toContain('clic ou espace')
  await t.unmount()
  const d = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await d.find({ type: 'Client' }))?.props.key).toBe('micro')
  expect((await d.findAll({ type: 'Svg' })).length).toBe(2) // le robot, le haut-parleur
  await d.unmount()
  // pas de Client sur mobile : le micro y reste un dessin et un bouton
  const m = await $.ui.mount({ ...PANE, surface: 'mobile' })
  expect(await m.find({ key: 'parler' })).toBeTruthy()
  await m.unmount()

  for (const surface of ['terminal', 'desktop'] as const) {
    envoyes.length = 0
    appels.length = 0
    const ui = await $.ui.mount({ ...PANE, surface })
    // un clic sur le dessin du micro
    await ui.pointer({ type: 'down', x: 8, y: 4, button: 'left', in: 'micro' })
    for (let i = 0; i < 50 && envoyes.length === 0; i++) await ui.find({ type: 'Client' })
    expect(appels).toContain('listen')
    expect(envoyes).toEqual(['Quelle heure est-il ?'])
    expect((await ui.find({ type: 'Text', text: /Tu as dit/ }))?.text).toContain('Quelle heure est-il ?')
    // puis la barre espace relance l'écoute
    await ui.key({ key: ' ', in: 'micro' })
    for (let i = 0; i < 50 && envoyes.length < 2; i++) await ui.find({ type: 'Client' })
    expect(envoyes.length).toBe(2)
    await ui.unmount()
  }
})

test('quand Claude écoute au micro, le robot met son casque', async ($, on) => {
  let pendant = ''
  on('clock.now', () => ({ value: 1763380800000 }))
  on('tool.call', async () => {
    const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
    pendant = (await ui.find({ type: 'Text', text: /écoute/ }))?.text ?? ''
    await ui.unmount()
    return { result: 'bonjour' }
  })

  // le serveur voix n'est pas dans les types générés quand il n'était pas connecté
  await $.tool.call({ tool: 'mcp__voix__listen' } as never)
  expect(pendant).toBe("Je t'écoute…")
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ type: 'Text', text: /repose/ }))?.text).toContain('je me repose')
  await ui.unmount()
})

test('quand Claude parle (speak), le robot montre sa voix puis se rendort', async ($, on) => {
  let pendant = ''
  on('clock.now', () => ({ value: 1763380800000 }))
  on('tool.call', async () => {
    const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
    pendant = (await ui.find({ type: 'Text', text: /réponds/ }))?.text ?? ''
    await ui.unmount()
    return { result: 'lu' }
  })
  await $.tool.call({ tool: 'mcp__voix__speak', text: 'Bonjour Fred' } as never)
  expect(pendant).toBe('Je te réponds…')
  const ui = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await ui.find({ type: 'Text', text: /Je parle/ }))?.text).toContain('Bonjour Fred')
  await ui.unmount()
})

test('chaque SVG tient dans la limite des surfaces', async () => {
  for (const h of ['dort', 'lit', 'ecrit', 'cherche', 'joie', 'ecoute', 'parle'] as const) {
    expect(tailleSvg(h) < 120000).toBe(true)
  }
  for (const s of [pourApercu.microSvg(true), pourApercu.hautParleurSvg(true, true)]) expect(s.length < 120000).toBe(true)
})

test('le haut-parleur active et coupe la lecture des réponses', async ($, on) => {
  on('clock.now', () => ({ value: 1763380800000 }))
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await ui.find({ key: 'lire' }))?.text).toContain('NON')
  await ui.press({ key: 'lire' })
  for (let i = 0; i < 20; i++) if ((await ui.find({ key: 'lire' }))?.text?.includes('OUI')) break
  expect((await ui.find({ key: 'lire' }))?.text).toContain('OUI')
  await ui.unmount()
})

test('les images du micro tiennent dans les props d’un Client', async () => {
  const n = JSON.stringify(pourApercu.microImages(true)).length
  console.log('TAILLE micro', n)
  expect(n < 90000).toBe(true)
})
