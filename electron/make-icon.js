// Renders every PNG app icon from icons/icon.svg:
//   build/icon.png (512x512) for electron-builder
//   icons/*.png for the PWA
//   android/app/src/main/res/mipmap-*/ic_launcher*.png for Capacitor
// Run with: npm run icon
const { app, BrowserWindow } = require("electron");
const fs = require("fs");
const path = require("path");

const ROOT = path.join(__dirname, "..");
const RES = path.join(ROOT, "android", "app", "src", "main", "res");

// Launcher icons are 48dp; adaptive icon layers are 108dp.
const DENSITIES = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };

const SVG_URL = "data:image/svg+xml;base64," +
  fs.readFileSync(path.join(ROOT, "icons", "icon.svg")).toString("base64");

// Platforms that crop the icon or dislike transparency get this backdrop.
// Keep in step with drawable/ic_launcher_background.xml.
const BACKDROP = "#ffffff";

// Artwork scale that keeps the wheel inside each platform's safe zone.
const FOREGROUND_SCALE = 0.62; // adaptive layer: 66dp of 108dp
const MASKABLE_SCALE = 0.8;    // PWA maskable: central 80%
const APPLE_SCALE = 0.88;      // iOS rounds the corners itself

// Runs in the renderer. backdrop is a CSS colour, or null for transparent.
async function draw(svgUrl, size, scale, backdrop) {
  const img = new Image();
  img.src = svgUrl;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = size; c.height = size;
  const ctx = c.getContext("2d");
  if (backdrop) { ctx.fillStyle = backdrop; ctx.fillRect(0, 0, size, size); }
  const s = size * scale, o = (size - s) / 2;
  ctx.drawImage(img, o, o, s, s);
  return c.toDataURL("image/png");
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL("about:blank");

  async function render(file, size, scale = 1, backdrop = null) {
    const dataUrl = await win.webContents.executeJavaScript(
      "(" + draw.toString() + ")(..." + JSON.stringify([SVG_URL, size, scale, backdrop]) + ")");
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(dataUrl.split(",")[1], "base64"));
    console.log("Wrote " + path.relative(ROOT, file));
  }

  await render(path.join(ROOT, "build", "icon.png"), 512);

  const pwa = (name) => path.join(ROOT, "icons", name);
  await render(pwa("favicon-32.png"), 32);
  await render(pwa("icon-192.png"), 192);
  await render(pwa("icon-512.png"), 512);
  await render(pwa("icon-maskable-192.png"), 192, MASKABLE_SCALE, BACKDROP);
  await render(pwa("icon-maskable-512.png"), 512, MASKABLE_SCALE, BACKDROP);
  await render(pwa("apple-touch-icon.png"), 180, APPLE_SCALE, BACKDROP);

  if (fs.existsSync(RES)) {
    for (const [name, scale] of Object.entries(DENSITIES)) {
      const dir = path.join(RES, "mipmap-" + name);
      await render(path.join(dir, "ic_launcher.png"), 48 * scale);
      await render(path.join(dir, "ic_launcher_round.png"), 48 * scale);
      await render(path.join(dir, "ic_launcher_foreground.png"), 108 * scale, FOREGROUND_SCALE);
    }
  }

  app.quit();
});
