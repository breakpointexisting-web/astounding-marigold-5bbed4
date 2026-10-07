// =============================================================================
// Sinistres — phase 3 : EXPORT PDF DU CONSTAT AMIABLE (BILINGUE) — SERVEUR.
//
// Contrairement au PDF de déclaration (phase 2), qui existe en deux versions
// séparées, ce document est VRAIMENT BILINGUE : chaque libellé est imprimé
// en français ET en arabe sur la même feuille, comme l'imprimé papier
// distribué par les compagnies marocaines. Un agent, un tiers, un agent de
// police ou un gestionnaire de sinistre peuvent le lire dans leur langue
// sans qu'il faille émettre deux documents.
//
// `lang` ne choisit donc pas la langue mais la langue PRINCIPALE : elle
// détermine la direction de la page (miroir en arabe) et quel libellé est
// imprimé en premier / en gras.
//
// Mise en page (2 pages A4) :
//   page 1 — en-tête, contexte (cases 1-5), colonnes véhicule A / véhicule B
//            (cases 6-11) ;
//   page 2 — les 17 circonstances (case 12), croquis (13), observations (14),
//            signatures (15), mention légale et pied de page.
//
// Les règles de rendu arabe sont dans `pdf-base.ts` — ne pas les contourner.
// =============================================================================

import {
  CIRCONSTANCES_CONSTAT,
  MENTION_CONSTAT,
  nombreCasesCochees,
  type DonneesConstat,
  type PartieConstat,
} from "@/lib/sinistres/constat";
import type { Lang } from "@/lib/sinistres/declaration";
import {
  COULEURS,
  MARGE,
  Page,
  caseAcocher,
  creerDocument,
  policesArabesDisponibles,
} from "@/lib/sinistres/pdf-base";

export interface OptionsPdfConstat {
  /** Langue PRINCIPALE : direction de la page et libellé mis en avant. */
  lang: Lang;
  /** Référence du sinistre, imprimée en en-tête. */
  reference?: string;
  agence?: { nom: string; ville?: string | null; telephone?: string | null };
  /** Date d'édition (injectable pour des tests déterministes). */
  dateEdition?: Date;
}

/** Hauteur d'un couple de libellés bilingues. */
const H_LABEL = 9.5;

export async function genererPdfConstat(
  donnees: DonneesConstat,
  options: OptionsPdfConstat
): Promise<Buffer> {
  const lang = options.lang;
  const rtl = lang === "ar";

  const { doc, page: p, termine } = creerDocument({
    rtl,
    bilingue: true,
    titre: `${rtl ? "محضر ودي" : "Constat amiable"}${options.reference ? ` ${options.reference}` : ""}`,
    auteur: options.agence?.nom || "",
    sujet: rtl
      ? "محضر ودي لحادثة سير — وثيقة ثنائية اللغة"
      : "Constat amiable d'accident automobile — document bilingue",
  });

  const L = (fr: string, ar: string) => (rtl ? ar : fr);
  const G = p.largeurPage; // largeur de page
  const X0 = MARGE;
  const W = p.largeurUtile;

  // --------------------------------------------------------------------------
  // Primitives bilingues
  // --------------------------------------------------------------------------

  /**
   * Libellé sur deux lignes : langue principale en gras, seconde langue en
   * dessous, atténuée. Renvoie la hauteur consommée.
   */
  function labelBilingue(fr: string, ar: string, x: number, y: number, largeur: number, taille = 6.4): number {
    const principalRtl = rtl;
    const principal = rtl ? ar : fr;
    const secondaire = rtl ? fr : ar;

    if (principalRtl) p.grasseAr(taille, COULEURS.encre);
    else p.grasseFr(taille, COULEURS.encre);
    p.ligneDir(principal, x, y, largeur, principalRtl);

    if (principalRtl) p.normaleFr(taille - 0.4, COULEURS.attenue);
    else p.normaleAr(taille - 0.4, COULEURS.attenue);
    p.ligneDir(secondaire, x, y + H_LABEL * 0.52, largeur, !principalRtl);

    return H_LABEL;
  }

  /** Valeur saisie par l'utilisateur : rendue dans la direction de la page. */
  function valeur(texte: string, x: number, y: number, largeur: number, taille = 7.6): void {
    p.normale(taille, COULEURS.encre);
    const t = (texte || "").trim();
    p.ligne(t || "—", x, y, largeur);
  }

  /** Champ complet : libellé bilingue + valeur, dans une boîte. */
  function champ(fr: string, ar: string, val: string, x: number, y: number, largeur: number): number {
    labelBilingue(fr, ar, x, y, largeur);
    valeur(val, x, y + H_LABEL + 1.5, largeur);
    return H_LABEL + 11.5;
  }

  function cadre(x: number, y: number, largeur: number, hauteur: number, fond?: string): void {
    if (fond) doc.rect(x, y, largeur, hauteur).fill(fond);
    doc.rect(x, y, largeur, hauteur).lineWidth(0.6).stroke(COULEURS.bordure);
  }

  /** Bandeau de section numéroté, comme les encadrés de l'imprimé. */
  function section(numero: number, fr: string, ar: string, y: number, largeur = W, x = X0): number {
    const h = 15;
    doc.rect(x, y, largeur, h).fill(COULEURS.surface);
    doc.rect(x, y, largeur, h).lineWidth(0.6).stroke(COULEURS.bordure);

    // Pastille du numéro, toujours du côté du début de lecture.
    const pastille = 13;
    const xPast = rtl ? x + largeur - pastille - 2 : x + 2;
    doc.roundedRect(xPast, y + 1, pastille, pastille, 3).fill(COULEURS.marque);
    p.grasseFr(7.5, COULEURS.blanc);
    doc.text(String(numero), xPast, y + 4.3, { width: pastille, align: "center", lineBreak: false });

    const xTexte = rtl ? x + 4 : x + pastille + 6;
    const wTexte = largeur - pastille - 10;
    if (rtl) {
      p.grasseAr(7.2, COULEURS.encre);
      p.ligneDir(ar, xTexte, y + 2.2, wTexte, true);
      p.normaleFr(6.2, COULEURS.attenue);
      p.ligneDir(fr, xTexte, y + 9, wTexte, false);
    } else {
      p.grasseFr(7.2, COULEURS.encre);
      p.ligneDir(fr, xTexte, y + 2.2, wTexte, false);
      p.normaleAr(6.2, COULEURS.attenue);
      p.ligneDir(ar, xTexte, y + 9, wTexte, true);
    }
    return h + 4;
  }

  // --------------------------------------------------------------------------
  // PAGE 1 — en-tête, contexte, véhicules A et B
  // --------------------------------------------------------------------------

  // En-tête de marque (rouge AHMED RED).
  const hEnTete = 62;
  doc.rect(0, 0, G, hEnTete).fill(COULEURS.marque);
  doc.rect(0, hEnTete, G, 3).fill(COULEURS.accent);

  // ⚠️ Noto Naskh a une hauteur de ligne bien supérieure à Helvetica : à y
  // égal, le titre arabe déborde sur la ligne latine. D'où l'écart de 22 pt.
  p.grasseAr(15, COULEURS.blanc);
  p.ligneDir("محضر ودي لحادثة سير", X0, 4, W, true, !rtl);
  p.grasseFr(13, COULEURS.blanc);
  p.ligneDir("Constat amiable d'accident automobile", X0, 30, W, false, rtl);

  // Direction-aware : en arabe, « الملف » doit être rendu par la police
  // arabe (p.normale), surtout pas par Helvetica.
  p.normale(6.8, COULEURS.blanc);
  const sousTitre = options.reference
    ? `${L("Dossier", "الملف")} ${options.reference}`
    : "";
  if (sousTitre) p.ligne(sousTitre, X0, 48, W, true);

  p.y = hEnTete + 12;

  // Mention légale (non-reconnaissance de responsabilité) — en évidence.
  const hMention = 24;
  cadre(X0, p.y, W, hMention, COULEURS.alerteFond);
  p.grasseAr(6.6, COULEURS.alerteTexte);
  p.ligneDir(MENTION_CONSTAT.ar, X0 + 6, p.y + 4, W - 12, true);
  p.normaleFr(6.4, COULEURS.alerteTexte);
  p.ligneDir(MENTION_CONSTAT.fr, X0 + 6, p.y + 14, W - 12, false);
  p.y += hMention + 8;

  // --- Cases 1 à 5 : contexte -----------------------------------------------
  p.y += section(1, "Date de l'accident", "تاريخ الحادث", p.y);
  const colonnes3 = (W - 12) / 3;
  const yCtx = p.y;
  champ("Date", "التاريخ", donnees.date, X0, yCtx, colonnes3);
  champ("Heure", "الساعة", donnees.heure, X0 + colonnes3 + 6, yCtx, colonnes3);
  champ("Pays", "البلد", donnees.lieuPays, X0 + (colonnes3 + 6) * 2, yCtx, colonnes3);
  p.y = yCtx + H_LABEL + 14;

  p.y += section(2, "Lieu de l'accident", "مكان الحادث", p.y);
  const yLieu = p.y;
  champ("Ville", "المدينة", donnees.lieuVille, X0, yLieu, colonnes3);
  champ("Adresse / localisation précise", "العنوان / التحديد الدقيق", donnees.lieuAdresse, X0 + colonnes3 + 6, yLieu, colonnes3 * 2);
  p.y = yLieu + H_LABEL + 14;

  // Cases 3 et 4 : deux cases à cocher côte à côte.
  const yCases = p.y;
  const demi = (W - 8) / 2;
  cadre(X0, yCases, demi, 26);
  cadre(X0 + demi + 8, yCases, demi, 26);

  function caseOuiNon(x: number, y: number, largeur: number, numero: number, fr: string, ar: string, coche: boolean) {
    const xCase = rtl ? x + largeur - 16 : x + 6;
    caseAcocher(p, xCase, y + 8.5, coche, 10);
    const xTexte = rtl ? x + 6 : x + 22;
    const wTexte = largeur - 28;
    p.grasseFr(6.3, COULEURS.marqueTexte);
    doc.text(`${numero}.`, rtl ? x + largeur - 30 : x + 22, y + 4, { lineBreak: false });
    if (rtl) {
      p.grasseAr(6.6, COULEURS.encre);
      p.ligneDir(ar, xTexte, y + 5, wTexte, true);
      p.normaleFr(6, COULEURS.attenue);
      p.ligneDir(fr, xTexte, y + 14, wTexte, false);
    } else {
      p.grasseFr(6.6, COULEURS.encre);
      p.ligneDir(fr, xTexte + 10, y + 5, wTexte - 10, false);
      p.normaleAr(6, COULEURS.attenue);
      p.ligneDir(ar, xTexte, y + 14, wTexte, true);
    }
  }

  caseOuiNon(X0, yCases, demi, 3, "Blessé(s), même léger(s)", "جرحى، ولو بشكل خفيف", donnees.blesses);
  caseOuiNon(
    X0 + demi + 8,
    yCases,
    demi,
    4,
    "Dégâts matériels autres qu'aux véhicules A et B",
    "أضرار مادية غير المركبتين A و B",
    donnees.degatsAutres
  );
  p.y = yCases + 30;

  if (donnees.degatsAutres && donnees.degatsAutresDetail.trim()) {
    valeur(donnees.degatsAutresDetail, X0, p.y, W, 7);
    p.y += 12;
  }

  // Case 5 : témoins.
  p.y += section(5, "Témoins (noms, adresses, téléphone)", "الشهود (الأسماء، العناوين، الهاتف)", p.y);
  if (donnees.temoins.length === 0) {
    p.normale(7, COULEURS.attenue);
    p.ligne(L("Aucun témoin déclaré.", "لم يُصرَّح بأي شاهد."), X0 + 2, p.y, W);
    p.y += 12;
  } else {
    for (const t of donnees.temoins.slice(0, 3)) {
      const ligneTemoin = [t.nom, t.adresse, t.telephone].filter((v) => v && v.trim()).join(" — ");
      valeur(ligneTemoin, X0 + 2, p.y, W, 7);
      p.y += 11;
    }
  }
  p.y += 6;

  // --- Colonnes véhicule A / véhicule B -------------------------------------
  const largeurCol = (W - 10) / 2;
  // En RTL, A reste à gauche et B à droite : les lettres A et B sont
  // imprimées sur le véhicule lui-même dans le croquis, les inverser
  // rendrait le document incohérent avec l'imprimé papier.
  const xA = X0;
  const xB = X0 + largeurCol + 10;

  function enTeteColonne(x: number, y: number, lettre: string): number {
    const h = 17;
    doc.rect(x, y, largeurCol, h).fill(COULEURS.encre);
    p.grasseFr(10, COULEURS.blanc);
    doc.text(lettre, x + 6, y + 4, { lineBreak: false });
    p.grasseFr(7, COULEURS.blanc);
    doc.text("VÉHICULE", x + 20, y + 6, { lineBreak: false });
    p.grasseAr(7.5, COULEURS.blanc);
    p.ligneDir("المركبة", x + largeurCol - 60, y + 4.5, 54, true, false);
    return h + 4;
  }

  const yCols = p.y;
  let yA = yCols + enTeteColonne(xA, yCols, "A");
  let yB = yCols + enTeteColonne(xB, yCols, "B");

  function blocPartie(partie: PartieConstat, x: number, yDepart: number): number {
    let y = yDepart;
    const wc = largeurCol;

    const sousTitre = (fr: string, ar: string, numero: number) => {
      doc.rect(x, y, wc, 12).fill(COULEURS.surface);
      p.grasseFr(6, COULEURS.marqueTexte);
      doc.text(`${numero}`, rtl ? x + wc - 10 : x + 4, y + 3.4, { lineBreak: false });
      if (rtl) {
        p.grasseAr(6.6, COULEURS.encre);
        p.ligneDir(ar, x + 4, y + 1.6, wc - 16, true);
        p.normaleFr(5.6, COULEURS.attenue);
        p.ligneDir(fr, x + 4, y + 7.4, wc - 16, false);
      } else {
        p.grasseFr(6.6, COULEURS.encre);
        p.ligneDir(fr, x + 12, y + 1.6, wc - 16, false);
        p.normaleAr(5.6, COULEURS.attenue);
        p.ligneDir(ar, x + 12, y + 7.4, wc - 16, true);
      }
      y += 15;
    };

    const ligneChamp = (fr: string, ar: string, val: string, largeurRelative = 1) => {
      const w = wc * largeurRelative - 6;
      y += champ(fr, ar, val, x + 3, y, w);
    };

    sousTitre("Preneur d'assurance / Assuré", "المؤمن له", 6);
    ligneChamp("Nom et prénom", "الاسم الكامل", `${partie.assureNom} ${partie.assurePrenom}`.trim());
    ligneChamp("Adresse", "العنوان", partie.assureAdresse);
    ligneChamp("Téléphone", "الهاتف", partie.assureTelephone);

    sousTitre("Véhicule", "المركبة", 7);
    ligneChamp("Marque et type", "النوع والطراز", `${partie.vehiculeMarque} ${partie.vehiculeType}`.trim());
    ligneChamp("N° d'immatriculation", "رقم التسجيل", partie.vehiculeImmatriculation);

    sousTitre("Société d'assurance", "شركة التأمين", 8);
    ligneChamp("Compagnie", "الشركة", partie.assuranceCompagnie);
    ligneChamp("N° de police", "رقم الوثيقة", partie.assuranceNumeroPolice);
    ligneChamp("Agence / bureau", "الوكالة / المكتب", partie.assuranceAgence);
    ligneChamp(
      "Attestation valable du / au",
      "شهادة صالحة من / إلى",
      // Séparateur ASCII : « → » (U+2192) est absent de l'encodage WinAnsi
      // d'Helvetica comme de Noto Naskh — il sortait en « !' » / en carré.
      [partie.assuranceAttestationDu, partie.assuranceAttestationAu].filter(Boolean).join("  -  ")
    );

    sousTitre("Conducteur", "السائق", 9);
    ligneChamp("Nom et prénom", "الاسم الكامل", `${partie.conducteurNom} ${partie.conducteurPrenom}`.trim());
    ligneChamp("CIN", "البطاقة الوطنية", partie.conducteurCin);
    ligneChamp(
      "Permis n° / catégorie",
      "رخصة السياقة رقم / الصنف",
      [partie.conducteurPermisNumero, partie.conducteurPermisCategorie].filter(Boolean).join("  •  ")
    );
    ligneChamp("Délivré le", "سُلمت بتاريخ", partie.conducteurPermisDelivreLe);

    sousTitre("Point de choc initial", "نقطة الصدم الأولى", 10);
    ligneChamp("Indiquer l'emplacement", "حدد الموضع", partie.pointChoc);

    sousTitre("Dégâts apparents", "الأضرار الظاهرة", 11);
    p.normale(7.2, COULEURS.encre);
    const hDegats = p.paragraphe(partie.degatsApparents.trim() || "—", x + 3, y, wc - 6, 9.5);
    y += Math.max(hDegats, 9.5) + 6;

    return y;
  }

  yA = blocPartie(donnees.A, xA, yA);
  yB = blocPartie(donnees.B, xB, yB);

  // Encadre les deux colonnes sur toute leur hauteur.
  const basColonnes = Math.max(yA, yB);
  doc.rect(xA, yCols, largeurCol, basColonnes - yCols).lineWidth(0.6).stroke(COULEURS.bordure);
  doc.rect(xB, yCols, largeurCol, basColonnes - yCols).lineWidth(0.6).stroke(COULEURS.bordure);

  // --------------------------------------------------------------------------
  // PAGE 2 — circonstances, croquis, observations, signatures
  // --------------------------------------------------------------------------
  doc.addPage();
  p.y = MARGE;

  p.y += section(12, "Circonstances de l'accident", "ظروف الحادث", p.y);

  p.normale(6.6, COULEURS.attenue);
  p.ligne(
    L(
      "Cocher chaque case utile pour préciser le croquis. Reporter le nombre total de cases cochées.",
      "ضع علامة في كل خانة مفيدة لتوضيح الرسم. اكتب العدد الإجمالي للخانات المؤشر عليها."
    ),
    X0,
    p.y,
    W
  );
  p.y += 11;

  // Tableau : [A] | libellé bilingue | [B]
  const colCase = 26;
  const yTitres = p.y;
  doc.rect(X0, yTitres, W, 13).fill(COULEURS.encre);
  p.grasseFr(7.5, COULEURS.blanc);
  doc.text("A", X0, yTitres + 3.5, { width: colCase, align: "center", lineBreak: false });
  doc.text("B", X0 + W - colCase, yTitres + 3.5, { width: colCase, align: "center", lineBreak: false });
  // Chaque langue avec SA police : un seul doc.text() mélangeant les deux
  // sortait l'arabe en caractères latins arbitraires.
  const wTitre = W - colCase * 2;
  const demiTitre = wTitre / 2;
  if (rtl) {
    p.grasseAr(7, COULEURS.blanc);
    p.ligneDir("الظروف", X0 + colCase + demiTitre, yTitres + 2.6, demiTitre - 8, true, false);
    p.grasseFr(6.6, COULEURS.blanc);
    doc.text("CIRCONSTANCES", X0 + colCase, yTitres + 4, { width: demiTitre, align: "center", lineBreak: false });
  } else {
    p.grasseFr(6.6, COULEURS.blanc);
    doc.text("CIRCONSTANCES", X0 + colCase, yTitres + 4, { width: demiTitre, align: "center", lineBreak: false });
    p.grasseAr(7, COULEURS.blanc);
    p.ligneDir("الظروف", X0 + colCase + demiTitre + 8, yTitres + 2.6, demiTitre - 8, true, false);
  }
  p.y = yTitres + 13;

  const hLigne = 18.5;
  const xLabel = X0 + colCase;
  const wLabel = W - colCase * 2;

  CIRCONSTANCES_CONSTAT.forEach((c, index) => {
    const y = p.y;
    const cocheA = donnees.A.circonstances.includes(c.id);
    const cocheB = donnees.B.circonstances.includes(c.id);

    if (index % 2 === 1) doc.rect(X0, y, W, hLigne).fill(COULEURS.surface);
    doc.rect(X0, y, W, hLigne).lineWidth(0.4).stroke(COULEURS.bordure);
    doc.moveTo(xLabel, y).lineTo(xLabel, y + hLigne).lineWidth(0.4).stroke(COULEURS.bordure);
    doc.moveTo(X0 + W - colCase, y).lineTo(X0 + W - colCase, y + hLigne).lineWidth(0.4).stroke(COULEURS.bordure);

    caseAcocher(p, X0 + colCase / 2 - 5, y + 3.5, cocheA, 10);
    caseAcocher(p, X0 + W - colCase / 2 - 5, y + 3.5, cocheB, 10);

    // Numéro imprimé, puis le libellé dans les deux langues.
    p.grasseFr(6.2, COULEURS.marqueTexte);
    doc.text(
      String(c.numero),
      rtl ? xLabel + wLabel - 12 : xLabel + 4,
      y + 2.6,
      { width: 10, align: rtl ? "right" : "left", lineBreak: false }
    );

    const xTxt = rtl ? xLabel + 4 : xLabel + 16;
    const wTxt = wLabel - 20;
    if (rtl) {
      p.grasseAr(6.8, COULEURS.encre);
      p.ligneDir(c.label.ar, xTxt, y + 1.8, wTxt, true);
      p.normaleFr(6.2, COULEURS.attenue);
      p.ligneDir(c.label.fr, xTxt, y + 9.8, wTxt, false);
    } else {
      p.grasseFr(6.8, COULEURS.encre);
      p.ligneDir(c.label.fr, xTxt, y + 1.8, wTxt, false);
      p.normaleAr(6.6, COULEURS.attenue);
      p.ligneDir(c.label.ar, xTxt, y + 9.8, wTxt, true);
    }

    p.y += hLigne;
  });

  // Totaux (le formulaire papier demande de reporter le nombre de cases).
  const yTotal = p.y;
  doc.rect(X0, yTotal, W, 15).fill(COULEURS.surface);
  doc.rect(X0, yTotal, W, 15).lineWidth(0.6).stroke(COULEURS.bordure);
  p.grasseFr(8.5, COULEURS.marqueTexte);
  doc.text(String(nombreCasesCochees(donnees.A)), X0, yTotal + 4, { width: colCase, align: "center", lineBreak: false });
  doc.text(String(nombreCasesCochees(donnees.B)), X0 + W - colCase, yTotal + 4, {
    width: colCase,
    align: "center",
    lineBreak: false,
  });
  p.grasseFr(6.4, COULEURS.encre);
  doc.text(
    "Nombre de cases marquées",
    xLabel,
    yTotal + 2.5,
    { width: wLabel, align: "center", lineBreak: false }
  );
  p.grasseAr(6.6, COULEURS.encre);
  p.ligneDir("عدد الخانات المؤشر عليها", xLabel, yTotal + 8.4, wLabel, true, false);
  p.y = yTotal + 20;

  // --- Case 13 : croquis ----------------------------------------------------
  p.y += section(13, "Croquis de l'accident au moment du choc", "رسم تخطيطي للحادث لحظة الصدم", p.y);

  const hCroquis = 150;
  cadre(X0, p.y, W, hCroquis, COULEURS.blanc);
  if (donnees.croquis) {
    try {
      const base64 = donnees.croquis.includes(",") ? donnees.croquis.split(",")[1] : donnees.croquis;
      doc.image(Buffer.from(base64, "base64"), X0 + 4, p.y + 4, {
        fit: [W - 8, hCroquis - 8],
        align: "center",
        valign: "center",
      });
    } catch {
      // Croquis illisible : le cadre reste vide, le document reste valide.
      p.normale(7, COULEURS.attenue);
      p.ligne(L("Croquis illisible.", "الرسم غير قابل للقراءة."), X0 + 6, p.y + 6, W - 12);
    }
  } else {
    p.normale(7, COULEURS.attenue);
    p.ligneCentree(
      L("Préciser : tracé des voies, direction des véhicules, position au moment du choc, signalisation.",
        "حدد: مسار الطرق، اتجاه المركبات، الوضعية لحظة الصدم، علامات التشوير."),
      X0 + 6,
      p.y + hCroquis / 2 - 4,
      W - 12
    );
  }
  p.y += hCroquis + 8;

  // --- Case 14 : observations ----------------------------------------------
  p.y += section(14, "Observations", "ملاحظات", p.y);
  const yObs = p.y;
  const hObs = 44;
  cadre(xA, yObs, largeurCol, hObs);
  cadre(xB, yObs, largeurCol, hObs);
  p.grasseFr(6.4, COULEURS.attenue);
  doc.text("A", xA + 4, yObs + 3, { lineBreak: false });
  doc.text("B", xB + 4, yObs + 3, { lineBreak: false });
  p.normale(7, COULEURS.encre);
  p.paragraphe(donnees.A.observations.trim() || "—", xA + 4, yObs + 13, largeurCol - 8, 9.5);
  p.paragraphe(donnees.B.observations.trim() || "—", xB + 4, yObs + 13, largeurCol - 8, 9.5);
  p.y = yObs + hObs + 8;

  // --- Case 15 : signatures -------------------------------------------------
  p.y += section(15, "Signature des conducteurs", "توقيع السائقين", p.y);
  const ySign = p.y;
  const hSign = 72;

  function blocSignature(partie: PartieConstat, x: number, lettre: string): void {
    cadre(x, ySign, largeurCol, hSign, COULEURS.blanc);
    p.grasseFr(7, COULEURS.encre);
    doc.text(lettre, x + 5, ySign + 4, { lineBreak: false });
    const nom = `${partie.conducteurNom} ${partie.conducteurPrenom}`.trim();
    if (nom) {
      p.normale(6.6, COULEURS.attenue);
      p.ligne(nom, x + 16, ySign + 4.5, largeurCol - 22);
    }
    if (partie.signature) {
      try {
        const base64 = partie.signature.includes(",") ? partie.signature.split(",")[1] : partie.signature;
        doc.image(Buffer.from(base64, "base64"), x + 6, ySign + 16, {
          fit: [largeurCol - 12, hSign - 24],
          align: "center",
          valign: "center",
        });
      } catch {
        /* signature illisible : cadre vide */
      }
    } else {
      p.normale(6.6, COULEURS.attenue);
      p.ligneCentree(L("Non signé", "غير موقع"), x + 6, ySign + hSign / 2, largeurCol - 12);
    }
  }

  blocSignature(donnees.A, xA, "A");
  blocSignature(donnees.B, xB, "B");
  p.y = ySign + hSign + 6;

  // --- Pied de page ---------------------------------------------------------
  // ⚠️ Rester au-dessus du maxY de pdfkit (sinon page blanche ajoutée).
  const yPied = Math.min(p.y + 4, p.hauteurPage - MARGE - 22);
  doc.moveTo(X0, yPied).lineTo(X0 + W, yPied).lineWidth(0.5).stroke(COULEURS.bordure);

  const dateEdition = options.dateEdition ?? new Date();
  const editionTexte = new Intl.DateTimeFormat(rtl ? "ar-MA" : "fr-MA", {
    timeZone: "Africa/Casablanca",
    dateStyle: "short",
    timeStyle: "short",
  }).format(dateEdition);

  p.normale(6, COULEURS.attenue);
  p.ligne(
    [options.agence?.nom, options.agence?.ville, options.agence?.telephone].filter(Boolean).join(" — "),
    X0,
    yPied + 4,
    W * 0.6
  );
  p.normale(6, COULEURS.attenue);
  p.ligne(
    `${L("Édité le", "حُرر في")} ${editionTexte}`,
    X0 + W * 0.6,
    yPied + 4,
    W * 0.4,
    true
  );
  p.normale(5.6, COULEURS.attenue);
  p.ligne(
    L(
      "Document de travail — à adresser à l'assureur dans le délai légal (loi 17-99).",
      "وثيقة عمل — ترسل إلى شركة التأمين داخل الأجل القانوني (القانون 17.99)."
    ),
    X0,
    yPied + 12,
    W
  );

  doc.end();
  return termine;
}

export { policesArabesDisponibles };
