const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const AdmZip = require("adm-zip");

const root = path.resolve(__dirname, "..");
const input = path.join(root, "dist", "public");
const output = process.env.GROCERY_POS_RELEASE_DIR
  ? path.resolve(process.env.GROCERY_POS_RELEASE_DIR)
  : path.join(root, "release", "content");
const version = process.env.GROCERY_POS_CONTENT_VERSION || process.env.npm_package_version || "1.0.0";
const baseUrl = String(process.env.GROCERY_POS_CONTENT_BASE_URL || "").replace(/\/+$/, "");

if (!fs.existsSync(path.join(input, "index.html"))) {
  throw new Error("قم بتشغيل بناء التطبيق أولاً: npm run build");
}
if (!baseUrl) throw new Error("حدد GROCERY_POS_CONTENT_BASE_URL برابط HTTPS الذي سيستضيف manifest.zip");

fs.mkdirSync(output, { recursive: true });
const archivePath = path.join(output, `content-${version}.zip`);
const zip = new AdmZip();
zip.addLocalFolder(input);
zip.writeZip(archivePath);
const archive = fs.readFileSync(archivePath);
const sha256 = crypto.createHash("sha256").update(archive).digest("hex");
const manifest = {
  version,
  sha256,
  url: `${baseUrl}/content-${version}.zip`,
  publishedAt: new Date().toISOString(),
};
fs.writeFileSync(path.join(output, "manifest.json"), JSON.stringify(manifest, null, 2), "utf8");
console.log(`Published content manifest: ${path.join(output, "manifest.json")}`);
