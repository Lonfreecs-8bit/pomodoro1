# Pomodoro flottant (PWA, style verre dépoli iPadOS 27)

Minuteur Pomodoro installable, conçu pour rester visible en Slide Over ou Stage Manager pendant les révisions. Fonctionne hors-ligne. Aucune donnée n'est envoyée : tout reste sur l'appareil (localStorage).

## Fichiers
index.html, style.css, app.js, timer.js (logique pure), manifest.json, sw.js, 3 icônes PNG. Tests : `node tests/run.mjs`.

## Mise à jour du dépôt `pomodoro1`
1. Dans Fichiers, décompresse le zip.
2. Sur GitHub (Safari) : dépôt pomodoro1 → Add file → Upload files → glisse les fichiers (pas le zip) → Commit.
3. Attends 1 minute, puis ouvre l'app et recharge deux fois (ou supprime l'icône et réinstalle-la : Partager → Sur l'écran d'accueil).

## Utilisation
- Démarrer / Pause, réinitialiser et passer (double appui pour confirmer si une session est en cours).
- Réglages : préréglages, durées, enchaînement auto, son, écran allumé, transparence du verre (Clair / Standard / Teinté / Opaque).
- Le minuteur se base sur une heure de fin : si l'iPad suspend l'app, le temps est rattrapé à la réouverture et un bandeau indique « terminé il y a N min ».

## Limites connues
- Pas de notification quand la fenêtre est cachée (limite des PWA iOS) : le son ne joue que si l'app est visible.
- La taille minimale d'une fenêtre Slide Over pour une PWA n'est pas documentée : à vérifier sur ton iPad.
