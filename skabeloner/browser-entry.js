const PDFLib = require("pdf-lib");
const QRCode = require("qrcode");
const mod = require("./skabeloner.js");
globalThis.PapindsatsSkabeloner = {
  lavSkabelonerPdf: (data) => mod.lavSkabelonerPdf(data, { PDFLib, QRCode }),
};
