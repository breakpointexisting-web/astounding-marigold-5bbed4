<!-- coderabbit-ai-generated:v1 -->

# Glossaire des indicateurs Finance

Les fenêtres couvrent des dates civiles à Casablanca. Les intervalles sont fermés au départ et ouverts à la fin : une borne commune n’est jamais comptée deux fois. Le jour en cours est arrêté à l’heure de consultation.

| Indicateur | Définition |
|---|---|
| Réalisé | Locations en cours ou terminées dont la remise des clés est renseignée. Les annulées, les attentes et les confirmations sans départ sont exclues. Un retour réel remplace le retour prévu ; une location terminée sans retour réel est signalée. |
| Prorata | Le prix net enregistré est réparti sur les tranches facturables de 24 h, au minimum une. Une tranche qui traverse une borne de période est répartie selon le temps écoulé dans chaque période. Un changement de date ne déclenche aucune refacturation. |
| Date de départ | L’intégralité du prix enregistré est attribuée à la date de départ réelle de la location. Le comparatif cockpit présenté à part suit la date prévue et ses statuts existants. |
| Encaissé | Somme des variations datées du cumul réglé. Une correction peut être négative. La date de saisie disponible n’est pas toujours la date physique du paiement. Les lignes de facture liées ne sont pas additionnées une seconde fois. Un cumul non daté rend l’indicateur incomplet. |
| Revenu HT / TTC | TTC : montant de location enregistré, caution exclue. HT : utilise la ventilation stockée quand elle est vérifiable. Un montant enregistré TTC sans TVA ventilée ne permet pas d’affirmer un HT exact. |
| Coûts HT | Dépenses imputées à la période : charges périodiques réparties par jours civils, coûts ponctuels à la date de la pièce, coût de sinistre net des indemnités datées connues. Une ligne imputée peut être estimée et reste signalée. Les entrées Maintenance et Sinistres restent dans leurs sources. |
| Données incomplètes | Une catégorie non attestée ou un coût source manquant empêche le calcul d’un total de coûts ou de marge. Un montant documenté partiel peut être consulté dans le détail. Le zéro est possible lorsqu’un périmètre attesté est vide. |
| Jours disponibles | Durée en flotte dans l’agence, déduction faite de l’union des immobilisations disponibles dans le dossier. Le même arrêt ne réduit pas deux fois la disponibilité. Les jours sont pondérés à partir de la durée réelle du jour civil. |
| Jours loués | Temps réellement en location parmi les plages disponibles. Deux périodes superposées n’augmentent pas artificiellement la durée d’utilisation. |
| Utilisation | Jours loués divisés par jours disponibles. |
| Prix moyen par jour | Revenu dans la base HT ou TTC sélectionnée, divisé par les jours loués. |
| Revenu par jour disponible | Revenu divisé par les jours disponibles. |
| Marge nette et marge % | Revenu HT moins coûts HT. En pourcentage, la marge nette divisée par le revenu HT. Un dénominateur nul ou inconnu affiche un tiret. |
| Comparaison | Mois complet comparé au mois complet précédent ; mois en cours comparé à date équivalente lorsqu’elle existe. Pour une plage libre, comparaison à la plage précédente de même longueur. Les ratios regroupés sont recalculés à partir des totaux. |

Les montants sont affichés en MAD sans décimale, les pourcentages à une décimale. La valeur arrondie à l’écran ne remplace pas le calcul en base. Les seuils de classement restent inactifs tant qu’aucune valeur d’agence n’est configurée.
