// Moteur d'analyse PassBat (prototype). Entrée : relevé CSV d'un trajet de ~15 min.
// Colonnes : t_s, courant_A (>0 décharge), temp_C, bloc_01_V … bloc_NN_V.
// Méthode : pour chaque bloc, régression linéaire V = OCV − R·I  →  R (résistance interne apparente).
// Les seuils sont PROVISOIRES (à calibrer sur 30 véhicules réels, voir README).
(function (global) {
  "use strict";
  const SEUILS = {
    surveiller: 1.2, // R_bloc / R_médiane au-delà : « à surveiller »
    faible: 1.5, // au-delà : « faible »
    tempMin: 15, tempMax: 45, // test refusé hors de cette plage (°C)
    courantMin: 60, // il faut au moins un pic de décharge de 60 A pour estimer R
    blocsMaxReparation: 3, // au-delà : remplacement du pack conseillé
  };

  function lireCsv(texte) {
    const lignes = texte.trim().split(/\r?\n/);
    const entete = lignes[0].split(",").map((s) => s.trim());
    const iT = entete.indexOf("t_s"), iI = entete.indexOf("courant_A"), iTemp = entete.indexOf("temp_C");
    const iBlocs = entete.map((h, i) => (/^bloc_\d+_V$/.test(h) ? i : -1)).filter((i) => i >= 0);
    if (iT < 0 || iI < 0 || iBlocs.length < 2) throw new Error("Format CSV non reconnu (t_s, courant_A, bloc_XX_V attendus).");
    const rows = lignes.slice(1).map((l) => {
      const c = l.split(",").map(Number);
      return { t: c[iT], i: c[iI], temp: iTemp >= 0 ? c[iTemp] : NaN, v: iBlocs.map((k) => c[k]) };
    });
    return { rows, nBlocs: iBlocs.length };
  }

  function mediane(a) {
    const s = [...a].sort((x, y) => x - y), m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  }

  function regression(xs, ys) {
    const n = xs.length, mx = xs.reduce((a, b) => a + b, 0) / n, my = ys.reduce((a, b) => a + b, 0) / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let k = 0; k < n; k++) { const dx = xs[k] - mx, dy = ys[k] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
    const pente = sxy / sxx;
    return { pente, ordonnee: my - pente * mx, r2: (sxy * sxy) / (sxx * syy) };
  }

  function analyser(texteCsv) {
    const { rows, nBlocs } = lireCsv(texteCsv);
    const I = rows.map((r) => r.i);
    const temps = rows.map((r) => r.temp).filter((x) => !isNaN(x));
    const alertes = [];
    const tMoy = temps.length ? temps.reduce((a, b) => a + b, 0) / temps.length : NaN;
    if (!isNaN(tMoy) && (tMoy < SEUILS.tempMin || tMoy > SEUILS.tempMax))
      alertes.push(`Température moyenne ${tMoy.toFixed(1)} °C hors plage ${SEUILS.tempMin}–${SEUILS.tempMax} °C : test non valide.`);
    const iMax = Math.max(...I);
    if (iMax < SEUILS.courantMin)
      alertes.push(`Pic de courant ${iMax.toFixed(0)} A < ${SEUILS.courantMin} A : accélérer plus franchement pendant le trajet.`);

    const blocs = [];
    for (let b = 0; b < nBlocs; b++) {
      const reg = regression(I, rows.map((r) => r.v[b]));
      blocs.push({ n: b + 1, r: -reg.pente, ocv: reg.ordonnee, r2: reg.r2 });
    }
    const rMed = mediane(blocs.map((b) => b.r));
    blocs.forEach((b) => {
      b.ratio = b.r / rMed;
      b.etat = b.ratio > SEUILS.faible ? "faible" : b.ratio > SEUILS.surveiller ? "surveiller" : "bon";
    });
    const faibles = blocs.filter((b) => b.etat === "faible").map((b) => b.n);
    const surveiller = blocs.filter((b) => b.etat === "surveiller").map((b) => b.n);
    const rMax = Math.max(...blocs.map((b) => b.r));
    // Indice d'homogénéité : 100 quand tous les blocs ont la même résistance.
    const indice = Math.round(100 * Math.min(1, rMed / rMax) ** 0.5 * (1 - 0.03 * surveiller.length));

    // écart de tension entre blocs au pic de courant
    const kPic = I.indexOf(iMax);
    const vPic = rows[kPic].v;
    const ecartPicV = Math.max(...vPic) - Math.min(...vPic);

    let verdict, code;
    if (alertes.some((a) => a.includes("non valide"))) { verdict = "Test à refaire"; code = "refaire"; }
    else if (faibles.length === 0) { verdict = "Batterie saine"; code = "saine"; }
    else if (faibles.length <= SEUILS.blocsMaxReparation) { verdict = "Réparable bloc par bloc"; code = "reparable"; }
    else { verdict = "Remplacement du pack conseillé"; code = "remplacer"; }

    return {
      nBlocs, dureeS: rows[rows.length - 1].t - rows[0].t, tMoy, iMax, ecartPicV,
      rMedOhm: rMed, blocs, faibles, surveiller, indice, verdict, code, alertes, rows,
    };
  }

  async function empreinte(texte) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texte));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  }

  const api = { analyser, empreinte, SEUILS, lireCsv };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else global.PassBatMoteur = api;
})(typeof window !== "undefined" ? window : globalThis);
