/* ══════════════════════════════════════════════════════════
   STEUER-CONSTANTS — Datos Fiscales y Tarifas
   ══════════════════════════════════════════════════════════ */

const SteuerConstants = (() => {
    'use strict';

    const CONST = Object.freeze({
        YEAR: 2026,

        // Grundfreibetrag §32a EStG
        GRUNDFREIBETRAG: 12348,

        // Kinderfreibetrag
        KINDERFREIBETRAG: 9756,

        // Einkommensteuertarif §32a — zone boundaries
        TARIF_ZONE2_BIS: 17005,
        TARIF_ZONE3_BIS: 66760,
        TARIF_ZONE4_BIS: 277825,

        // Einkommensteuertarif §32a — coefficients
        TARIF_ZONE2_A: 922.98,
        TARIF_ZONE2_B: 1400,
        TARIF_ZONE3_A: 181.19,
        TARIF_ZONE3_B: 2397,
        TARIF_ZONE3_C: 1025.38,
        TARIF_ZONE4_SATZ: 0.42,
        TARIF_ZONE4_ABZUG: 10636.31,
        TARIF_ZONE5_SATZ: 0.45,
        TARIF_ZONE5_ABZUG: 18971.06,

        // Solidaritätszuschlag
        SOLI_SATZ: 0.055,
        SOLI_FREIGRENZE: 18130,
        SOLI_FREIGRENZE_VERHEIRATET: 36260,

        // Kirchensteuer by Bundesland
        KIRCHENSTEUER: {
            'Baden-Württemberg': 0.08,
            'Bayern': 0.08,
            'Berlin': 0.09,
            'Brandenburg': 0.09,
            'Bremen': 0.09,
            'Hamburg': 0.09,
            'Hessen': 0.09,
            'Mecklenburg-Vorpommern': 0.09,
            'Niedersachsen': 0.09,
            'Nordrhein-Westfalen': 0.09,
            'Rheinland-Pfalz': 0.09,
            'Saarland': 0.09,
            'Sachsen': 0.09,
            'Sachsen-Anhalt': 0.09,
            'Schleswig-Holstein': 0.09,
            'Thüringen': 0.09,
        },

        // ── Sozialversicherung 2026 ──
        BBG_KV_MONAT: 5812.50,
        BBG_RV_MONAT: 8450.00,

        KV_SATZ: 0.146,
        KV_ZUSATZ_DEFAULT: 0.029,
        PV_SATZ: 0.036,
        RV_SATZ: 0.186,
        AV_SATZ: 0.026,

        // Pflegeversicherung
        PV_AN_RATE: {
            kinderlos: 0.023,
            kinder_1: 0.017,
            kinder_2: 0.0145,
            kinder_3: 0.012,
            kinder_4: 0.0095,
            kinder_5plus: 0.007,
        },

        PV_SACHSEN_AN_EXTRA: 0.005,
        MINIJOB_GRENZE: 556,
        VERSICHERUNGSPFLICHTGRENZE: 77400,
        WERBUNGSKOSTEN_PAUSCHALE: 1230,
        SONDERAUSGABEN_PAUSCHALE: 36,
        VORSORGE_MAX_KV: 1900,
        VORSORGE_MAX_KV_3: 3000,
        MONTHS: 12,
    });

    const BUNDESLAENDER = [
        'Baden-Württemberg', 'Bayern', 'Berlin', 'Brandenburg',
        'Bremen', 'Hamburg', 'Hessen', 'Mecklenburg-Vorpommern',
        'Niedersachsen', 'Nordrhein-Westfalen', 'Rheinland-Pfalz',
        'Saarland', 'Sachsen', 'Sachsen-Anhalt',
        'Schleswig-Holstein', 'Thüringen'
    ];

    function einkommensteuer(zvE) {
        zvE = Math.floor(zvE);
        if (zvE <= 0) return 0;

        let est;
        if (zvE <= CONST.GRUNDFREIBETRAG) {
            est = 0;
        } else if (zvE <= CONST.TARIF_ZONE2_BIS) {
            const y = (zvE - CONST.GRUNDFREIBETRAG) / 10000;
            est = (CONST.TARIF_ZONE2_A * y + CONST.TARIF_ZONE2_B) * y;
        } else if (zvE <= CONST.TARIF_ZONE3_BIS) {
            const z = (zvE - CONST.TARIF_ZONE2_BIS) / 10000;
            est = (CONST.TARIF_ZONE3_A * z + CONST.TARIF_ZONE3_B) * z + CONST.TARIF_ZONE3_C;
        } else if (zvE <= CONST.TARIF_ZONE4_BIS) {
            est = CONST.TARIF_ZONE4_SATZ * zvE - CONST.TARIF_ZONE4_ABZUG;
        } else {
            est = CONST.TARIF_ZONE5_SATZ * zvE - CONST.TARIF_ZONE5_ABZUG;
        }
        return Math.floor(est);
    }

    return { CONST, BUNDESLAENDER, einkommensteuer };
})();

if (typeof window !== 'undefined') window.SteuerConstants = SteuerConstants;
if (typeof module !== 'undefined') module.exports = SteuerConstants;
