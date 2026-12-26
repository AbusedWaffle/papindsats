// Oversætter mållisten fra beregning.js til skabelonmodulets data.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.PapindsatsSkabelonData = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  function nrFor(post, index) {
    if (post.type === "skilleplade") return "S" + (post.level || index + 1);
    if (post.type === "laasestrimmel") return "N" + post.level + "-L";
    if (post.type === "vaeg") return "N" + post.level + "-V";
    if (post.orientation === "along-width") return "N" + post.level + "-T";
    return "N" + post.level + "-G";
  }

  function fraBeregning(resultat, qrUrl) {
    const input = resultat.input || {};
    const kasse = {
      laengde: input.lengthTop,
      bredde: input.widthTop,
      hoejde: input.height,
      papTykkelse: input.thickness,
      niveauer: Array.isArray(input.levels) ? input.levels.length : undefined,
    };
    if (input.lengthBottom != null) kasse.laengdeBund = input.lengthBottom;
    if (input.widthBottom != null) kasse.breddeBund = input.widthBottom;

    const dele = (resultat.maalliste || []).map((post, index) => {
      const plade = post.type === "skilleplade";
      return {
        nr: nrFor(post, index),
        type: post.name || post.type,
        antal: post.antal,
        laengde: post.length,
        bredde: plade ? post.width : post.height,
        laengdeNavn: "Længde",
        breddeNavn: plade ? "Bredde" : "Højde",
        slidser: (post.slots || []).map((s) => ({
          center: s.center,
          bredde: s.width,
          dybde: s.depth,
          fra: s.from === "bottom" ? "bund" : "top",
        })),
        omrids: post.outline,
        omridsMedSlidser: false,
        noter: [],
      };
    });

    return {
      qrUrl: qrUrl || "",
      eksempel: false,
      kasse,
      noter: resultat.warnings || [],
      dele,
    };
  }

  return { fraBeregning };
});
