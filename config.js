// Paramètres économiques affichés par l'application. Source unique : SOURCES.md.
window.PASSBAT_CONFIG = {
  prixTestMAD: 299, // H1 : hypothèse PassBat, sous les repères européens (49–99 €)
  prixPackNeufMAD: 20000, // P1 : bas de la fourchette 20 000–38 000 MAD (estimation, prix européens × 10,96)
  prixBlocMAD: 1215, // P2 : 17 000 MAD (pack reconditionné, haut de fourchette) ÷ 14 blocs — calcul
  mainOeuvreMAD: 1000, // H2 : hypothèse, à confirmer par devis de garages
  sources: {
    prixPackNeufMAD: "estimation basse (P1, SOURCES.md)",
    prixBlocMAD: "calcul P2 + main-d'œuvre H2 (SOURCES.md)",
  },
};
