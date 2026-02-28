/* ══════════════════════════════════════════════════════════
   STEUERRECHNER 2026 — German Tax Calculation Engine
   ══════════════════════════════════════════════════════════ */

const Steuer2026 = (() => {
  'use strict';

  // Usar SteuerConstants global si existe, o local para Node
  const st = typeof window !== 'undefined' ? window.SteuerConstants : require('./steuer-constants');
  const CONST = st.CONST;
  const einkommensteuer = st.einkommensteuer;
  const BUNDESLAENDER = st.BUNDESLAENDER;

  function lohnsteuer(params) {
    const {
      bruttoJahr,
      steuerklasse = 1,
      kirchensteuer = false,
      bundesland = 'Nordrhein-Westfalen',
      kinderfreibetrag = 0,
      steuerfreibetrag = 0,
      geldwerterVorteil = 0,
    } = params;

    const brutto = bruttoJahr + geldwerterVorteil * 12;
    const isSplitting = steuerklasse === 3 || steuerklasse === 4;
    const isPartnerLow = steuerklasse === 5;
    const isStKl6 = steuerklasse === 6;

    const werbungskosten = isStKl6 ? 0 : CONST.WERBUNGSKOSTEN_PAUSCHALE;
    const sonderausgaben = isStKl6 ? 0 : CONST.SONDERAUSGABEN_PAUSCHALE;

    const bbgRvJahr = CONST.BBG_RV_MONAT * 12;
    const rvBrutto = Math.min(brutto, bbgRvJahr);
    const vorsorgeRV = rvBrutto * (CONST.RV_SATZ / 2);

    const bbgKvJahr = CONST.BBG_KV_MONAT * 12;
    const kvBrutto = Math.min(brutto, bbgKvJahr);
    const vorsorgeKV = kvBrutto * ((CONST.KV_SATZ + CONST.KV_ZUSATZ_DEFAULT) / 2);

    const vorsorgepauschale = vorsorgeRV + vorsorgeKV;
    let zvE = brutto - werbungskosten - sonderausgaben - vorsorgepauschale - steuerfreibetrag;
    const kinderfreibetragJahr = kinderfreibetrag * CONST.KINDERFREIBETRAG;

    let lstJahr;
    if (steuerklasse === 3) {
      zvE = Math.max(0, zvE);
      lstJahr = einkommensteuer(zvE / 2) * 2;
    } else if (steuerklasse === 5) {
      zvE = Math.max(0, zvE);
      lstJahr = einkommensteuer(zvE);
    } else if (steuerklasse === 2) {
      zvE = Math.max(0, zvE - 4260);
      lstJahr = einkommensteuer(zvE);
    } else if (steuerklasse === 6) {
      zvE = Math.max(0, brutto - vorsorgepauschale);
      lstJahr = einkommensteuer(zvE);
    } else {
      zvE = Math.max(0, zvE);
      lstJahr = einkommensteuer(zvE);
    }

    const soliFreigrenze = (steuerklasse === 3)
      ? CONST.SOLI_FREIGRENZE_VERHEIRATET
      : CONST.SOLI_FREIGRENZE;

    const zvEFuerSoli = Math.max(0, zvE - kinderfreibetragJahr);
    let lstFuerSoli;
    if (steuerklasse === 3) {
      lstFuerSoli = einkommensteuer(zvEFuerSoli / 2) * 2;
    } else {
      lstFuerSoli = einkommensteuer(zvEFuerSoli);
    }

    let soli = 0;
    if (lstFuerSoli > soliFreigrenze) {
      soli = lstFuerSoli * CONST.SOLI_SATZ;
      const milderung = (lstFuerSoli - soliFreigrenze) * 0.119;
      soli = Math.min(soli, milderung);
    }
    soli = Math.floor(soli * 100) / 100;

    let kist = 0;
    if (kirchensteuer) {
      const kistSatz = CONST.KIRCHENSTEUER[bundesland] || 0.09;
      let lstFuerKist;
      if (steuerklasse === 3) {
        lstFuerKist = einkommensteuer(Math.max(0, zvE - kinderfreibetragJahr) / 2) * 2;
      } else {
        lstFuerKist = einkommensteuer(Math.max(0, zvE - kinderfreibetragJahr));
      }
      kist = lstFuerKist * kistSatz;
    }
    kist = Math.floor(kist * 100) / 100;

    return {
      lohnsteuer: Math.round(lstJahr * 100) / 100,
      soli: soli,
      kirchensteuer: kist,
      steuerGesamt: Math.round((lstJahr + soli + kist) * 100) / 100,
    };
  }

  function sozialversicherung(params) {
    const {
      bruttoMonat,
      bundesland = 'Nordrhein-Westfalen',
      krankenversicherung = 'gesetzlich',
      kvZusatzbeitrag = CONST.KV_ZUSATZ_DEFAULT,
      pkvBeitrag = 0,
      arbeitgeberzuschussPKV = true,
      rentenversichert = true,
      arbeitslosenversichert = true,
      kinderAnzahl = 0,
      hatKinder = false,
      alter = 30,
    } = params;

    const isSachsen = bundesland === 'Sachsen';
    const result = {
      kv: { an: 0, ag: 0 },
      pv: { an: 0, ag: 0 },
      rv: { an: 0, ag: 0 },
      av: { an: 0, ag: 0 },
      summeAN: 0,
      summeAG: 0,
    };

    if (krankenversicherung === 'gesetzlich' || krankenversicherung === 'freiwillig') {
      const basisKV = Math.min(bruttoMonat, CONST.BBG_KV_MONAT);
      const kvAnSatz = (CONST.KV_SATZ / 2) + (kvZusatzbeitrag / 2);
      const kvAgSatz = (CONST.KV_SATZ / 2) + (kvZusatzbeitrag / 2);
      result.kv.an = round2(basisKV * kvAnSatz);
      result.kv.ag = round2(basisKV * kvAgSatz);
    } else if (krankenversicherung === 'privat') {
      result.kv.an = round2(pkvBeitrag);
      if (arbeitgeberzuschussPKV) {
        const maxAGZuschuss = Math.min(bruttoMonat, CONST.BBG_KV_MONAT) *
          ((CONST.KV_SATZ / 2) + (CONST.KV_ZUSATZ_DEFAULT / 2));
        result.kv.ag = round2(Math.min(pkvBeitrag / 2, maxAGZuschuss));
      }
    }

    if (krankenversicherung !== 'privat') {
      const basisPV = Math.min(bruttoMonat, CONST.BBG_KV_MONAT);
      let pvAnRate;
      if (!hatKinder && alter >= 23) {
        pvAnRate = CONST.PV_AN_RATE.kinderlos;
      } else if (kinderAnzahl <= 1) {
        pvAnRate = CONST.PV_AN_RATE.kinder_1;
      } else if (kinderAnzahl === 2) {
        pvAnRate = CONST.PV_AN_RATE.kinder_2;
      } else if (kinderAnzahl === 3) {
        pvAnRate = CONST.PV_AN_RATE.kinder_3;
      } else if (kinderAnzahl === 4) {
        pvAnRate = CONST.PV_AN_RATE.kinder_4;
      } else {
        pvAnRate = CONST.PV_AN_RATE.kinder_5plus;
      }

      if (isSachsen) pvAnRate += CONST.PV_SACHSEN_AN_EXTRA;
      result.pv.an = round2(basisPV * pvAnRate);
      result.pv.ag = round2(basisPV * (CONST.PV_SATZ - pvAnRate));
    }

    if (rentenversichert) {
      const basisRV = Math.min(bruttoMonat, CONST.BBG_RV_MONAT);
      result.rv.an = round2(basisRV * (CONST.RV_SATZ / 2));
      result.rv.ag = round2(basisRV * (CONST.RV_SATZ / 2));
    }

    if (arbeitslosenversichert) {
      const basisAV = Math.min(bruttoMonat, CONST.BBG_RV_MONAT);
      result.av.an = round2(basisAV * (CONST.AV_SATZ / 2));
      result.av.ag = round2(basisAV * (CONST.AV_SATZ / 2));
    }

    result.summeAN = round2(result.kv.an + result.pv.an + result.rv.an + result.av.an);
    result.summeAG = round2(result.kv.ag + result.pv.ag + result.rv.ag + result.av.ag);

    return result;
  }

  function bruttoNetto(input) {
    const {
      brutto,
      zeitraum = 'monat',
      steuerklasse = 1,
      bundesland = 'Nordrhein-Westfalen',
      kirchensteuer = false,
      krankenversicherung = 'gesetzlich',
      kvZusatzbeitrag = CONST.KV_ZUSATZ_DEFAULT,
      pkvBeitrag = 0,
      arbeitgeberzuschussPKV = true,
      rentenversichert = true,
      arbeitslosenversichert = true,
      hatKinder = false,
      kinderfreibetrag = 0,
      kinderUnter25 = 0,
      alter = 30,
      steuerfreibetrag = 0,
      geldwerterVorteil = 0,
    } = input;

    const bruttoMonat = zeitraum === 'jahr' ? brutto / 12 : brutto;
    const bruttoJahr = zeitraum === 'jahr' ? brutto : brutto * 12;

    const steuern = lohnsteuer({
      bruttoJahr,
      steuerklasse,
      kirchensteuer,
      bundesland,
      kinderfreibetrag,
      steuerfreibetrag,
      geldwerterVorteil,
    });

    const steuerMonat = {
      lohnsteuer: round2(steuern.lohnsteuer / 12),
      soli: round2(steuern.soli / 12),
      kirchensteuer: round2(steuern.kirchensteuer / 12),
      gesamt: round2(steuern.steuerGesamt / 12),
    };

    const sv = sozialversicherung({
      bruttoMonat: bruttoMonat + geldwerterVorteil,
      bundesland,
      krankenversicherung,
      kvZusatzbeitrag,
      pkvBeitrag,
      arbeitgeberzuschussPKV,
      rentenversichert,
      arbeitslosenversichert,
      kinderAnzahl: kinderUnter25,
      hatKinder,
      alter,
    });

    const abzuegeMonat = round2(steuerMonat.gesamt + sv.summeAN);
    const nettoMonat = round2(bruttoMonat - abzuegeMonat);
    const nettoJahr = round2(nettoMonat * 12);

    return {
      input: { bruttoMonat, bruttoJahr, geldwerterVorteil, steuerklasse, bundesland },
      steuern: {
        lohnsteuer: steuerMonat.lohnsteuer,
        soli: steuerMonat.soli,
        kirchensteuer: steuerMonat.kirchensteuer,
        gesamt: steuerMonat.gesamt,
        lohnsteuerJahr: steuern.lohnsteuer,
        soliJahr: steuern.soli,
        kirchensteuerJahr: steuern.kirchensteuer,
        gesamtJahr: steuern.steuerGesamt,
      },
      sozialversicherung: {
        kv: sv.kv.an,
        pv: sv.pv.an,
        rv: sv.rv.an,
        av: sv.av.an,
        gesamt: sv.summeAN,
        agKV: sv.kv.ag,
        agPV: sv.pv.ag,
        agRV: sv.rv.ag,
        agAV: sv.av.ag,
        agGesamt: sv.summeAG,
      },
      ergebnis: {
        bruttoMonat,
        bruttoJahr,
        nettoMonat,
        nettoJahr,
        abzuegeMonat,
        abzuegeJahr: round2(abzuegeMonat * 12),
        steuerquote: bruttoMonat > 0 ? round2(steuerMonat.gesamt / bruttoMonat * 100) : 0,
        svQuote: bruttoMonat > 0 ? round2(sv.summeAN / bruttoMonat * 100) : 0,
        nettoQuote: bruttoMonat > 0 ? round2(nettoMonat / bruttoMonat * 100) : 0,
      },
    };
  }

  function round2(n) { return Math.round(n * 100) / 100; }

  function formatEuro(n, decimals = 2) {
    return n.toLocaleString('de-DE', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + ' €';
  }

  function formatProzent(n, decimals = 1) {
    return n.toLocaleString('de-DE', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) + ' %';
  }

  return {
    CONST,
    BUNDESLAENDER,
    einkommensteuer,
    lohnsteuer,
    sozialversicherung,
    bruttoNetto,
    formatEuro,
    formatProzent,
  };
})();

if (typeof window !== 'undefined') window.Steuer2026 = Steuer2026;
if (typeof module !== 'undefined') module.exports = Steuer2026;
