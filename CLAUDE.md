# Contexte Projet
Application desktop et mobile de gestion de tournois de poker entre amis (petit projet indépendant).
Priorité : simplicité, code maintenable, temps réel fluide (timer de blindes, éliminations, recave, payouts).

# Stack Technique
- **Frontend :** React, Tailwind CSS
- **Backend :** Node.js, Express
- **Base de données :** PostgreSQL

# Commandes Clés
- Dev : `npm run dev`
- Build : `npm run build`

# Conventions & Architecture
- Langage : JavaScript, composants fonctionnels, hooks personnalisés.
- UI : Mobile-first avec Tailwind, interface claire et lisible en partie (gros boutons, contraste élevé).
- Logique métier (calcul des payouts, timer, niveaux de blindes) isolée dans `/src/utils` ou `/src/services`, jamais dans les composants UI.
- Toujours valider les entrées API et gérer les erreurs SQL proprement.
- Minimiser au plus possible les commantaires et ils doivent être en anglais

# Règles de Réponse (Économie de Tokens)
- Sois extrêmement concis : pas de blabla d'introduction ni de conclusion.
- Modifie uniquement les fichiers nécessaires ; affiche des extraits ciblés ou diffs plutôt que des fichiers complets.
- Ne crée pas d'abstractions complexes inutiles (pas de microservices, pas de over-engineering).
- Lance les tests uniquement sur le fichier modifié, pas sur tout le projet.
