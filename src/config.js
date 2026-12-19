window.EDUPIXSAT_CONFIG = Object.freeze({ version: "2.1", pixVersion: "1.4.0", year: "2026" });
// Les couleurs lues dans un fichier .pix ou une session sont validées avant tout usage :
// seule une valeur hexadécimale (#rgb, #rrggbb…) est acceptée, sinon la valeur de repli.
window.edupixSafeColor = function(value, fallback){
  const color = String(value == null ? "" : value).trim();
  return /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color) ? color : (fallback || "#777777");
};
