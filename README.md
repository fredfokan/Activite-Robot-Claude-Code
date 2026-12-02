# Ce que fait Claude — robot-activite

Un mod pour Claude Code qui ajoute à droite de la conversation un panneau **« Ce que fait Claude »** :
une IA holographique animée qui montre ce que fait Claude, la liste de ses actions en français simple,
et deux boutons voix pour **parler à Claude au micro** et **l'entendre répondre**.

![Le panneau dans le terminal : le robot a terminé, la liste des actions et les boutons micro et haut-parleur](docs/apercu.png)

*Capture réelle de Claude Code dans un terminal, après une demande « lis notes.md, cherche « prix », crée recap.md ».*

## Le robot

En haut du panneau, un visage d'androïde en hologramme cyan, entouré d'anneaux qui tournent et de coins
de viseur, sur fond bleu nuit. La couleur d'accent et l'animation disent ce que fait Claude :

| Humeur | Quand | À l'écran |
|---|---|---|
| **En veille** | Claude ne fait rien | bleu sombre, yeux fermés, petits « z » |
| **Analyse** | Claude lit un fichier ou une page | cyan, une ligne de balayage passe sur le visage |
| **Écriture** | Claude crée ou modifie un fichier | ambre, l'anneau intérieur se remplit comme une barre de progression |
| **Balayage radar** | Claude cherche (fichiers, web) | vert, un faisceau de radar tourne et des échos s'allument |
| **Mission accomplie** | Claude a fini sa réponse | or, sourire et ondes qui s'élargissent (6 s, puis veille) |
| **Écoute** | le micro t'écoute | violet doux, des ondes arrivent des deux côtés, les « oreilles » s'allument |
| **Parole** | Claude te parle à voix haute | égaliseur circulaire blanc, la bouche bouge |

### Sur le bureau, dans VS Code et sur mobile : SVG animé

Claude Desktop, l'extension VS Code et l'application mobile affichent le robot en **SVG vectoriel animé**
(180 px, 12 images en boucle sur 3 s, avec une lueur).

![Les sept humeurs du robot en SVG](docs/etats-svg.png)

### Dans le terminal : le même dessin en caractères

Le terminal n'affiche pas le SVG. Le mod redessine donc la même géométrie en **caractères « quarts de bloc »**
(`▖ ▗ ▘ ▝ ▚ ▞ ▙ ▟ █`…), 36 colonnes sur 18 lignes, chaque case découpée en 2×2 pixels et peinte avec ses deux
couleurs dominantes (couleurs 24 bits). L'animation tourne à quatre images par seconde.

![Les sept humeurs du robot en caractères, tels qu'ils s'affichent dans le terminal](docs/etats-terminal.png)

Le robot suit Claude en direct :

![Dans le terminal : le robot lit, écrit, puis a terminé](docs/terminal-en-action.png)

## La liste des actions

Sous le robot, chaque action de Claude s'affiche avec une icône et l'heure, en français simple :
`📖 Je lis « notes.md »`, `✏️ Je crée « recap.md »`, `🔭 Je cherche « prix » dans les fichiers`,
`🌐 Je lis une page de wikipedia.org`, `⚙️ Je lance une commande : …`, `🎉 J'ai terminé`…
Les actions de la voix y apparaissent aussi : `🎤 Je t'écoute… parle après le bip`,
`🗣️ Tu as dit : « … »`, `🙉 Je n'ai rien entendu`, `🔊 Je parle : « … »`.

## La voix : parler à Claude et l'entendre répondre

![Le micro et le haut-parleur dans leurs différents états, en SVG et en caractères](docs/voix.png)

En bas du panneau, deux dessins : un **micro de studio** et un **haut-parleur**.

### Le micro : dicter sa demande

1. Tu lances l'écoute (voir le tableau plus bas). Le micro passe au violet et ondule, le robot prend l'humeur **Écoute**.
2. Un **bip** : tu parles.
3. Après **1,5 s de silence** (réglage du serveur `voix`), un second bip plus grave clôt l'écoute. Ta phrase est transcrite et **envoyée à Claude
   comme si tu l'avais tapée**. Le micro se coupe tout seul.
4. Si personne ne parle (8 s avec le serveur de l'auteur), l'écoute s'arrête. Le panneau note `🙉 Je n'ai rien entendu` et **rien n'est envoyé**
   à Claude.

Quand ta demande a été **dictée au micro**, la réponse de Claude est **toujours lue à voix haute**, même si le haut-parleur
est coupé : on répond à l'oral à qui a parlé.

### Le haut-parleur : faire lire les réponses

Le haut-parleur active ou coupe la lecture des réponses :

- **🔊 VOIX ACTIVÉE** (ondes cyan) : à la fin de chaque réponse, Claude la lit à voix haute ;
- **🔇 VOIX COUPÉE** (croix rouge) : rien n'est lu, sauf après une demande dictée au micro.

La lecture enlève ce qui ne se dit pas : blocs de code, mise en forme markdown, liens (remplacés par « un lien »).
Elle s'arrête à environ 700 caractères, à la fin d'une phrase. Pendant la lecture, le robot passe en humeur **Parole**
et des ondes partent du haut-parleur.

Une réponse n'est **jamais lue deux fois**. Si Claude a déjà parlé lui-même pendant ce tour (outil `speak`),
le mod ne relit pas sa réponse.

### Les commandes

| | Terminal | Claude Desktop |
|---|---|---|
| Parler | **clic sur le micro**, puis **barre espace** à chaque nouvelle phrase | bouton **🎤 MICRO PRÊT** sous le dessin, touche **p**, ou **Entrée** (le bouton a le focus) |
| Pendant l'écoute | légende `● J'ÉCOUTE…` | le bouton affiche `● J'ÉCOUTE…` |
| Voix activée / coupée | **clic sur le haut-parleur**, ou touche **v** | bouton **🔊 VOIX ACTIVÉE / 🔇 VOIX COUPÉE**, ou touche **v** |

Dans le terminal, le dessin cliqué garde le clavier jusqu'à **Échap** ou un clic ailleurs, par exemple dans la zone
de saisie. La **barre espace parle toujours**, même si c'est le haut-parleur qu'on a cliqué en dernier ; **Entrée**
refait l'action du dessin cliqué.

Sur le bureau, les dessins sont des SVG, qui ne reçoivent pas de clic : on passe par les boutons dessous.
La barre espace n'y est pas disponible, car un panneau ne reçoit pas les touches du clavier ; on utilise **p**.

Le robot passe aussi en **Écoute** ou en **Parole** quand c'est Claude lui-même qui appelle les outils `listen` ou `speak`.

### Ce qu'il faut : un serveur MCP `voix`

Le mod ne fait ni enregistrement ni synthèse vocale lui-même. Il appelle un serveur MCP local nommé **`voix`**,
qui doit exposer deux outils :

| Outil | Rôle | Ce que le mod attend |
|---|---|---|
| `listen` | écouter au micro et transcrire | le texte dit, en clair. Une réponse qui commence par `(`, par exemple `(aucune parole détectée)`, veut dire « rien entendu ». Une enveloppe `{"result": "…"}` (FastMCP) est acceptée. |
| `speak` | lire un texte à voix haute | paramètre `text` ; le résultat est ignoré |

Exemple de déclaration (dans `~/.claude.json` ou avec `claude mcp add`) :

```json
"mcpServers": {
  "voix": {
    "type": "stdio",
    "command": "uv",
    "args": ["run", "--directory", "/chemin/vers/voix", "python", "server.py"]
  }
}
```

L'auteur utilise un serveur Python 100 % local : **Piper** pour la voix française, **Whisper** pour la transcription,
un bip au début et à la fin de l'écoute, un arrêt après 1,5 s de silence. N'importe quel serveur qui respecte
ce contrat convient.

Sans serveur `voix` connecté, le panneau et le robot marchent normalement. Un appui sur le micro note simplement
`⚠️ Le micro n'est pas disponible (MCP « voix » non connecté)` dans la liste des actions.

## Installation

Dans une session Claude Code, à l'invite du terminal :

```
/plugin install robot-activite --marketplace fredfokan/Activite-Robot-Claude-Code
```

Réponds `y` pour ajouter le catalogue, puis choisis la portée (Entrée pour « utilisateur »).

Depuis un shell :

```
claude plugin install robot-activite --marketplace fredfokan/Activite-Robot-Claude-Code
```

Dans l'application de bureau : clique sur **+** à côté de la zone de saisie, puis **Plugins**, **Add marketplace**
avec `fredfokan/Activite-Robot-Claude-Code`, puis **Add plugin**.

Mise à jour :

```
claude plugin marketplace update activite-robot-claude-code
claude plugin update robot-activite@activite-robot-claude-code
```

puis redémarre Claude Code.

## Utilisation

Le panneau s'ouvre tout seul quand la fenêtre est assez large (environ 144 colonnes dans le terminal).
Sinon, tape `/ce-que-fait-claude` pour l'ouvrir.

## Ce que le mod fait et ne fait pas

Le mod **observe** : il ne bloque aucune action, ne modifie rien, n'envoie rien sur le réseau et ne supprime rien.
Il n'agit que quand tu appuies sur le micro ou le haut-parleur, et seulement à travers ton serveur MCP `voix` local.

## Développement

- `hooks/register.tsx` : le panneau, le robot (une seule géométrie, rendue en SVG ou en quarts de bloc) et la voix ;
- `hooks/micro.tsx` : le micro et le haut-parleur cliquables du terminal ;
- `hooks/robot.test.tsx` : les tests.

Vérifications :

```
claude plugin validate .
claude plugin test .
npx -p typescript@5 tsc -p .
```

## Licence

MIT — © 2026 Frederic Fokan. Voir le fichier [LICENSE](LICENSE).
