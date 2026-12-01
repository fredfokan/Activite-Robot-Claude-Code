# Ce que fait Claude — robot-activite

Un mod pour Claude Code qui ajoute à droite de la conversation un panneau **« Ce que fait Claude »**.

![Le panneau « Ce que fait Claude » à droite d'une session Claude Code](docs/apercu.png)

En haut, une IA holographique façon HUD : un visage d'androïde en hologramme cyan, entouré d'anneaux
qui tournent et de coins de viseur, sur fond bleu nuit. La couleur d'accent change avec l'activité :

- **en veille** (bleu sombre, yeux fermés, petits « z ») quand Claude ne fait rien ;
- **analyse** (cyan) : une ligne de balayage passe sur le visage quand Claude lit ;
- **écriture** (ambre) : l'anneau intérieur se remplit comme une barre de progression ;
- **balayage radar** (vert) quand Claude cherche, avec des échos qui s'allument ;
- **mission accomplie** (or) : sourire et ondes qui s'élargissent quand Claude a terminé ;
- **écoute** (voyant REC rouge, égaliseur circulaire) quand le micro t'écoute ;
- **parole** (égaliseur blanc, bouche qui bouge) quand Claude te parle avec l'outil `speak`.

![Le robot qui se repose, qui écrit, puis qui a terminé](docs/etats.png)

En dessous, la liste des actions en français simple, avec une icône et l'heure, par exemple
`📖 Je lis « devis.pdf »` ou `✏️ Je crée « recap.md »`.

Le mod **observe** : il ne bloque aucune action, n'envoie rien sur le réseau et ne supprime rien.
Il n'agit que quand tu appuies sur l'un des boutons voix décrits plus bas.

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

Dans l'application de bureau : clique sur **+** à côté de la zone de saisie, puis **Plugins**, **Add marketplace** avec `fredfokan/Activite-Robot-Claude-Code`, puis **Add plugin**.

## Utilisation

Le panneau s'ouvre tout seul quand la fenêtre est assez large (environ 144 colonnes dans le terminal).
Sinon, tape `/ce-que-fait-claude` pour l'ouvrir.

Sur le bureau, dans VS Code et sur mobile, le robot est un SVG animé. Le terminal n'affichant pas le SVG,
le même dessin y est converti en pixels de couleur, animés quatre fois par seconde.

## Parler à Claude (MCP `voix`)

En bas du panneau, deux boutons utilisent un serveur MCP local nommé `voix`
(outils `listen` et `speak`) :

- **Le micro de studio**, dessiné en pixels (quarts de bloc), est lui-même le bouton : **un clic sur le micro** lance l'écoute,
  puis **la barre espace** la relance (le micro garde le clavier jusqu'à Échap ou un clic ailleurs, par exemple dans la zone de saisie).
  Au repos il est argenté à grille cyan ; pendant l'écoute il passe au violet et ondule. Un bip, tu parles, 1,5 s de silence
  et ta phrase transcrite est envoyée à Claude comme si tu l'avais tapée ; le micro se coupe tout seul.
  (Sur mobile et dans VS Code, qui n'ont pas ce composant, le micro reste un dessin avec un bouton « Parler » dessous.)
- **Le haut-parleur**, dessiné de même à côté du micro : on clique dessus pour activer ou couper la voix (puis espace, Entrée
  ou `v`), et la légende dessous dit l'état (« 🔊 VOIX ACTIVÉE » / « 🔇 VOIX COUPÉE »). Ondes cyan quand la lecture est active
  (elles partent du haut-parleur quand Claude parle), croix rouge quand elle est coupée. Activée, chaque réponse de Claude
  est lue à voix haute, sans le code ni la mise en forme.
- Quand tu as **dicté ta demande au micro**, la réponse est toujours lue à voix haute, même voix coupée
  (une seule fois : pas de relecture si Claude a déjà parlé lui-même).

Le robot montre aussi qu'il écoute quand c'est Claude lui-même qui appelle l'outil `listen`.
Sans serveur `voix` connecté, le bouton l'indique simplement dans la liste des actions.

## Licence

MIT — © 2026 Frederic Fokan. Voir le fichier [LICENSE](LICENSE).
