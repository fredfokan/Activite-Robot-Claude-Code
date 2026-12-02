# Claude activité et voix

Mod pour Claude Code. Il ajoute à droite de la conversation un panneau **« Ce que fait Claude »** qui contient :

- un **robot holographique animé** dont l'humeur suit l'activité de Claude ;
- la **liste des actions** de Claude, en français simple ;
- un **micro** pour dicter une demande et un **haut-parleur** pour entendre les réponses.

![Le panneau dans le terminal : le robot a terminé, la liste des actions et les boutons micro et haut-parleur](docs/apercu.png)

*Capture réelle de Claude Code dans un terminal, après la demande « lis notes.md, cherche « prix », crée recap.md ».*

## Sommaire

1. [Installation](#installation)
2. [Ouvrir le panneau](#ouvrir-le-panneau)
3. [Le robot](#le-robot)
4. [La liste des actions](#la-liste-des-actions)
5. [La voix](#la-voix)
6. [Sécurité](#sécurité)
7. [Mise à jour](#mise-à-jour)
8. [Développement](#développement)

## Installation

| Où | Comment |
|---|---|
| Session Claude Code (terminal) | `/plugin install activite-et-voix --marketplace fredfokan/Claude-activite-et-voix`, répondre `y` pour ajouter le catalogue, puis Entrée pour la portée « utilisateur » |
| Shell | `claude plugin install activite-et-voix --marketplace fredfokan/Claude-activite-et-voix` |
| Claude Desktop | **+** à côté de la zone de saisie → **Plugins** → **Add marketplace** avec `fredfokan/Claude-activite-et-voix` → **Add plugin** |

La partie voix demande en plus un serveur MCP `voix` : voir [Prérequis : le serveur MCP `voix`](#prérequis--le-serveur-mcp-voix).

## Ouvrir le panneau

Le panneau s'ouvre automatiquement quand la fenêtre est assez large (environ 144 colonnes dans le terminal).
Sinon, taper `/ce-que-fait-claude`.

## Le robot

Un visage d'androïde en hologramme cyan, entouré d'anneaux qui tournent et de coins de viseur, sur fond bleu nuit.
La couleur et l'animation indiquent ce que fait Claude :

| Humeur | Déclencheur | Rendu |
|---|---|---|
| **En veille** | Claude est inactif | bleu sombre, yeux fermés, petits « z » |
| **Analyse** | lecture d'un fichier ou d'une page | cyan, une ligne de balayage passe sur le visage |
| **Écriture** | création ou modification d'un fichier | ambre, l'anneau intérieur se remplit comme une barre de progression |
| **Balayage radar** | recherche (fichiers, web) | vert, un faisceau de radar tourne et des échos s'allument |
| **Mission accomplie** | fin de la réponse | or, sourire et ondes qui s'élargissent (6 s, puis veille) |
| **Écoute** | micro ouvert | violet doux, ondes venant des deux côtés, « oreilles » allumées |
| **Parole** | lecture d'une réponse à voix haute | égaliseur circulaire blanc, la bouche bouge |

### Rendu selon l'application

| Application | Rendu |
|---|---|
| Claude Desktop, extension VS Code, mobile | **SVG vectoriel animé** : 180 px, 12 images en boucle sur 3 s, avec une lueur |
| Terminal | même dessin en **caractères « quarts de bloc »** (`▖ ▗ ▘ ▝ ▚ ▞ ▙ ▟ █`…) : 36 colonnes × 18 lignes, chaque case découpée en 2×2 pixels peints avec ses deux couleurs dominantes (24 bits), 4 images par seconde |

![Les sept humeurs du robot en SVG](docs/etats-svg.png)

![Les sept humeurs du robot en caractères, telles qu'elles s'affichent dans le terminal](docs/etats-terminal.png)

Dans le terminal, le robot suit Claude en direct :

![Dans le terminal : le robot lit, écrit, puis a terminé](docs/terminal-en-action.png)

## La liste des actions

Sous le robot, chaque action s'affiche avec une icône et l'heure :

| Type | Exemple |
|---|---|
| Lecture | `📖 Je lis « notes.md »` |
| Écriture | `✏️ Je crée « recap.md »` |
| Recherche | `🔭 Je cherche « prix » dans les fichiers` |
| Web | `🌐 Je lis une page de wikipedia.org` |
| Commande | `⚙️ Je lance une commande : …` |
| Fin | `🎉 J'ai terminé` |
| Micro | `🎤 Je t'écoute… parle après le bip`, `🗣️ Tu as dit : « … »`, `🙉 Je n'ai rien entendu` |
| Haut-parleur | `🔊 Je parle : « … »` |

## La voix

![Le micro et le haut-parleur dans leurs différents états, en SVG et en caractères](docs/voix.png)

En bas du panneau : un **micro de studio** et un **haut-parleur**.

### Commandes

| Action | Terminal | Claude Desktop |
|---|---|---|
| Dicter une demande | **clic sur le micro**, puis **barre espace** pour chaque nouvelle phrase | bouton **🎤 MICRO PRÊT**, touche **p**, ou **Entrée** (le bouton a le focus) |
| Activer / couper la lecture des réponses | **clic sur le haut-parleur**, ou touche **v** | bouton **🔊 VOIX ACTIVÉE / 🔇 VOIX COUPÉE**, ou touche **v** |
| Rendre le clavier à la zone de saisie | **Échap**, ou clic ailleurs | — |

Détails :

- **Terminal** : un dessin cliqué garde le clavier jusqu'à Échap ou un clic ailleurs. La **barre espace dicte toujours**,
  même si le dernier clic était sur le haut-parleur ; **Entrée** répète l'action du dessin cliqué.
- **Claude Desktop** : les dessins SVG ne reçoivent pas de clic, d'où les boutons dessous. Un panneau ne reçoit pas
  la barre espace : utiliser **p**.

### Dicter une demande au micro

1. Lancer l'écoute (voir [Commandes](#commandes)). Le micro passe au violet et ondule ; légende `● J'ÉCOUTE…` ;
   le robot passe en **Écoute**.
2. Parler après le **bip**.
3. Après **1,5 s de silence**, un second bip plus grave clôt l'écoute. La phrase est transcrite puis **envoyée à Claude
   comme un message tapé**. Le micro se coupe seul.
4. Sans parole pendant 8 s, l'écoute s'arrête : la liste affiche `🙉 Je n'ai rien entendu` et **rien n'est envoyé**.

Les durées (1,5 s, 8 s) dépendent du serveur `voix`, pas du mod.

**Une demande dictée reçoit toujours une réponse lue à voix haute**, même haut-parleur coupé.

### Lecture des réponses (haut-parleur)

| État | Effet |
|---|---|
| **🔊 VOIX ACTIVÉE** (ondes cyan) | chaque réponse est lue à voix haute en fin de tour |
| **🔇 VOIX COUPÉE** (croix rouge) | aucune lecture, sauf après une demande dictée au micro |

Règles de lecture :

- les blocs de code et la mise en forme markdown sont retirés ; les liens deviennent « un lien » ;
- la lecture s'arrête vers 700 caractères, à la fin d'une phrase ;
- pendant la lecture, le robot passe en **Parole** et des ondes partent du haut-parleur ;
- une réponse n'est **jamais lue deux fois** : si Claude a déjà appelé l'outil `speak` pendant le tour, le mod ne relit rien.

Le robot passe aussi en **Écoute** ou en **Parole** quand Claude appelle lui-même les outils `listen` ou `speak`.

### Prérequis : le serveur MCP `voix`

Le mod n'enregistre pas et ne synthétise pas la voix lui-même : il appelle un serveur MCP local nommé **`voix`**
qui doit exposer deux outils.

| Outil | Rôle | Format attendu |
|---|---|---|
| `listen` | écouter au micro et transcrire | le texte dit, en clair. Une réponse qui commence par `(` (ex. `(aucune parole détectée)`) signifie « rien entendu ». L'enveloppe `{"result": "…"}` de FastMCP est acceptée. |
| `speak` | lire un texte à voix haute | paramètre `text` ; le résultat est ignoré |

Déclaration (dans `~/.claude.json` ou avec `claude mcp add`) :

```json
"mcpServers": {
  "voix": {
    "type": "stdio",
    "command": "uv",
    "args": ["run", "--directory", "/chemin/vers/voix", "python", "server.py"]
  }
}
```

Tout serveur qui respecte ce contrat convient. Exemple 100 % local : **Piper** pour la voix française, **Whisper**
pour la transcription, un bip au début et à la fin de l'écoute, arrêt après 1,5 s de silence.

Sans serveur `voix` connecté, le panneau et le robot fonctionnent normalement ; un appui sur le micro affiche
`⚠️ Le micro n'est pas disponible (MCP « voix » non connecté)`.

## Sécurité

Le mod **observe** seulement : il ne bloque aucune action, ne modifie aucun fichier, n'envoie rien sur le réseau
et ne supprime rien. Il n'agit que sur appui du micro ou du haut-parleur, et uniquement via le serveur MCP `voix` local.

## Mise à jour

```
claude plugin marketplace update activite-et-voix
claude plugin update activite-et-voix@activite-et-voix
```

Puis redémarrer Claude Code.

Les installations antérieures à la v0.4.0 (plugin `robot-activite`, catalogue `activite-robot-claude-code`) ne se mettent pas à jour : les désinstaller, puis réinstaller.

```
claude plugin uninstall robot-activite@activite-robot-claude-code
claude plugin marketplace remove activite-robot-claude-code
claude plugin install activite-et-voix --marketplace fredfokan/Claude-activite-et-voix
```

## Développement

| Fichier | Contenu |
|---|---|
| `hooks/register.tsx` | le panneau, le robot (une seule géométrie, rendue en SVG ou en quarts de bloc) et la voix |
| `hooks/micro.tsx` | le micro et le haut-parleur cliquables du terminal |
| `hooks/robot.test.tsx` | les tests |

Vérifications :

```
claude plugin validate .
claude plugin test .
npx -p typescript@5 tsc -p .
```

## Licence

MIT — © 2026 Frederic Fokan. Voir [LICENSE](LICENSE).
