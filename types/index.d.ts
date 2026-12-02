export type Humeur = 'dort' | 'lit' | 'ecrit' | 'cherche' | 'joie' | 'ecoute' | 'parle'
export type Action = { id: string; icone: string; texte: string; heure: string }

declare module 'claude-code' {
  interface PluginState {
    'activite-et-voix': {
      humeur: Shaped<Humeur>
      actions: Shaped<Action[]>
      voixLue: Shaped<boolean>
    }
  }
}
