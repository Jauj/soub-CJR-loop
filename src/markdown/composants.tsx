import { useState, type MouseEvent, type ReactNode } from 'react';
import type { Components } from 'react-markdown';
import type { Article } from '../types';
import { convertToDirectLink } from '../lib/utils';

// Composants de rendu Markdown partagés par le site et l'aperçu de l'éditeur admin.
// Les plugins (notes, tableaux, sanitisation) sont dans ./config.js.

type OptionsComposants = {
  /** Articles connus, pour résoudre les liens `article:<id>`. */
  articles: Article[];
  /** Clic sur un lien `meta:<terme>`. Absent (aperçu admin) : lien inerte. */
  onTerme?: (terme: string) => void;
  /** Clic sur un lien `article:<id>`. Absent (aperçu admin) : lien inerte. */
  onArticle?: (article: Article) => void;
  /** Texte alternatif des images qui n'en ont pas. */
  altImage?: string;
};

const ID_TITRE_NOTES = 'user-content-footnote-label';

const decoder = (valeur: string) => {
  try { return decodeURIComponent(valeur); } catch { return valeur; }
};

/**
 * Cherche l'ancre dans le même bloc Markdown que le lien : le texte pré-rendu
 * pour le SEO (skeleton masqué) porte les mêmes id, getElementById seul
 * pourrait tomber sur cette copie invisible.
 */
const trouverAncre = (depuis: Element, href: string) => {
  const bloc = depuis.closest('.prose, .markdown-preview') || document;
  const brut = href.slice(1);
  return bloc.querySelector(`[id="${CSS.escape(brut)}"]`) || bloc.querySelector(`[id="${CSS.escape(decoder(brut))}"]`);
};

/** Fait défiler jusqu'à l'ancre (note ou appel de note) et la met brièvement en évidence. */
const defilerVers = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
  const cible = trouverAncre(e.currentTarget, href);
  if (!cible) return; // ancre introuvable : comportement natif du navigateur
  e.preventDefault();
  cible.scrollIntoView({ behavior: 'smooth', block: 'center' });
  cible.classList.add('ancre-ciblee');
  window.setTimeout(() => cible.classList.remove('ancre-ciblee'), 1600);
};

/** Appel de note : numéro cliquable + infobulle reprenant le texte de la note. */
function AppelDeNote({ href, children, ...props }: { href: string; children?: ReactNode; [cle: string]: unknown }) {
  const [texte, setTexte] = useState<string | null>(null);
  const afficher = (e: { currentTarget: Element }) => {
    const note = trouverAncre(e.currentTarget, href);
    const contenu = note?.textContent?.replace(/↩/g, '').trim();
    setTexte(contenu || null);
  };
  const masquer = () => setTexte(null);
  return (
    <span className="relative" onMouseEnter={afficher} onMouseLeave={masquer}>
      <a
        {...props}
        href={href}
        onFocus={afficher}
        onBlur={masquer}
        onClick={(e) => { masquer(); defilerVers(e, href); }}
        className="font-sans font-bold text-red-600 no-underline hover:underline px-[1px]"
      >
        {children}
      </a>
      {texte && (
        <span
          role="tooltip"
          className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-72 max-w-[80vw] bg-black text-white text-xs leading-snug font-sans font-normal normal-case tracking-normal text-left p-3 shadow-xl z-30 pointer-events-none"
        >
          {texte}
        </span>
      )}
    </span>
  );
}

const classeH2 = 'text-3xl font-black uppercase tracking-tighter mt-12 mb-6 border-b-2 border-black/5 pb-2';

export function creerComposantsMarkdown({ articles, onTerme, onArticle, altImage }: OptionsComposants): Components {
  return {
    // Le H1 est réservé au titre de l'article (SEO) : un « # » du corps devient un H2.
    h1: ({ node, ...props }) => <h2 className={classeH2} {...props} />,
    h2: ({ node, id, className, children, ...props }) =>
      id === ID_TITRE_NOTES ? (
        <h2 id={id} className="text-[11px] font-black uppercase tracking-[0.25em] text-black/50 mb-4" {...props}>
          {children}
        </h2>
      ) : (
        <h2 id={id} className={classeH2} {...props}>{children}</h2>
      ),
    h3: ({ node, ...props }) => <h3 className="text-xl font-bold uppercase tracking-tight mt-10 mb-4" {...props} />,
    h4: ({ node, ...props }) => (
      <h4 className="text-lg font-bold tracking-tight mt-8 mb-3 pl-3 border-l-4 border-red-600" {...props} />
    ),
    h5: ({ node, ...props }) => (
      <h5 className="text-sm font-bold uppercase tracking-[0.2em] text-black/60 mt-6 mb-2" {...props} />
    ),
    h6: ({ node, ...props }) => <h6 className="text-base font-serif italic font-bold mt-6 mb-2" {...props} />,
    blockquote: ({ node, ...props }) => (
      <blockquote
        className="border-l-4 pl-6 py-4 my-8 italic font-serif text-xl bg-black/[0.02] relative border-[rgba(227,36,33,1)]"
        {...props}
      />
    ),
    section: ({ node, ...props }) =>
      'data-footnotes' in props ? (
        <section {...props} className="notes-de-bas-de-page mt-16 pt-6 border-t-2 border-black/10 text-sm" />
      ) : (
        <section {...props} />
      ),
    table: ({ node, ...props }) => (
      <div className="my-8 overflow-x-auto">
        <table className="w-full border-collapse text-base" {...props} />
      </div>
    ),
    th: ({ node, ...props }) => (
      <th className="border-b-2 border-black text-left font-bold uppercase text-xs tracking-widest p-3" {...props} />
    ),
    td: ({ node, ...props }) => <td className="border-b border-black/10 p-3 align-top" {...props} />,
    a: ({ node, href = '', children, ...props }) => {
      if (href.startsWith('meta:')) {
        const terme = decoder(href.slice('meta:'.length));
        if (!onTerme) {
          return <span className="font-bold border-b border-red-600 cursor-help" title={`Index : ${terme}`}>{children}</span>;
        }
        return (
          <button
            onClick={(e) => { e.stopPropagation(); onTerme(terme); }}
            className="font-bold border-b border-red-600 hover:bg-red-600 hover:text-white transition-all cursor-pointer"
          >
            {children}
          </button>
        );
      }

      if (href.startsWith('article:')) {
        const id = decoder(href.slice('article:'.length));
        const article = articles.find((a) => String(a.id) === id);
        if (!onArticle) {
          return (
            <span className="font-bold text-red-600 underline cursor-help" title={article ? `Lien vers : ${article.titre}` : 'Article non trouvé'}>
              {children}
            </span>
          );
        }
        return (
          <button
            onClick={(e) => { e.stopPropagation(); if (article) onArticle(article); }}
            className="font-bold text-red-600 hover:underline cursor-pointer"
          >
            {children}
          </button>
        );
      }

      if (href.startsWith('#')) {
        if ('data-footnote-ref' in props) return <AppelDeNote href={href} {...props}>{children}</AppelDeNote>;
        return (
          <a
            href={href}
            {...props}
            onClick={(e) => defilerVers(e, href)}
            className={'data-footnote-backref' in props ? 'text-red-600 no-underline ml-1' : 'text-red-600 underline'}
          >
            {children}
          </a>
        );
      }

      const externe = href.startsWith('http');
      return (
        <a
          href={href}
          className="text-red-600 underline hover:no-underline transition-all"
          target={externe ? '_blank' : undefined}
          rel={externe ? 'noopener noreferrer' : undefined}
          {...props}
        >
          {children}
        </a>
      );
    },
    img: ({ node, src, alt, ...props }) => (
      <img
        src={convertToDirectLink(typeof src === 'string' ? src : '')}
        alt={alt || altImage || 'Socialisme ou Barbarie Illustration'}
        className="max-w-full h-auto my-12 border border-black/10 shadow-lg"
        referrerPolicy="no-referrer"
        {...props}
      />
    ),
  };
}
