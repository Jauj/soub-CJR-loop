import { useId, useMemo, useState, type KeyboardEvent } from 'react';

// Champ « terme d'index » : saisie libre + liste déroulante des termes déjà
// utilisés dans la catégorie, filtrée pendant la frappe (sans tenir compte
// des majuscules ni des accents), avec le nombre d'articles par terme.

interface TagComboboxProps {
  value: string;
  onChange: (terme: string) => void;
  /** Termes existants de la catégorie -> nombre d'articles qui les utilisent. */
  suggestions?: Map<string, number>;
  /** Termes déjà présents sur l'article dans cette catégorie (masqués de la liste). */
  exclus?: string[];
  placeholder?: string;
}

/** Clé de recherche : minuscules, sans accents. */
const cleRecherche = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
/** Clé de doublon : idem, sans ponctuation ni espaces (« U.R.S.S. » = « URSS »). */
const cleDoublon = (s: string) => cleRecherche(s).replace(/[^a-z0-9]/g, '');

const MAX_AFFICHES = 50;

export default function TagCombobox({ value, onChange, suggestions, exclus = [], placeholder }: TagComboboxProps) {
  const idListe = useId();
  const [ouvert, setOuvert] = useState(false);
  const [actif, setActif] = useState(-1);

  const saisie = value.trim();

  const { options, total } = useMemo(() => {
    const exclusCles = new Set(exclus.map(cleRecherche));
    const q = cleRecherche(saisie);
    const candidats = [...(suggestions?.entries() || [])]
      .filter(([terme]) => !exclusCles.has(cleRecherche(terme)))
      .filter(([terme]) => !q || cleRecherche(terme).includes(q))
      .sort(([ta, na], [tb, nb]) => {
        if (q) {
          const debutA = cleRecherche(ta).startsWith(q) ? 0 : 1;
          const debutB = cleRecherche(tb).startsWith(q) ? 0 : 1;
          if (debutA !== debutB) return debutA - debutB;
        }
        return nb - na || ta.localeCompare(tb, 'fr');
      });
    return { options: candidats.slice(0, MAX_AFFICHES), total: candidats.length };
  }, [suggestions, exclus, saisie]);

  // Terme existant identique (même orthographe exacte) ou quasi identique.
  const existeExact = !!saisie && !!suggestions?.has(saisie);
  const quasiDoublon = useMemo(() => {
    if (!saisie || existeExact) return null;
    const cle = cleDoublon(saisie);
    if (!cle) return null;
    return [...(suggestions?.keys() || [])].find((t) => cleDoublon(t) === cle) || null;
  }, [saisie, existeExact, suggestions]);

  const nouveauTerme = !!saisie && !existeExact && !quasiDoublon;

  const choisir = (terme: string) => {
    onChange(terme);
    setOuvert(false);
    setActif(-1);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOuvert(true);
      setActif((i) => Math.min(i + 1, options.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActif((i) => Math.max(i - 1, -1));
    } else if (e.key === 'Enter') {
      if (ouvert && actif >= 0 && options[actif]) {
        e.preventDefault();
        choisir(options[actif][0]);
      } else {
        setOuvert(false);
      }
    } else if (e.key === 'Escape') {
      setOuvert(false);
      setActif(-1);
    }
  };

  const afficherListe = ouvert && (options.length > 0 || nouveauTerme || !!quasiDoublon);

  return (
    <div className="relative flex-1 min-w-0">
      <input
        type="text"
        role="combobox"
        aria-expanded={afficherListe}
        aria-controls={idListe}
        aria-autocomplete="list"
        aria-activedescendant={actif >= 0 ? `${idListe}-${actif}` : undefined}
        value={value}
        onChange={(e) => { onChange(e.target.value); setOuvert(true); setActif(-1); }}
        onFocus={() => setOuvert(true)}
        onBlur={() => { setOuvert(false); setActif(-1); }}
        onKeyDown={onKeyDown}
        className={`w-full bg-white border p-2 text-xs font-bold outline-none focus:border-red-600 ${quasiDoublon ? 'border-amber-500' : 'border-black/10'}`}
        placeholder={placeholder}
        autoComplete="off"
      />

      {quasiDoublon && !afficherListe && (
        <button
          type="button"
          onClick={() => choisir(quasiDoublon)}
          className="mt-1 text-[10px] font-bold text-amber-700 hover:text-red-600 text-left"
        >
          Terme proche existant : « {quasiDoublon} » — utiliser cette orthographe
        </button>
      )}

      {afficherListe && (
        <ul
          id={idListe}
          role="listbox"
          // Garde le focus dans le champ pendant le clic sur une option.
          onMouseDown={(e) => e.preventDefault()}
          className="absolute top-full left-0 right-0 mt-1 max-h-64 overflow-auto bg-white border border-black/10 shadow-xl z-30 text-xs"
        >
          {quasiDoublon && (
            <li
              onClick={() => choisir(quasiDoublon)}
              className="px-3 py-2 cursor-pointer bg-amber-50 text-amber-800 border-b border-amber-200 hover:bg-amber-100"
            >
              Terme proche existant : <strong>« {quasiDoublon} »</strong> — cliquer pour l'utiliser
            </li>
          )}
          {nouveauTerme && (
            <li className="px-3 py-2 text-black/50 border-b border-black/5 italic">
              + Nouveau terme : « {saisie} »
            </li>
          )}
          {options.map(([terme, nombre], i) => (
            <li
              key={terme}
              id={`${idListe}-${i}`}
              role="option"
              aria-selected={i === actif}
              onMouseEnter={() => setActif(i)}
              onClick={() => choisir(terme)}
              className={`px-3 py-2 cursor-pointer flex justify-between gap-3 ${i === actif ? 'bg-red-600 text-white' : 'hover:bg-black/5'} ${terme === saisie ? 'font-black' : 'font-bold'}`}
            >
              <span className="truncate">{terme}</span>
              <span className={`shrink-0 tabular-nums ${i === actif ? 'text-white/70' : 'text-black/30'}`}>{nombre}</span>
            </li>
          ))}
          {total > options.length && (
            <li className="px-3 py-2 text-[10px] text-black/40 italic">
              {total - options.length} autre(s) terme(s) : précisez la saisie…
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
