(function () {
  "use strict";
  const DEMO = window.PASSBAT_DEMO, CFG = window.PASSBAT_CONFIG, M = window.PassBatMoteur;
  const COUL = { bon: "#279432", surveiller: "#f2b134", faible: "#c0462e" };
  let choix = { id: "demo-b", csv: DEMO["demo-b"].csv, meta: DEMO["demo-b"].meta };
  let anim = null;
  const $ = (id) => document.getElementById(id);
  const mad = (x) => x == null ? "—" : x.toLocaleString("fr-FR") + " MAD";

  // liste des véhicules
  Object.values(DEMO).forEach((d) => {
    const b = document.createElement("button");
    b.className = "vehicule" + (d.meta.id === choix.id ? " actif" : "");
    b.innerHTML = `<b>${d.meta.libelle}</b><small>${d.meta.km.toLocaleString("fr-FR")} km · VIN ${d.meta.vin} · simulé</small>`;
    b.onclick = () => {
      document.querySelectorAll(".vehicule").forEach((x) => x.classList.remove("actif"));
      b.classList.add("actif");
      choix = { id: d.meta.id, csv: d.csv, meta: d.meta };
    };
    $("liste").appendChild(b);
  });
  $("fichier").onchange = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    f.text().then((t) => {
      const vin = prompt("VIN du véhicule ?", "") || "INCONNU";
      const km = Number(prompt("Kilométrage ?", "0")) || 0;
      choix = { id: "reel", csv: t, meta: { id: "reel", libelle: f.name, vin, km, simule: false } };
      document.querySelectorAll(".vehicule").forEach((x) => x.classList.remove("actif"));
    });
  };

  function dessinerPack(etats, ecarts) {
    const n = etats.length, w = 900 / n;
    let s = `<rect x="20" y="20" width="940" height="110" rx="14" fill="#0e2a47"/>`;
    s += `<rect x="960" y="55" width="12" height="40" rx="3" fill="#0e2a47"/>`;
    for (let k = 0; k < n; k++) {
      const x = 40 + k * w, c = COUL[etats[k]] || "#8aa0b6";
      const h = 80 * Math.max(0.35, Math.min(1, 1 - (ecarts ? ecarts[k] : 0)));
      s += `<rect x="${x + 3}" y="35" width="${w - 6}" height="80" rx="6" fill="#17497a"/>`;
      s += `<rect x="${x + 3}" y="${115 - h}" width="${w - 6}" height="${h}" rx="6" fill="${c}"/>`;
      s += `<text x="${x + w / 2}" y="155" text-anchor="middle" font-size="14" fill="#5b6b7a" font-family="Poppins">B${k + 1}</text>`;
    }
    $("pack").innerHTML = s;
  }

  function dessinerCourbe(rows, jusque) {
    const cv = $("courbe"), g = cv.getContext("2d"), W = cv.width, H = cv.height;
    g.clearRect(0, 0, W, H);
    g.strokeStyle = "#d5dde6"; g.lineWidth = 1;
    for (let y = 0; y <= 4; y++) { g.beginPath(); g.moveTo(0, (H * y) / 4); g.lineTo(W, (H * y) / 4); g.stroke(); }
    const n = rows.length, sx = W / n;
    const trace = (f, min, max, coul, lw) => {
      g.strokeStyle = coul; g.lineWidth = lw; g.beginPath();
      for (let k = 0; k < jusque; k++) {
        const y = H - ((f(rows[k]) - min) / (max - min)) * H;
        k ? g.lineTo(k * sx, y) : g.moveTo(0, y);
      }
      g.stroke();
    };
    trace((r) => r.i, -60, 110, "#1f6fb2", 2);
    trace((r) => Math.max(...r.v) - Math.min(...r.v), 0, 4, "#8aa0b6", 2);
  }

  function lancer() {
    if (anim) cancelAnimationFrame(anim);
    let res;
    try { res = M.analyser(choix.csv); } catch (e) { alert(e.message); return; }
    $("e2").className = "on"; $("e3").className = ""; $("e4").className = "";
    const rows = res.rows, n = res.nBlocs, total = rows.length, dureeAnim = total / 30; // ×30
    const t0 = performance.now();
    // estimation en cours : même régression que le moteur, sur les échantillons déjà lus
    const S = { n: 0, x: 0, xx: 0, y: new Array(n).fill(0), xy: new Array(n).fill(0) };
    let lu = 0;
    const pas = () => {
      const k = Math.min(total, Math.floor(((performance.now() - t0) / 1000 / dureeAnim) * total) + 1);
      for (; lu < k; lu++) {
        const q = rows[lu];
        S.n++; S.x += q.i; S.xx += q.i * q.i;
        for (let b = 0; b < n; b++) { S.y[b] += q.v[b]; S.xy[b] += q.i * q.v[b]; }
      }
      const r = rows[k - 1];
      const den = S.n * S.xx - S.x * S.x;
      let etats = new Array(n).fill("attente");
      if (S.n > 60 && den > 0) {
        const R = S.xy.map((xy, b) => -(S.n * xy - S.x * S.y[b]) / den);
        const med = [...R].sort((a, b) => a - b)[Math.floor(n / 2)];
        etats = R.map((x) => (x / med > M.SEUILS.faible ? "faible" : x / med > M.SEUILS.surveiller ? "surveiller" : "bon"));
      }
      const vmed = [...r.v].sort((a, b) => a - b)[Math.floor(n / 2)];
      const ecarts = r.v.map((v) => Math.max(0, (vmed - v) / 3));
      dessinerPack(etats, ecarts);
      dessinerCourbe(rows, k);
      $("horloge").textContent = `t = ${Math.floor(r.t / 60)} min ${String(r.t % 60).padStart(2, "0")} s · ${r.i.toFixed(0)} A · ${isNaN(r.temp) ? "" : r.temp.toFixed(1) + " °C"}`;
      if (k < total) anim = requestAnimationFrame(pas);
      else fin(res);
    };
    pas();
  }

  async function fin(res) {
    dessinerPack(res.blocs.map((b) => b.etat), null);
    $("e3").className = "on";
    const meta = choix.meta;
    $("diag").innerHTML = `
      <div class="stat">${res.indice}<small> /100</small></div>
      <div class="note">Indice d'homogénéité PassBat (100 = tous les blocs identiques). Ce n'est pas une mesure de capacité absolue.</div>
      <div class="verdict ${res.code}">${res.verdict}</div>
      <table>
        <tr><td>Blocs faibles</td><td class="n">${res.faibles.length ? res.faibles.map((b) => "B" + b).join(", ") : "aucun"}</td></tr>
        <tr><td>Blocs à surveiller</td><td class="n">${res.surveiller.length ? res.surveiller.map((b) => "B" + b).join(", ") : "aucun"}</td></tr>
        <tr><td>Écart de tension au pic (${res.iMax.toFixed(0)} A)</td><td class="n">${res.ecartPicV.toFixed(2)} V</td></tr>
        <tr><td>Résistance médiane par bloc</td><td class="n">${(res.rMedOhm * 1000).toFixed(1)} mΩ</td></tr>
        <tr><td>Température moyenne</td><td class="n">${isNaN(res.tMoy) ? "—" : res.tMoy.toFixed(1) + " °C"}</td></tr>
      </table>
      ${res.alertes.map((a) => `<p class="alerte">${a}</p>`).join("")}
      <p class="note">Seuils provisoires : faible si R &gt; ${M.SEUILS.faible}× la médiane, à surveiller au-delà de ${M.SEUILS.surveiller}×.</p>`;

    const nF = res.faibles.length;
    const coutBlocs = CFG.prixBlocMAD != null ? nF * CFG.prixBlocMAD + (CFG.mainOeuvreMAD || 0) : null;
    const pack = CFG.prixPackNeufMAD;
    $("e4").className = res.code === "reparable" ? "on" : "";
    $("eco").innerHTML = `
      <table>
        <tr><td>Prix du test PassBat</td><td class="n">${mad(CFG.prixTestMAD)}</td></tr>
        <tr><td>Remplacer ${nF} bloc(s) testé(s)</td><td class="n">${nF ? mad(coutBlocs) : "inutile"}</td></tr>
        <tr><td>Pack neuf</td><td class="n">${mad(pack)}</td></tr>
        ${nF && coutBlocs != null && pack ? `<tr><td><b>Économie possible</b></td><td class="n" style="color:#279432">${mad(pack - coutBlocs)}</td></tr>` : ""}
      </table>
      <p class="note">${res.code === "reparable" ? "Conseil acheteur : négocier au moins le coût de la réparation bloc par bloc, ou exiger la réparation avant la vente." :
        res.code === "saine" ? "Conseil acheteur : la batterie ne justifie pas de remise." :
        res.code === "remplacer" ? "Conseil acheteur : trop de blocs faibles, prévoir le prix d'un pack dans la négociation." : "Refaire le test dans de bonnes conditions."}</p>
      <p class="note">Sources des prix : pack neuf ${CFG.sources.prixPackNeufMAD} · bloc ${CFG.sources.prixBlocMAD}.</p>`;

    const h = await M.empreinte(choix.csv);
    const date = new Date().toISOString().slice(0, 10);
    const charge = { id: meta.id, vin: meta.vin, km: meta.km, d: date, i: res.indice, f: res.faibles, s: res.surveiller, c: res.code, h: h.slice(0, 16), sim: meta.simule ? 1 : 0 };
    const b64 = btoa(unescape(encodeURIComponent(JSON.stringify(charge)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const url = new URL("verifier.html", location.href).href + "#" + b64;
    $("cert").innerHTML = `<div class="cert"><div>
      <div class="verdict ${res.code}">${res.verdict} · ${res.indice}/100</div>
      <table>
        <tr><td>Véhicule</td><td class="n">${meta.libelle}${meta.simule ? " (simulé)" : ""}</td></tr>
        <tr><td>VIN</td><td class="n">${meta.vin}</td></tr>
        <tr><td>Kilométrage</td><td class="n">${Number(meta.km).toLocaleString("fr-FR")} km</td></tr>
        <tr><td>Date du test</td><td class="n">${date}</td></tr>
      </table>
      <p class="note">Empreinte SHA-256 du relevé (inaltérable : la moindre modification du relevé change l'empreinte) :</p>
      <div class="mono">${h}</div>
      <p class="note"><a href="${url}" target="_blank">Ouvrir la page de vérification</a> (ce que voit l'acheteur en scannant le QR).</p>
    </div><div class="qr">${window.PassBatQR.toSvg(url)}</div></div>`;
  }

  $("lancer").onclick = lancer;
  dessinerPack(new Array(14).fill("bon"), null);
})();
