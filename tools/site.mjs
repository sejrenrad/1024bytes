// Prépare dans _site/ la version à jouer dans le navigateur : le jeu en solo et les cartes à imprimer.
// Les salons en ligne demandent server.js : cette édition ne les montre pas.
//   node tools/site.mjs
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const root = new URL('..', import.meta.url);
const site = new URL('_site/', root);
rmSync(site, { recursive: true, force: true });
cpSync(new URL('public/', root), site, { recursive: true });

const index = new URL('index.html', site);
const page = readFileSync(index, 'utf8');
const solo = page.replace('<html lang="fr">', '<html lang="fr" data-edition="solo">');
if (solo === page) throw new Error('index.html : balise <html lang="fr"> introuvable');
writeFileSync(index, solo);
console.log('Site prêt dans _site/');
