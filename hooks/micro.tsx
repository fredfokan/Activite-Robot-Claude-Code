// Le micro dessiné, et c'est lui qu'on presse : un clic dessus lance l'écoute,
// puis la barre espace la relance (le micro garde le clavier jusqu'à Échap ou
// un clic ailleurs). Le dessin arrive tout fait du module des hooks : des lignes
// de morceaux [texte, couleur, fond] en quarts de bloc, une image par instant.
import type { ClientModule } from 'claude-code'

// [texte, couleur du trait, couleur du fond] ; null = couleur par défaut de la surface
export type Morceau = [string, string | null, string | null]
export type MicroProps = { images: Morceau[][][]; actif: boolean }
type Etat = { i: number }

// les dernières props de chaque instance, pour la minuterie (qui survit aux redessins)
const dernieres = new WeakMap<object, MicroProps>()

const Micro: ClientModule<MicroProps, Etat> = (props, surface) => {
  const { Box, Text } = surface.elements
  dernieres.set(surface, props)
  if (surface.state === undefined) {
    surface.setState({ i: 0 })
    // l'animation ne tourne que pendant l'écoute
    surface.every(250, () => {
      const p = dernieres.get(surface)
      if (p?.actif && p.images.length > 1) surface.setState({ i: ((surface.state?.i ?? 0) + 1) % p.images.length })
    })
    surface.onPointer(e => {
      if (e.type === 'down' && e.button !== 'right') surface.post({ action: 'parler' })
    })
    surface.onKey(e => {
      if (e.key === ' ' || e.key === 'space' || e.key === 'return' || e.key === 'p') surface.post({ action: 'parler' })
    })
  }
  const images = props.images
  const image = images[props.actif ? (surface.state?.i ?? 0) % images.length : 0] ?? []
  return (
    <Box flexDirection="column">
      {image.map(ligne => (
        <Text wrap="truncate-end">
          {ligne.map(([texte, c, fond]) => (
            <Text color={c ?? undefined} backgroundColor={fond ?? undefined}>
              {texte}
            </Text>
          ))}
        </Text>
      ))}
    </Box>
  )
}

export default Micro
