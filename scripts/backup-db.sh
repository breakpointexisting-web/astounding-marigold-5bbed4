#!/bin/bash
# Script de backup automatique de la base SQLite
# À exécuter quotidiennement via cron ou manuellement
# Usage: bash scripts/backup-db.sh

DB_PATH="/home/z/my-project/db/custom.db"
BACKUP_DIR="/home/z/my-project/db/backups"
MAX_BACKUPS=30  # Garder 30 jours de backup

# Créer le dossier de backup
mkdir -p "$BACKUP_DIR"

# Date du jour
DATE=$(date +%Y-%m-%d_%H%M%S)
BACKUP_FILE="$BACKUP_DIR/backup_$DATE.db"

# Vérifier que la DB existe
if [ ! -f "$DB_PATH" ]; then
  echo "❌ Base de données introuvable: $DB_PATH"
  exit 1
fi

# Backup avec VACUUM (optimise la copie)
sqlite3 "$DB_PATH" "VACUUM INTO '$BACKUP_FILE'" 2>/dev/null

# Si sqlite3 n'est pas disponible, copie simple
if [ $? -ne 0 ]; then
  cp "$DB_PATH" "$BACKUP_FILE"
fi

# Vérifier que le backup a réussi
if [ -f "$BACKUP_FILE" ]; then
  SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
  echo "✅ Backup créé: $BACKUP_FILE ($SIZE)"
else
  echo "❌ Échec du backup"
  exit 1
fi

# Nettoyer les vieux backups (> MAX_BACKUPS)
COUNT=$(ls -1 "$BACKUP_DIR"/backup_*.db 2>/dev/null | wc -l)
if [ "$COUNT" -gt "$MAX_BACKUPS" ]; then
  ls -1t "$BACKUP_DIR"/backup_*.db | tail -n $((COUNT - MAX_BACKUPS)) | while read old_file; do
    rm "$old_file"
    echo "🗑️ Ancien backup supprimé: $(basename "$old_file")"
  done
fi

# Lister les backups restants
echo ""
echo "📋 Backups disponibles:"
ls -1t "$BACKUP_DIR"/backup_*.db 2>/dev/null | head -10 | while read f; do
  FDATE=$(basename "$f" | sed 's/backup_//;s/.db//')
  FSIZE=$(du -h "$f" | cut -f1)
  echo "  • $FDATE ($FSIZE)"
done
