// Numéro de version du jeu. Il n'est écrit que dans package.json : le serveur et le site le donnent dans version.json.

let version = '';
if (location.protocol !== 'file:') {
  fetch('version.json').then((r) => r.json()).then((v) => { version = String(v.version); }).catch(() => { /* page copiée sans serveur : rien à afficher */ });
}
/** « Version 2.1.0 », ou un texte vide tant qu'on ne la connaît pas. */
export const versionLabel = () => (/^\d+\.\d+\.\d+$/.test(version) ? `Version\u00a0${version}` : '');
