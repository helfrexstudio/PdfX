import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FileText,
  Globe,
  Search,
  Shield,
  SlidersHorizontal,
} from 'lucide-react';
import { AdminPanel } from './components/AdminPanel';
import { BookCover } from './components/BookCover';
import { PdfReader } from './components/PdfReader';
import {
  ALLOWED_GRADES,
  ALLOWED_SUBJECTS,
  ALLOWED_TYPES,
  LangCode,
  TRANSLATIONS,
  translateBookType,
} from './i18n';
import { BookItem } from './types';

export default function App() {
  const [lang, setLang] = useState<LangCode>('az');
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langWrapRef = useRef<HTMLDivElement | null>(null);

  const [route, setRoute] = useState<'library' | 'admin'>(() =>
    /^\/adminpdf\/?$/.test(window.location.pathname) ? 'admin' : 'library'
  );

  // RAM-only admin session (resets on page reload)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminName, setAdminName] = useState<string>('');

  const [books, setBooks] = useState<BookItem[]>([]);
  const [loadingBooks, setLoadingBooks] = useState<boolean>(true);
  const [booksError, setBooksError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterOpen, setFilterOpen] = useState<boolean>(false);
  const [gradeFilter, setGradeFilter] = useState<string>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');

  const [activeBook, setActiveBook] = useState<BookItem | null>(null);

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    const onPopState = () => {
      setRoute(/^\/adminpdf\/?$/.test(window.location.pathname) ? 'admin' : 'library');
      setActiveBook(null);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (langWrapRef.current && !langWrapRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    document.addEventListener('click', onClickOutside);
    return () => document.removeEventListener('click', onClickOutside);
  }, []);

  const fetchBooks = useCallback(async () => {
    setLoadingBooks(true);
    setBooksError(null);
    try {
      const res = await fetch('/api/books');
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.message || 'Load error');
      }
      setBooks(Array.isArray(data.books) ? data.books : []);
    } catch {
      setBooksError(t.booksLoadError);
    } finally {
      setLoadingBooks(false);
    }
  }, [t.booksLoadError]);

  useEffect(() => {
    fetchBooks();
  }, [fetchBooks]);

  const navigateTo = (target: 'library' | 'admin') => {
    const nextPath = target === 'admin' ? '/adminpdf' : '/';
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
    setActiveBook(null);
    setRoute(target);
  };

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return books.filter((book) => {
      if (q && !book.title.toLowerCase().includes(q)) return false;
      if (gradeFilter !== 'all' && String(book.grade) !== gradeFilter) return false;
      if (subjectFilter !== 'all' && book.subject !== subjectFilter) return false;
      if (typeFilter !== 'all' && book.book_type !== typeFilter) return false;
      return true;
    });
  }, [books, searchQuery, gradeFilter, subjectFilter, typeFilter]);

  const resetFilters = () => {
    setSearchQuery('');
    setGradeFilter('all');
    setSubjectFilter('all');
    setTypeFilter('all');
  };

  return (
    <div className="min-h-screen bg-[#141619] text-[#f1f3f5]">
      {/* Fixed Top-Left Brand Lockup (Helfrex + slightly lowered green checkmark badge) */}
      <a
        href="/"
        onClick={(e) => {
          e.preventDefault();
          navigateTo('library');
        }}
        aria-label="Helfrex"
        className="fixed top-4 left-5 z-50 inline-flex items-center gap-1.5 rounded-lg bg-[#141619]/85 px-2.5 py-1.5 backdrop-blur-md"
      >
        <span className="text-xl font-bold tracking-tight leading-none text-[#f1f3f5]">
          Helfrex
        </span>
        <span
          aria-label="Verified"
          className="inline-flex h-[17px] w-[17px] translate-y-[1px] items-center justify-center rounded-full bg-[#10b981] text-white"
        >
          <Check className="h-3 w-3 stroke-[3]" />
        </span>
      </a>

      {/* Fixed Bottom-Left Language Switcher (AZ, TR, EN) */}
      <div
        ref={langWrapRef}
        className="fixed bottom-4 left-5 z-50 flex flex-col items-start gap-2"
      >
        {langMenuOpen && (
          <div
            role="menu"
            aria-label="Language options"
            className="flex min-w-[164px] flex-col gap-1 rounded-xl border border-[#404754] bg-[#23272e] p-1.5 shadow-2xl"
          >
            {(
              [
                { code: 'az', label: 'AZ · Azərbaycan' },
                { code: 'tr', label: 'TR · Türkçe' },
                { code: 'en', label: 'EN · English' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.code}
                type="button"
                role="menuitem"
                onClick={() => {
                  setLang(opt.code);
                  setLangMenuOpen(false);
                }}
                className={`w-full rounded-md px-3 py-2 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                  lang === opt.code
                    ? 'bg-[#2b3038] text-[#10b981]'
                    : 'text-[#f1f3f5] hover:bg-[#2b3038]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={() => setLangMenuOpen((v) => !v)}
          aria-expanded={langMenuOpen}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#2f343d] bg-[#23272e] px-3.5 py-2 text-sm font-semibold text-[#f1f3f5] transition-colors hover:border-[#404754] hover:bg-[#2b3038]"
        >
          <Globe className="h-4 w-4 text-[#a1a8b3]" />
          <span>{lang.toUpperCase()}</span>
        </button>
      </div>

      {/* Bottom-Right /adminpdf Route Switcher */}
      {!activeBook && (
        <div className="fixed right-5 bottom-4 z-40">
          <button
            type="button"
            onClick={() => navigateTo(route === 'admin' ? 'library' : 'admin')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#2f343d] bg-[#1b1e23]/95 px-3 py-1.5 text-xs font-semibold text-[#a1a8b3] backdrop-blur transition-colors hover:border-[#404754] hover:text-[#f1f3f5] whitespace-nowrap"
          >
            <Shield className="h-3.5 w-3.5" />
            <span>{route === 'admin' ? t.backToMenu : t.adminShortcut}</span>
          </button>
        </div>
      )}

      {/* Active View */}
      {activeBook ? (
        <PdfReader
          book={activeBook}
          lang={lang}
          onBack={() => setActiveBook(null)}
        />
      ) : route === 'admin' ? (
        <AdminPanel
          lang={lang}
          books={books}
          adminToken={adminToken}
          adminName={adminName}
          onLoginSuccess={(token, name) => {
            setAdminToken(token);
            setAdminName(name);
          }}
          onLogout={() => {
            setAdminToken(null);
            setAdminName('');
          }}
          onBackToMenu={() => navigateTo('library')}
          onRefreshBooks={fetchBooks}
        />
      ) : (
        <main className="mx-auto max-w-[1200px] px-6 pt-20 pb-24">
          <section className="mb-6">
            <h1 className="text-2xl font-bold tracking-tight text-[#f1f3f5] sm:text-3xl">
              {t.libraryTitle}
            </h1>
            <p className="mt-1.5 text-sm text-[#a1a8b3]">{t.librarySubtitle}</p>
          </section>

          {/* Search & Collapsible Filter Bar */}
          <section
            aria-label="Search and filter"
            className="mb-6 rounded-xl border border-[#2f343d] bg-[#1b1e23] p-4"
          >
            <div className="flex flex-wrap gap-2.5">
              <div className="relative min-w-[240px] flex-1">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t.searchPlaceholder}
                  className="min-h-[42px] w-full rounded-lg border border-[#2f343d] bg-[#141619] px-3.5 py-2 text-sm text-[#f1f3f5] placeholder:text-[#767e8a] focus:border-[#10b981] focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={fetchBooks}
                className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-[#10b981] px-4 py-2 text-sm font-semibold text-[#06281e] transition-colors hover:bg-[#059669] hover:text-white whitespace-nowrap"
              >
                <Search className="h-4 w-4" />
                <span>{t.searchBtn}</span>
              </button>

              <button
                type="button"
                aria-expanded={filterOpen}
                onClick={() => setFilterOpen((v) => !v)}
                className={`inline-flex min-h-[42px] items-center gap-2 rounded-lg border px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                  filterOpen
                    ? 'border-[#404754] bg-[#2b3038] text-[#f1f3f5]'
                    : 'border-[#2f343d] bg-[#23272e] text-[#f1f3f5] hover:border-[#404754] hover:bg-[#2b3038]'
                }`}
              >
                <SlidersHorizontal className="h-4 w-4" />
                <span>{t.filterBtn}</span>
              </button>
            </div>

            {filterOpen && (
              <div className="mt-4 grid grid-cols-1 gap-3.5 border-t border-[#2f343d] pt-4 sm:grid-cols-2 lg:grid-cols-4 lg:items-end">
                <div>
                  <label
                    htmlFor="preview-filter-grade"
                    className="mb-1.5 block text-xs font-semibold text-[#a1a8b3]"
                  >
                    {t.gradeLabel}
                  </label>
                  <select
                    id="preview-filter-grade"
                    value={gradeFilter}
                    onChange={(e) => setGradeFilter(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-[#2f343d] bg-[#141619] px-3 py-2 text-sm text-[#f1f3f5] focus:border-[#10b981] focus:outline-none"
                  >
                    <option value="all">{t.allOption}</option>
                    {ALLOWED_GRADES.map((g) => (
                      <option key={g} value={String(g)}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="preview-filter-subject"
                    className="mb-1.5 block text-xs font-semibold text-[#a1a8b3]"
                  >
                    {t.subjectLabel}
                  </label>
                  <select
                    id="preview-filter-subject"
                    value={subjectFilter}
                    onChange={(e) => setSubjectFilter(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-[#2f343d] bg-[#141619] px-3 py-2 text-sm text-[#f1f3f5] focus:border-[#10b981] focus:outline-none"
                  >
                    <option value="all">{t.allOption}</option>
                    {ALLOWED_SUBJECTS.map((subj) => (
                      <option key={subj} value={subj}>
                        {subj}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="preview-filter-type"
                    className="mb-1.5 block text-xs font-semibold text-[#a1a8b3]"
                  >
                    {t.typeLabel}
                  </label>
                  <select
                    id="preview-filter-type"
                    value={typeFilter}
                    onChange={(e) => setTypeFilter(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-[#2f343d] bg-[#141619] px-3 py-2 text-sm text-[#f1f3f5] focus:border-[#10b981] focus:outline-none"
                  >
                    <option value="all">{t.allOption}</option>
                    {ALLOWED_TYPES.map((tp) => (
                      <option key={tp} value={tp}>
                        {translateBookType(lang, tp)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex lg:justify-end">
                  <button
                    type="button"
                    onClick={resetFilters}
                    className="inline-flex min-h-[42px] w-full items-center justify-center rounded-lg border border-[#2f343d] px-4 py-2 text-sm font-semibold text-[#a1a8b3] transition-colors hover:bg-[#23272e] hover:text-[#f1f3f5] lg:w-auto whitespace-nowrap"
                  >
                    {t.resetFiltersBtn}
                  </button>
                </div>
              </div>
            )}
          </section>

          {booksError && (
            <div
              role="alert"
              className="mb-5 rounded-lg border border-red-400/35 bg-red-500/10 px-4 py-3 text-sm text-red-400"
            >
              {booksError}
            </div>
          )}

          {loadingBooks ? (
            <div className="rounded-xl border border-[#2f343d] bg-[#1b1e23] px-4 py-6 text-sm text-[#a1a8b3]">
              {t.loadingBooks}
            </div>
          ) : filteredBooks.length === 0 ? (
            <div className="rounded-xl border border-[#2f343d] bg-[#1b1e23] px-4 py-6 text-sm text-[#a1a8b3]">
              {t.emptyBooks}
            </div>
          ) : (
            <section
              aria-live="polite"
              className="grid grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4"
            >
              {filteredBooks.map((book) => (
                <article
                  key={book.id}
                  className="flex flex-col overflow-hidden rounded-xl border border-[#2f343d] bg-[#1b1e23] transition-transform duration-150 hover:-translate-y-0.5 hover:border-[#404754]"
                >
                  <BookCover book={book} lang={lang} />

                  <div className="flex flex-1 flex-col gap-2 p-4">
                    <h3 className="text-base font-semibold leading-snug text-[#f1f3f5]">
                      {book.title}
                    </h3>

                    <p className="text-xs text-[#767e8a]">
                      {book.grade} · {book.subject} ·{' '}
                      {translateBookType(lang, book.book_type)}
                    </p>

                    <div className="mt-auto flex gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setActiveBook(book)}
                        className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#10b981] px-3 py-2 text-sm font-semibold text-[#06281e] transition-colors hover:bg-[#059669] hover:text-white whitespace-nowrap"
                      >
                        <FileText className="h-4 w-4" />
                        <span>{t.openPdfBtn}</span>
                      </button>
                    </div>
                  </div>
                </article>
              ))}
            </section>
          )}
        </main>
      )}
    </div>
  );
}
