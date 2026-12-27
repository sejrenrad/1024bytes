// Prépare le site dans _site/ : la page de présentation (site/), le jeu en solo (play/) et les captures.
// Les salons en ligne demandent server.js : le jeu du site ne les montre pas.
//   node tools/screenshots.mjs && node tools/site.mjs
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const site = new URL('_site/', root);
rmSync(site, { recursive: true, force: true });
cpSync(new URL('site/', root), site, { recursive: true });
cpSync(new URL('public/', root), new URL('play/', site), { recursive: true });

const index = new URL('play/index.html', site);
const page = readFileSync(index, 'utf8');
const solo = page.replace('<html lang="fr">', '<html lang="fr" data-edition="solo">');
if (solo === page) throw new Error('index.html : balise <html lang="fr"> introuvable');
writeFileSync(index, solo);

// Le numéro de version, que le jeu affiche dans ses réglages et dans ses règles.
const { version } = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
writeFileSync(new URL('play/version.json', site), JSON.stringify({ version }));

// Une image manquante arrête tout : la page et les README la montrent.
const shots = new URL('screenshots/', root);
const shown = [...readFileSync(new URL('site/index.html', root), 'utf8').matchAll(/src="screenshots\/([^"]+)"/g)].map((m) => m[1]);
const missing = shown.filter((name) => !existsSync(new URL(name, shots)));
if (missing.length) throw new Error(`Captures manquantes : ${missing.join(', ')}. Lancez d'abord node tools/screenshots.mjs.`);
cpSync(shots, new URL('screenshots/', site), { recursive: true });
console.log('Site prêt dans _site/');
