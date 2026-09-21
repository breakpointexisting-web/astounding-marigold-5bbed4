#!/usr/bin/env bash
# ============================================================================
# Purge des artefacts de build versionnés par erreur.
#
# POURQUOI : le dossier `.next/` (dont `.next/standalone/.env`, qui contient
# DATABASE_URL avec le mot de passe Supabase) a été committé. Il est désormais
# ignoré par git, mais il reste dans l'historique des commits.
#
# ⚠️ ÉTAPES À FAIRE DANS L'ORDRE — lisez le README avant d'exécuter.
# ============================================================================
set -euo pipefail

echo "1/4 — Suppression des artefacts du suivi git…"
git rm -r --cached .next tsconfig.tsbuildinfo 2>/dev/null || true
rm -f tsconfig.tsbuildinfo
git add .gitignore scripts/purge-artefacts-build.sh
git commit -m "chore(sécurité): retirer les artefacts de build (.next) du dépôt

.next/standalone/.env contenait DATABASE_URL en clair (mot de passe Supabase).
Le dossier est désormais ignoré par .gitignore et .next/ est reconstruit par Vercel."

echo
echo "2/4 — ⚠️  ACTION MANUELLE REQUISE : roter le mot de passe Supabase"
echo "     Le secret a été exposé dans l'historique du dépôt. Considérez-le comme compromis :"
echo "     Supabase → Project Settings → Database → Reset database password"
echo "     puis mettez à jour DATABASE_URL / DIRECT_URL dans Vercel (app ET site)."
echo

cat <<'EOT'
3/4 — (Optionnel mais recommandé) Purger l'historique avec git-filter-repo :

  pip install git-filter-repo
  git filter-repo --path .next --invert-paths --force
  git remote add origin <URL du dépôt>     # filter-repo retire le remote
  git push --force origin main
  git push --force origin site-public

  ⚠️  Réécrit l'historique : prévenez les autres contributeurs et forcez-les à
  re-cloner le dépôt. Si l'équipe est petite, le reset du mot de passe (étape 2)
  suffit, sans réécriture d'historique.

4/4 — Vérification :
  git log --all --oneline -- .next | head        # doit être vide après purge
  grep -r "postgresql://" .next 2>/dev/null || echo "aucun secret dans .next (reconstruit au build)"
EOT
