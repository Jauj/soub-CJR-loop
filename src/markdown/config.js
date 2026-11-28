// Configuration unique du rendu Markdown, utilisée par l'application React
// (articles, « Qui sommes nous ? », aperçu de l'éditeur admin) ET par le
// pré-rendu statique (scripts/build-seo.js). L'aperçu admin est donc identique
// au rendu publié.
//
// Syntaxe disponible en plus du Markdown de base (via remark-gfm) :
//   - notes de bas de page : `texte[^1]` puis, n'importe où, `[^1]: La note.`
//   - tableaux, ~~barré~~, liens automatiques, listes de cases à cocher.
// Liens internes au site : `[texte](article:<id>)` et `[texte](meta:<terme>)`.

import remarkGfm from 'remark-gfm';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize, { defaultSchema } from 'rehype-sanitize';
import { defaultUrlTransform } from 'react-markdown';

/** Pseudo-protocoles des liens internes, interprétés par les composants React. */
const PROTOCOLES_INTERNES = ['article', 'meta'];

/** Préfixe ajouté par rehype-sanitize aux `id` (anti-clobbering, comme GitHub). */
const PREFIXE_ID = 'user-content-';

/** Largeur/hauteur d'image insérées par la barre d'outils (`width: 50%; height: auto;`). */
const STYLE_IMAGE = /^(\s*(max-)?(width|height)\s*:\s*[\w.%-]+\s*;?)+\s*$/i;

/**
 * Schéma GitHub par défaut, élargi à ce que l'éditeur produit : souligné `<u>`,
 * taille des images, liens internes `article:` / `meta:`.
 * @type {import('rehype-sanitize').Options}
 */
export const schemaSanitize = {
  ...defaultSchema,
  tagNames: [...(defaultSchema.tagNames || []), 'u'],
  attributes: {
    ...defaultSchema.attributes,
    img: [...(defaultSchema.attributes?.img || []), ['style', STYLE_IMAGE]],
  },
  protocols: {
    ...defaultSchema.protocols,
    href: [...(defaultSchema.protocols?.href || []), ...PROTOCOLES_INTERNES],
  },
};

/** Laisse passer les liens internes ; le reste suit le filtrage par défaut de react-markdown. */
export const urlTransform = (url) =>
  PROTOCOLES_INTERNES.some((p) => url.startsWith(`${p}:`)) ? url : defaultUrlTransform(url);

/**
 * rehype-sanitize préfixe les `id` (« fn-1 » → « user-content-fn-1 ») mais pas les
 * liens « #fn-1 » qui pointent dessus : on recolle les ancres pour que les appels
 * de note et les retours ↩ fonctionnent, y compris dans le HTML statique sans JS.
 */
function rehypeAncresInternes() {
  return (tree) => {
    const ids = new Set();
    const liens = [];
    const parcourir = (noeud) => {
      if (noeud.type === 'element') {
        if (noeud.properties?.id) ids.add(String(noeud.properties.id));
        const href = noeud.properties?.href;
        if (noeud.tagName === 'a' && typeof href === 'string' && href.startsWith('#')) liens.push(noeud);
      }
      noeud.children?.forEach(parcourir);
    };
    parcourir(tree);
    for (const lien of liens) {
      const cible = lien.properties.href.slice(1);
      if (!ids.has(cible) && ids.has(PREFIXE_ID + cible)) lien.properties.href = `#${PREFIXE_ID}${cible}`;
    }
  };
}

const texteDe = (noeud) =>
  noeud.type === 'text' ? noeud.value : (noeud.children || []).map(texteDe).join('');

/**
 * La section des notes a son propre titre « Notes ». Si l'auteur avait déjà écrit
 * un titre « Notes » juste avant les définitions (`## Notes` puis `[^1]: …`),
 * ce titre manuel se retrouve juste avant la section : on le retire pour éviter
 * le doublon.
 */
function rehypeTitreNotesUnique() {
  return (tree) => {
    const enfants = tree.children || [];
    const iSection = enfants.findIndex((n) => n.type === 'element' && n.tagName === 'section' && n.properties?.dataFootnotes !== undefined);
    if (iSection < 0) return;
    let i = iSection - 1;
    while (i >= 0 && enfants[i].type === 'text' && !enfants[i].value.trim()) i--;
    const precedent = enfants[i];
    if (precedent?.type === 'element' && /^h[1-6]$/.test(precedent.tagName)
      && /^\s*notes?(\s+de\s+bas\s+de\s+page)?\s*:?\s*$/i.test(texteDe(precedent))) {
      enfants.splice(i, 1);
    }
  };
}

/**
 * Options à passer telles quelles à <ReactMarkdown {...markdownOptions}>.
 * @type {Required<Pick<import('react-markdown').Options, 'remarkPlugins' | 'rehypePlugins' | 'remarkRehypeOptions' | 'urlTransform'>>}
 */
export const markdownOptions = {
  remarkPlugins: [remarkGfm],
  rehypePlugins: [rehypeRaw, [rehypeSanitize, schemaSanitize], rehypeAncresInternes, rehypeTitreNotesUnique],
  remarkRehypeOptions: {
    // Préfixe laissé à rehype-sanitize, sinon les id seraient préfixés deux fois.
    clobberPrefix: '',
    footnoteLabel: 'Notes',
    footnoteBackLabel: (referenceIndex, rereferenceIndex) =>
      `Retour à l'appel de note ${referenceIndex + 1}${rereferenceIndex > 1 ? `-${rereferenceIndex}` : ''}`,
  },
  urlTransform,
};
