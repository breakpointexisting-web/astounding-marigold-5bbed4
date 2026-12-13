<!-- coderabbit-ai-generated:v1 -->

# À vérifier — données des infractions

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:8408b1017eba1f9c2253d0724c32b63eb6cfdb3272db1104c26568501343e894 -->

- `prisma/schema.prisma`, modèle `Infraction` (`type`, `amount`, `amountPaid`, `description`, `notes`) : les montants sont saisis par dossier ; le modèle ne comporte pas de champs structurés pour la classe, les points, les sanctions complémentaires ou l’article de loi. Les champs libres et les données de production n’ont pas été vérifiés.

<!-- /coderabbit-ai-generated:v1 -->
- `src/lib/infractions.ts`, `INFRACTION_TYPES` et `INFRACTION_TYPE_LABELS` : les sept types servent au classement des dossiers ; aucune classe de gravité juridique n’est définie. Ne pas déduire une classe à partir du type ou du statut.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a3834eac7c0ac4fc165a193a008e658d134d95582ecf5a663698efac963b3615 -->

- `src/lib/format.ts`, fonction `urgencyLabel` : les délais supérieurs à 30 jours y sont arrondis en mois. Dans la section Infractions, l’affichage utilise désormais des jours exacts ; les autres écrans n’ont pas été modifiés.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f3f50b8d0e6c2ab2582da733a4e40f94a5bfce625e725f2b64398776965ce5b2 -->

- `prisma/schema.prisma`, `Infraction.amount` et `src/app/api/infractions/route.ts`, création (`amount`) : le montant saisi ne porte pas de lien structuré vers un article ou une version juridique. Impossible de déterminer si un montant donné dépend du décret n° 2.24.655 ; aucune modification des montants n’a été faite.
- `src/lib/arabic-rental-pdf.ts` et `src/app/api/reservations/[id]/contract/route.ts` : ces documents mentionnent la loi 52-05 sans préciser la version ou les modifications applicables. La correspondance avec la version de référence demandée (loi 52-05 modifiée par la loi 116-14) reste à vérifier, sans présumer de l’application ou de l’entrée en vigueur d’une réforme ou du décret n° 2.24.655.
- Sources officielles : les pages d’accueil Adala et SGG sont accessibles, mais les textes de référence précis n’ont pas été obtenus lors de cette vérification ; les deux sites NARSA sollicités ont expiré. Les classes, points, sanctions, articles et montants n’ont donc pas pu être comparés aux sources officielles.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b373f3506881e5d582c784ef0039e85eeed365e267f29a6085f7e652a224c4b6 -->

- « Tasrih Tariq » : le demandeur précise que cette section concerne les déclarations préalables sur Tasrih Saeq. Dans le code, `TasrihPreDeclaration` suit la réservation et `TasrihDeclaration` suit séparément une infraction.
- `src/lib/tasrih/documents.ts`, `REQUIRED_PRE_DECLARATION_KINDS` et `TASRIH_PRE_DECLARATION_DOC_NOTICE` : la liste de contrôle utilise un justificatif d’affectation ; le type exact de justificatif pour une déclaration préalable est indiqué comme restant à vérifier avec NARSA. Ne pas présenter les documents facultatifs du PDF comme des obligations confirmées.
- `src/components/views/tasrih-pre-declaration-panel.tsx`, `fields` : la copie met les noms en majuscules sans accents, normalise le téléphone et modifie la présentation du numéro de pièce. Cet usage existant est à concilier avec la nouvelle demande de copie identique aux données en base ; la nécessité de ces transformations sur le portail n’a pas été vérifiée.
- `src/app/api/tasrih/pre-declarations/route.ts`, `upcoming` et `needsAttention` : la sélection est limitée à 100 réservations avant filtrage des déclarations actives. Elle ne suffit pas à garantir la visibilité de toutes les réservations à déclarer ; la fenêtre de rappel est configurable. La liste paginée retourne des déclarations existantes, pas toutes les réservations.
- `prisma/schema.prisma`, `TasrihPreDeclaration` et `TasrihStatusHistory.createdAt` : la date mémorisée est celle du changement de statut local ; aucune date de déclaration saisie séparément n’a été identifiée. Les statuts sont manuels et non synchronisés avec le portail.
<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:dbdffeb5b39ca71a396991e6585edbba9b177e8a25f1626c06ce2c85a59f7871 -->

- Portail Tasrih Saeq : l’accès de consultation n’a pas abouti lors de l’audit ; fonctionnement et existence d’une API officielle non vérifiés.
- `src/components/views/tasrih-reservation-queue.tsx`, `TasrihReservationQueue` : pour les rôles autorisés à voir les réservations, la file croise les réservations avec les pages des déclarations existantes. Les rôles en lecture Tasrih seule conservent le périmètre du rappel existant. La complétude locale est connue lors de l’ouverture du dossier ; aucune acceptation par le portail n’en est déduite.
- `src/components/views/tasrih-pre-declaration-panel.tsx`, `visibleFields` : la copie formatée existante est conservée. Le mode « valeurs source » permet de copier les champs préremplis sans les transformations de copie ; la nature de la pièce d’identité est dérivée, pas saisie séparément dans ces données.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:b709cd58e074ad9a523a5e3a8060ec3c9a73748053421af93fffb430fba4e0a6 -->

# À vérifier — rentabilité, objectifs et prévisions

Audit statique à la révision `6261992e84315bb1464a86c7384df4dc5177f5ff`. Les points suivants n’ont donné lieu à aucune correction applicative ni lecture de production.

| Point | Constat et effet | Vérification proposée |
|---|---|---|
| CA du cockpit vs locations réalisées | `src/app/api/dashboard/cockpit/route.ts:100` et `:172` : le montant TTC par départ **prévu** inclut `confirmed`, `active`, `completed`. Une confirmée échue sans remise des clés peut encore contribuer alors que le planning affiche « Non présenté » (`src/lib/cockpit/fleet-rules.ts:89`). | Rapprocher à fenêtre, statuts, périmètre et TTC identiques. Ventiler ensuite l’écart avec la page Finance : confirmations sans départ, dates réelles, prorata, TVA et agence. |
| Deux définitions de l’occupation et du mois | Le cockpit utilise `rented / (parc − maintenance − hors service)` à l’instant (`src/app/api/dashboard/cockpit/route.ts:211`). L’ancienne route utilise `rented / parc`, le fuseau du serveur et le mois précédent complet (`src/app/api/dashboard/route.ts:8`, `:96`, `:136`). Le cockpit compare le mois courant au même point du mois précédent (`src/lib/cockpit/dashboard-period.ts:29`). | Distinguer les deux et l’utilisation historique en jours disponibles. Vérifier manuellement les transitions autour de minuit à Casablanca. |
| Statuts des montants à encaisser et planning | Le solde des factures non annulées et celui des dossiers non facturés sont distincts. Le filtre non facturé exclut seulement les réservations annulées côté statut, donc peut retenir `pending` ou `no_show` (`src/app/api/dashboard/cockpit/route.ts:74`). L’aperçu du planning ne montre au plus qu’une réservation par véhicule et huit lignes (`:115`, `:249`). | Ne pas utiliser ces aperçus pour sommer le Réservé et ne pas déduire l’encaissement d’une confirmation. |
| Date d’encaissement et effets de bord | L’ancienne route `/api/dashboard` filtre les encaissements via `Reservation.updatedAt` et peut créer des maintenances AdBlue sur GET (`src/app/api/dashboard/route.ts:12`, `:111`). L’historique des paiements prévu par `prisma/migrations-sql/vehicle_financial_tracking.sql:19` conserve un solde initial sans date et date ensuite les modifications du cumul. La mise à jour de facture peut répercuter ce cumul sur la réservation (`src/app/api/invoices/[id]/route.ts:44`). | Confirmer le déploiement du déclencheur et distinguer saisie, date du paiement et correction. Ne pas additionner la facture et l’historique lié. Ne pas appeler l’ancienne route depuis Finance. |
| Prix stocké, TVA, options et caution | `src/lib/booking-price.ts:1`, `src/app/api/reservations/route.ts:164`, `site-public/src/lib/repo.ts:610` et `:953` : certains champs dits HT portent du TTC, avec TVA stockée à zéro. La facture dérivée reprend la convention (`src/app/api/invoices/from-reservation/route.ts:90`). `AgencySettings.tvaRate` est un réglage courant, pas un historique garanti. Les options web peuvent déjà être dans le total ; une caution est distincte. | Valider les cas dans lesquels le taux existant est applicable et l’information disponible pour distinguer TVA incluse et véritable taux nul. Vérifier les montants incohérents et l’exclusion des cautions, y compris celles conservées. |
| Dates modifiées, prix et immobilisations | Une modification des dates ou un retour réel ne recalcule ni jours facturés ni montant (`src/app/api/reservations/[id]/route.ts:45`, `src/app/api/reservations/[id]/inspection/route.ts:64`). Un statut véhicule courant ou une date de maintenance prévue ne reconstituent pas les jours d’arrêt. Les sinistres peuvent porter une période réelle (`prisma/schema.prisma:731`). | Comparer jours observés et facturés ; attester entrées/sorties et jours indisponibles manquants, résoudre les chevauchements ou contradictions. |
| Coûts réels, charges et doublons | `MaintenanceRecord.costHT` est facultatif et aucune clé ne relie l’intervention à une éventuelle `VehicleExpense` en doublon. La police ne porte pas de prime. Le sinistre porte un estimé et une indemnisation cumulée sans justificatif de coût net daté. Le crédit n’isole pas les intérêts ; les infractions n’identifient pas la charge finale pour l’agence. | Confirmer les sources de référence par type, la couverture par véhicule et période, le lien des doublons et les montants réellement supportés, sans convertir les absences en zéros. |
| Droits Finance et rattachement aux agences | `prisma/schema.prisma:32`, `:65`, `:207` : agence texte sur l’utilisateur, aucune clé d’agence sur véhicule/réservation. Les sinistres ont un filtre agence (p. ex. `src/app/api/sinistres/route.ts:22`). `src/app/api/vehicles/[id]/finance/route.ts:11` utilise les droits Flotte et `src/app/api/expenses/summary/route.ts:5` n’ajoute pas de contrôle de rôle au middleware de session. Le cockpit garde ses droits existants (CA lié aux droits Réservations, impayés aux droits Factures). | Valider un rattachement source et le périmètre Finance propre à chaque utilisateur. Auditer séparément les accès existants si leur politique doit changer ; la nouvelle page doit rester fermée aux données sans périmètre vérifié. |
| Volumes et schéma déployé | Le dépôt versionne le schéma et des migrations manuelles. Ni compteurs réels, ni index déployés, ni politiques ou complétude en production ne sont établis par cet audit. | Obtenir un relevé anonymisé en lecture seule, puis vérifier les agrégats sur plus de 1 000 lignes et les plans d’exécution sur un environnement de test. |


<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f794dd7c4216df9dcd71b1349af57b09c60e6ec3ef857fd0215ab052924b52a9 -->

## Complément — préproduction et qualité du jeu de données

- **« À encaisser » : addition confirmée sur la carte principale.** L’API renvoie les soldes facturés et non facturés séparément ; `src/components/cockpit/pilot/pilot-top.tsx:140` les additionne sous ce libellé. Le relevé détaille séparément les deux postes. La carte ne mesure donc pas uniquement les créances facturées et ne les date pas.
- **Statuts et historique des retards.** L’activation et la clôture ne suivent pas automatiquement les heures prévues : le contrat actuel s’appuie sur la remise et le retour des clés. Le PUT permet de changer le statut sans renseigner une date réelle (`src/app/api/reservations/[id]/route.ts:45`). Le compteur du cockpit réserve les retards opérationnels à `active` (`src/app/api/dashboard/cockpit/route.ts:69`), tandis que le calendrier général colore selon la fin prévue de tout dossier non terminé (`src/components/views/calendar-view.tsx:275`), avec un libellé distinct pour les non-présentés. Un dossier terminé sorti de la file est normal ; le produit ne distingue pas ici un retour historiquement tardif d’un retour à l’heure.
- **Occupation vs planning.** L’occupation mesure le statut courant de la flotte. Le planning combine des périodes et des blocages et peut conserver les dates prévues malgré un retour réel (`src/app/api/calendar/route.ts:50`, `src/lib/cockpit/fleet-planning.ts:100`). Deux lectures avec des significations différentes même sur un jeu cohérent ; le calendrier général utilise en plus des bornes locales distinctes des bornes Casablanca du cockpit.
- **Chevauchements et prix fictifs.** Relecture de `scripts/seed.ts:575` et `:639`–`:674` : 32 réservations pour 12 clients, une paire strictement superposée pour un même client, zéro par véhicule sur les dates prévues, aucune date réelle écrite par le générateur et 21 montants ajustés pour atteindre un total prédéfini. Ce résultat ne mesure pas l’état de la base Supabase actuelle. Le contrôle de création vérifie le chevauchement sur un véhicule ; le PUT de dates ne rejoue pas ce contrôle entre réservations, indépendamment du seed (`src/app/api/reservations/route.ts:130`, `src/app/api/reservations/[id]/route.ts:78`).
- **Cibles.** Le seed historique supprime des données sans garde de cible (`scripts/seed.ts:22`) : ne pas le réutiliser. La config du dépôt documente une base partagée entre site et gestion ; elle ne confirme pas le nombre de projets Supabase déployés. Vérifier les cibles par environnement avant la mise en service et réserver une base distincte aux données de démonstration.


<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:335fe787a7a4e791959e67f04184d3965a5e8397da354bd75d1f097a514a3755 -->

## Cartes du cockpit à vérifier lors du passage aux agences

- **CA du mois (TTC)** et **Performance & Finances** : l’agrégat et la série de réservations ne filtrent pas l’agence (`src/app/api/dashboard/cockpit/route.ts:100`, `:172`). Un total Finance cloisonné ne doit pas être rapproché du total global sans isoler au préalable son périmètre.
- **Taux d’occupation**, **Disponibles**, **Flotte** et **planning** : les lectures des véhicules ne filtrent pas l’agence (`src/app/api/dashboard/cockpit/route.ts:111`, `:115`). Les départs, retours et locations en cours ne la filtrent pas non plus (`:125`–`:142`).
- **À encaisser** et le **relevé des impayés** : les agrégats des factures et dossiers non facturés ne filtrent pas l’agence (`src/app/api/dashboard/cockpit/route.ts:143`–`:153`). Une facture indépendante n’a pas d’agence fiable via un véhicule. La carte additionne les deux soldes (`src/components/cockpit/pilot/pilot-top.tsx:140`).
- **Actions prioritaires** : maintenance et infractions peuvent provenir de plusieurs agences (`src/app/api/dashboard/cockpit/route.ts:154`), alors que les sinistres sont déjà filtrés par l’agence de l’utilisateur (`:164`). Vérifier aussi l’ancienne route `/api/dashboard` si elle reste exposée aux utilisateurs multiagences.

Le cockpit n’a reçu aucun changement. Le contrôle de l’agence doit être fait dans le nouveau module avant toute lecture financière.


<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:82dc114024c3dbb611ea322a8c9f8d035d22cc5c232f969161eda3a5df76e45e -->

## Rentabilité — causes d’écart visibles dans la page

- Le rapprochement TTC reprend les statuts du cockpit (`active`, `completed`, `confirmed`) et le départ prévu, sur les périodes d’agence attestées. Le réalisé Finance exige une remise des clés effective. Entre autres, un départ confirmé et échu sans remise des clés apparaît dans les anomalies « À démarrer ou à annuler ». Le mois courant est arrêté maintenant ; les bornes dépendent de Casablanca. La comparaison des deux vues exige le même filtre d’agence et de dates.
- Une période d’agence non attestée n’est pas déduite de l’agence courante du véhicule. Les locations qui chevauchent un transfert demandent un arbitrage ; le montant n’est pas attribué automatiquement. Une date réelle manquante ou un encaissé sans date peut rendre le total indéterminé.
- L’application historique peut stocker du TTC dans un champ nommé HT avec une TVA à zéro. Sans ventilation vérifiée, le HT reste indisponible. Le report ne présume pas qu’une infraction est une charge de l’agence lorsqu’on ne connaît pas le payeur final. Vérifier l’attestation de couverture et les pièces.
- Sortie de flotte : l’écran ferme une période existante et conserve le véhicule. Les réservations ouvertes bloquent la sortie. Le contrôle de disponibilité de la création historique d’une réservation n’utilise pas encore les périodes d’agence de Finance ; à harmoniser séparément pour les sorties, sans changement des cartes ni des calculs du cockpit.


<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:f9951e1ffde4ad76835d2f0c56c8cbc4b098c00a04712fe0ad648922d6a62205 -->

## Suivi — séparation des soldes dans le cockpit

La carte principale affiche désormais le solde positif des factures émises non soldées, la part échue avant aujourd’hui à Casablanca et, séparément, le solde des dossiers non facturés. Chaque file utilise le même filtre que son indicateur. La file « À facturer » conserve le périmètre historique : elle ne décompte pas tous les dossiers sans facture, seulement ceux ayant un solde. Les factures sans échéance renseignée ne sont pas comptées en retard.

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:dbfeeb9372ba934348db43d1403c8fcb80e513c5672d5140b55c1e55fe622471 -->

Une réservation encore confirmée après l’heure prévue sans date réelle de départ remonte dans les actions à traiter. Son statut ne change qu’au moment d’une action explicite de l’équipe. Les KPI de CA et d’occupation conservent leurs définitions ; leurs divergences historiques et le cloisonnement des anciens registres restent documentés ci-dessus.

## Prévisions — points à rapprocher

- Les montants réservés concernent les locations confirmées ; ils ne constituent pas des échéances d’encaissement. La lecture de ces échéances nécessite le droit SQL proposé séparément pour le rôle serveur Finance. Les factures sans réservation ne sont pas rattachables automatiquement à une agence.
- Les prévisions d’occupation utilisent les périodes de flotte et les immobilisations renseignées. Un arrêt ou un rattachement non saisi ne peut pas être détecté. Une location qui traverse un transfert d’agence rend sa valorisation et l’estimation des journées concernées indisponibles jusqu’au rapprochement.
- La projection mensuelle inclut le réalisé au moment de la consultation et les engagements à partir du lendemain : la partie restante de la journée courante est exclue.


<!-- /coderabbit-ai-generated:v1 -->


<!-- /coderabbit-ai-generated:v1 -->
