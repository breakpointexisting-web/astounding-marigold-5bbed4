import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DispatchTicket } from "@/components/cockpit/dispatch-ticket";
import { describe, expect, it } from "vitest";
import { rankDispatchMovements } from "@/lib/cockpit/dispatch-movements";
import type { MovementRow } from "@/lib/cockpit/dashboard-types";

const now = "2026-12-19T12:00:00Z";
const row = (id: string, at: string, offsetDays = 0): MovementRow => ({
  id, at, offsetDays, kind: "return", vehicle: "Clio", plate: "", client: "", phone: "",
  status: { tone: "warning", label: { fr: "Retour attendu", ar: "عودة منتظرة" } },
});

describe("dispatch movement order", () => {
  it("features the earliest upcoming movement before past and overdue entries", () => {
    const before = row("past", "2026-12-19T11:59:00Z");
    const due = row("due", "2026-12-19T12:00:00Z");
    const later = row("later", "2026-12-19T14:00:00Z");
    const late = row("late", "2026-12-18T15:00:00Z", -1);
    expect(rankDispatchMovements([late, later, before, due], now).map(({ row, state }) => [row.id, state]))
      .toEqual([["due", "upcoming"], ["later", "upcoming"], ["past", "past"], ["late", "late"]]);
  });

  it("keeps past and overdue entries accessible without classifying them as upcoming", () => {
    const happened = row("elapsed", "2026-12-19T11:59:00Z");
    const late = row("late", "2026-12-18T15:00:00Z", -1);
    expect(rankDispatchMovements([late, happened], now).map(({ state }) => state)).toEqual(["past", "late"]);
    expect(rankDispatchMovements([], now)).toEqual([]);
  });
});

describe("dispatch ticket presentation", () => {
  const render = (rows: MovementRow[], counts: [number | null, number | null, number | null], partial = false) =>
    renderToStaticMarkup(createElement(DispatchTicket, { rows, now, lang: "fr", counts, partial, onOpen: () => {}, agenda: null }));

  it("distinguishes an elapsed active return from a civil-day overdue return", () => {
    const elapsed = row("elapsed", "2026-12-19T11:59:00Z");
    expect(render([elapsed], [0, 1, 0])).toContain("Retour en attente");
    expect(render([elapsed], [0, 1, 0])).not.toContain("Prochain mouvement");
    const late = row("late", "2026-12-18T11:59:00Z", -1);
    expect(render([late], [0, 0, 1])).toContain("Retour en retard");
  });

  it("only confirms an empty day when both of today’s counters are known to be zero", () => {
    expect(render([], [0, 0, 0])).toContain("Aucun mouvement aujourd’hui");
    expect(render([], [0, 0, 1])).toContain("Un retour en retard reste à traiter.");
    expect(render([], [0, 0, 2])).toContain("2 retours en retard restent à traiter.");
    expect(render([], [0, 0, 2], true)).toContain("Aperçu incomplet");
    expect(render([], [0, 0, 2], true)).not.toContain("Aucun mouvement");
    expect(render([], [3, 0, 0], true)).toContain("<dd>3</dd>");
    const unavailable = render([], [null, 0, 0], true);
    expect(unavailable).toContain("Aperçu incomplet");
    expect(unavailable).toContain("<dd>—</dd>");
    expect(unavailable).not.toContain("Aucun mouvement aujourd’hui");
  });

  it("n’active la présentation compacte que si tous les mouvements sont connus et absents", () => {
    expect(render([], [0, 0, 0])).toContain('data-clear="true"');
    expect(render([], [0, 0, 1])).not.toContain('data-clear="true"');
    expect(render([], [null, 0, 0], true)).not.toContain('data-clear="true"');
    expect(render([], [0, 0, 0], true)).not.toContain('data-clear="true"');
    expect(render([row("unknown-time", "")], [0, 0, 0])).not.toContain('data-clear="true"');
  });

  it("labels future dates without equating the featured movement to today’s totals", () => {
    const html = render([row("tomorrow", "2026-12-20T14:00:00Z", 1)], [0, 0, 1]);
    expect(html).toContain("Prochain mouvement");
    expect(html).toContain('aria-label="Aujourd’hui"');
    expect(html).toContain('aria-label="Retours en retard antérieurs"');
    expect(html).not.toContain("Heure prévue dépassée");
  });

  it("retains an elapsed departure as a task to confirm", () => {
    const departure = { ...row("departure", "2026-12-19T11:59:00Z"), kind: "departure" as const };
    const html = render([departure], [1, 0, 0]);
    expect(html).toContain("Départ à confirmer");
    expect(html).not.toContain("Prochain mouvement");
  });

  it("keeps the reservation action when no phone number is provided", () => {
    const html = render([row("no-contact", now)], [0, 1, 0]);
    expect(html).toContain("Ouvrir la réservation");
    expect(html).not.toContain('href="tel:');
    expect(html).not.toContain("WhatsApp");
  });

  it("identifies the next scheduled movement and keeps the pager on the preview", () => {
    const html = render([row("next", now), row("later", "2026-12-19T14:00:00Z")], [0, 2, 0]);
    expect(html).toContain("Prochain mouvement");
    expect(html).toContain("Mouvement 1 sur 2");
  });
});


it("ne présente pas un solde inconnu comme zéro et conserve les coordonnées du mouvement", () => {
  const movement = { ...row("contact", now), client: "Client Test", phone: "0612345678", balance: undefined };
  const html = renderToStaticMarkup(createElement(DispatchTicket, { rows: [movement], now, lang: "fr", counts: [0, 1, 0], partial: false, onOpen: () => {}, agenda: null }));
  expect(html).toContain('href="tel:0612345678"');
  expect(html).toContain('href="https://wa.me/212612345678?text=');
  expect(html).not.toContain("0 MAD");
  expect(html).toContain("Ouvrir la réservation");
});

it("ne fabrique pas une heure lorsque la date d’un mouvement est invalide", () => {
  const unknown = row("unknown-time", "");
  expect(rankDispatchMovements([unknown], now)).toEqual([]);
  const html = renderToStaticMarkup(createElement(DispatchTicket, { rows: [unknown], now, lang: "fr", counts: [0, 1, 0], partial: true, onOpen: () => {}, agenda: null }));
  expect(html).toContain("Aperçu incomplet");
  expect(html).not.toContain("00:00");
  expect(html).not.toContain("Aucun mouvement aujourd’hui");
});


it("affiche les initiales du client et distingue un solde nul d’un solde inconnu", () => {
  const movement = { ...row("known", now), client: "Omar Fassi", balance: 0 };
  const html = renderToStaticMarkup(createElement(DispatchTicket, { rows: [movement], now, lang: "fr", counts: [0, 1, 0], partial: false, onOpen: () => {}, agenda: null }));
  expect(html).toContain("Omar Fassi");
  expect(html).toContain(">OF</span>");
  expect(html).toContain('class="dispatch-ticket-balance" data-clear="true"');
  expect(html).toContain("0 MAD");
});


it("affiche le retard d’un départ et garde distincts les retours en retard", () => {
  const departure = { ...row("departure", "2026-12-19T09:39:00Z"), kind: "departure" as const };
  const html = renderToStaticMarkup(createElement(DispatchTicket, { rows: [departure], now, lang: "fr", counts: [1, 0, 0], partial: false, onOpen: () => {}, agenda: null }));
  expect(html).toContain("Prévu à");
  expect(html).toContain("09:39</time> · en retard de 2 h 21");
  expect(html).toContain('data-late="true"');
  expect(html).toContain("Retours en retard");
});

it("renvoie vers les actions prioritaires au lieu de répéter un mouvement déjà détaillé", () => {
  const movement = { ...row("123", "2026-12-19T09:39:00Z"), kind: "departure" as const, client: "Client Test", phone: "0612345678" };
  const action = { id: "dep-123", recordId: "123", kind: "late_departure" as const, severity: "high" as const, title: "Clio", detail: { fr: "Départ", ar: "مغادرة" }, action: "open" as const, actionLabel: { fr: "Ouvrir", ar: "فتح" }, target: "reservations" };
  const html = renderToStaticMarkup(createElement(DispatchTicket, { rows: [movement], now, lang: "fr", counts: [1, 0, 0], partial: false, onOpen: () => {}, onLocateAction: () => {}, handledActions: [action], agenda: null }));
  expect(html).toContain("Aucun autre mouvement à venir");
  expect(html).toContain("Le départ en retard est détaillé dans les actions prioritaires.");
  expect(html).not.toContain('class="dispatch-ticket-manifest"');
  expect(html).not.toContain("Client Test");
  // Un autre mouvement du jour reste présenté normalement.
  const next = { ...row("456", "2026-12-19T16:00:00Z"), client: "Autre Client" };
  const withNext = renderToStaticMarkup(createElement(DispatchTicket, { rows: [movement, next], now, lang: "fr", counts: [1, 1, 0], partial: false, onOpen: () => {}, onLocateAction: () => {}, handledActions: [action], agenda: null }));
  expect(withNext).toContain("Autre Client");
  expect(withNext).not.toContain("Client Test");
});
