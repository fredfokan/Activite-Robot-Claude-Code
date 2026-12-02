import { expect, test } from 'claude-code/testing'

import { pourApercu, tailleSvg } from './register'

const PANE = {
  plugin: 'activite-et-voix',
  component: 'Pane',
  requestId: 'activite-et-voix',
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

  // le micro et le haut-parleur sont des Client dans le terminal
  const t = await $.ui.mount({ ...PANE, surface: 'terminal' })
  expect((await t.findAll({ type: 'Client' })).map(c => c.props.key)).toEqual(['micro', 'hp'])
  expect((await t.find({ type: 'Text', text: /espace : parler/ }))?.text).toContain('clic ou espace')
  await t.unmount()
  // ailleurs (bureau, mobile) : dessins vectoriels + boutons natifs, pas de Client
  // (sur le bureau, les caractères en police proportionnelle rendaient mal)
  for (const surface of ['desktop', 'mobile'] as const) {
    const d = await $.ui.mount({ ...PANE, surface })
    expect((await d.findAll({ type: 'Client' })).length).toBe(0)
    expect((await d.findAll({ type: 'Svg' })).length).toBe(3)
    expect(await d.find({ key: 'parler' })).toBeTruthy()
    expect(await d.find({ key: 'lire' })).toBeTruthy()
    await d.unmount()
  }
  // sur le bureau, le bouton sous le micro lance l'écoute
  const d = await $.ui.mount({ ...PANE, surface: 'desktop' })
  await d.press({ key: 'parler' })
  for (let i = 0; i < 50 && envoyes.length === 0; i++) await d.find({ key: 'parler' })
  expect(envoyes).toEqual(['Quelle heure est-il ?'])
  await d.unmount()

  for (const surface of ['terminal'] as const) {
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
    // la barre espace lance aussi l'écoute quand c'est le haut-parleur qui a le clavier
    await ui.key({ key: ' ', in: 'hp' })
    for (let i = 0; i < 50 && envoyes.length < 3; i++) await ui.find({ type: 'Client' })
    expect(envoyes.length).toBe(3)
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

test('un clic sur le haut-parleur active et coupe la voix, la légende le dit', async ($, on) => {
  on('clock.now', () => ({ value: 1763380800000 }))
  const d = await $.ui.mount({ ...PANE, surface: 'desktop' })
  expect((await d.find({ key: 'lire' }))?.props.label).toContain('COUPÉE')
  await d.press({ key: 'lire' })
  for (let i = 0; i < 20 && !String((await d.find({ key: 'lire' }))?.props.label).includes('ACTIVÉE'); i++);
  expect((await d.find({ key: 'lire' }))?.props.label).toContain('ACTIVÉE')
  await d.press({ key: 'lire' })
  await d.unmount()
  for (const surface of ['terminal'] as const) {
    const ui = await $.ui.mount({ ...PANE, surface })
    const legende = async () => (await ui.find({ type: 'Text', text: /VOIX/ }))?.text ?? ''
    expect(await legende()).toContain('COUPÉE')
    await ui.pointer({ type: 'down', x: 8, y: 4, button: 'left', in: 'hp' })
    for (let i = 0; i < 20 && !(await legende()).includes('ACTIVÉE'); i++);
    expect(await legende()).toContain('ACTIVÉE')
    // Entrée (ou v) sur le haut-parleur le recoupe ; la barre espace, elle, ne touche pas à la voix
    await ui.key({ key: 'return', in: 'hp' })
    for (let i = 0; i < 20 && !(await legende()).includes('COUPÉE'); i++);
    expect(await legende()).toContain('COUPÉE')
    await ui.unmount()
  }
})

test('après une phrase dictée au micro, la réponse est lue même voix coupée', async ($, on) => {
  const dits: string[] = []
  on('clock.now', () => ({ value: 1763380800000 }))
  on('mcp.connect', () => ({ value: { isConnected: true, server: 'voix' } }))
  on('mcp.call', (_, e) => {
    if (e.tool === 'speak') dits.push(String((e.args as { text?: string } | undefined)?.text ?? ''))
    return { value: { content: [{ type: 'text', text: 'Salut' }], isError: false } }
  })
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('turn.complete', () => ({ text: 'Bonjour Fred !' }))
  on('session.messages', () => ({ value: [{ role: 'assistant', text: 'Bonjour Fred !', toolUses: [] }] }) as never)
  const ui = await $.ui.mount({ ...PANE, surface: 'terminal' })
  await ui.pointer({ type: 'down', x: 8, y: 4, button: 'left', in: 'micro' })
  for (let i = 0; i < 50 && !(await ui.find({ type: 'Text', text: /Tu as dit/ })); i++);
  await $.turn.complete({ reason: 'answer', turnId: 't1', answer: 'Bonjour Fred !', durationMs: 1000, isAborted: false } as never)
  for (let i = 0; i < 50 && dits.length === 0; i++) await ui.find({ type: 'Client' })
  expect(dits).toEqual(['Bonjour Fred !'])
  await ui.unmount()
})

test('les images du haut-parleur tiennent dans les props d’un Client', async () => {
  expect(JSON.stringify(pourApercu.hautParleurImages(true, true)).length < 90000).toBe(true)
})

test('les images du micro tiennent dans les props d’un Client', async () => {
  const n = JSON.stringify(pourApercu.microImages(true)).length
  expect(n < 90000).toBe(true)
})
