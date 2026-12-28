import fs from "node:fs";
let files = fs
  .readdirSync("dist", { recursive: true })
  .filter((x) => x !== "sw.js" && fs.statSync("dist/" + x).isFile())
  .map((x) => "/" + x.replaceAll("\\", "/"));
fs.writeFileSync(
  "dist/sw.js",
  "const BUILD=" +
    Date.now() +
    ", FILES=" +
    JSON.stringify(["/", ...files]) +
    ";\n" +
    fs.readFileSync("public/sw.js"),
);
