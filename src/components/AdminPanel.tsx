import React, { useState } from 'react';
import {
  ALLOWED_GRADES,
  ALLOWED_SUBJECTS,
  ALLOWED_TYPES,
  LangCode,
  TRANSLATIONS,
  translateBookType,
} from '../i18n';
import { generateFirstPageCoverDataUrl } from '../pdfUtils';
import { BookItem } from '../types';
import { BookCover } from './BookCover';

interface AdminPanelProps {
  lang: LangCode;
  books: BookItem[];
  adminToken: string | null;
  adminName: string;
  onLoginSuccess: (token: string, name: string) => void;
  onLogout: () => void;
  onBackToMenu: () => void;
  onRefreshBooks: () => Promise<void>;
}

type AdminTab = 'add' | 'edit' | 'delete';

export function AdminPanel({
  lang,
  books,
  adminToken,
  adminName,
  onLoginSuccess,
  onLogout,
  onBackToMenu,
  onRefreshBooks,
}: AdminPanelProps) {
  const t = TRANSLATIONS[lang];

  // Login form state
  const [fullNameInput, setFullNameInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);

  // Dashboard state
  const [activeTab, setActiveTab] = useState<AdminTab>('add');
  const [feedback, setFeedback] = useState<{
    text: string;
    type: 'info' | 'success' | 'error';
  } | null>(null);

  // Add form state
  const [addTitle, setAddTitle] = useState('');
  const [addGrade, setAddGrade] = useState<string>('7');
  const [addSubject, setAddSubject] = useState<string>(ALLOWED_SUBJECTS[0]);
  const [addType, setAddType] = useState<string>(ALLOWED_TYPES[0]);
  const [addPdfFile, setAddPdfFile] = useState<File | null>(null);
  const [addBusy, setAddBusy] = useState(false);

  // Edit form state
  const [editingBook, setEditingBook] = useState<BookItem | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editGrade, setEditGrade] = useState<string>('7');
  const [editSubject, setEditSubject] = useState<string>(ALLOWED_SUBJECTS[0]);
  const [editType, setEditType] = useState<string>(ALLOWED_TYPES[0]);
  const [editPdfFile, setEditPdfFile] = useState<File | null>(null);
  const [editBusy, setEditBusy] = useState(false);

  // Two-step delete confirmation map
  const [deleteStep, setDeleteStep] = useState<Record<number, 1 | 2>>({});

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    setLoginBusy(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          full_name: fullNameInput.trim(),
          password: passwordInput,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setLoginError(t.loginInvalid);
        return;
      }
      setPasswordInput('');
      onLoginSuccess(data.token, data.admin?.full_name || fullNameInput.trim());
    } catch {
      setLoginError(t.loginInvalid);
    } finally {
      setLoginBusy(false);
    }
  };

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addPdfFile || !adminToken) return;
    setAddBusy(true);
    setFeedback({ text: t.uploadingMsg, type: 'info' });

    try {
      const coverDataUrl = await generateFirstPageCoverDataUrl(addPdfFile);
      const fd = new FormData();
      fd.append('title', addTitle.trim());
      fd.append('grade', addGrade);
      fd.append('subject', addSubject);
      fd.append('book_type', addType);
      fd.append('pdf_file', addPdfFile);
      if (coverDataUrl) {
        fd.append('cover_data', coverDataUrl);
      }

      const res = await fetch('/api/books', {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: fd,
      });
      const data = await res.json();
      if (res.status === 401) {
        onLogout();
        setLoginError(t.sessionExpired);
        return;
      }
      if (!res.ok || !data.ok) {
        throw new Error(data.message || 'Upload failed');
      }

      setAddTitle('');
      setAddPdfFile(null);
      const inputEl = document.getElementById('preview-add-pdf') as HTMLInputElement | null;
      if (inputEl) inputEl.value = '';
      setFeedback({ text: t.bookCreatedMsg, type: 'success' });
      await onRefreshBooks();
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Upload failed',
        type: 'error',
      });
    } finally {
      setAddBusy(false);
    }
  };

  const openEditBook = (book: BookItem) => {
    setEditingBook(book);
    setEditTitle(book.title);
    setEditGrade(String(book.grade));
    setEditSubject(book.subject);
    setEditType(book.book_type);
    setEditPdfFile(null);
    setFeedback(null);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBook || !adminToken) return;
    setEditBusy(true);

    try {
      const fd = new FormData();
      fd.append('title', editTitle.trim());
      fd.append('grade', editGrade);
      fd.append('subject', editSubject);
      fd.append('book_type', editType);

      if (editPdfFile) {
        const coverDataUrl = await generateFirstPageCoverDataUrl(editPdfFile);
        fd.append('pdf_file', editPdfFile);
        if (coverDataUrl) {
          fd.append('cover_data', coverDataUrl);
        }
      }

      const res = await fetch(`/api/books/${editingBook.id}/update`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${adminToken}` },
        body: fd,
      });
      const data = await res.json();
      if (res.status === 401) {
        onLogout();
        setLoginError(t.sessionExpired);
        return;
      }
      if (!res.ok || !data.ok) {
        throw new Error(data.message || 'Update failed');
      }

      setEditingBook(null);
      setFeedback({ text: t.bookUpdatedMsg, type: 'success' });
      await onRefreshBooks();
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Update failed',
        type: 'error',
      });
    } finally {
      setEditBusy(false);
    }
  };

  const handleConfirmDelete = async (bookId: number) => {
    if (!adminToken) return;
    try {
      const res = await fetch(`/api/books/${bookId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      const data = await res.json();
      if (res.status === 401) {
        onLogout();
        setLoginError(t.sessionExpired);
        return;
      }
      if (!res.ok || !data.ok) {
        throw new Error(data.message || 'Delete failed');
      }
      setDeleteStep((prev) => {
        const next = { ...prev };
        delete next[bookId];
        return next;
      });
      setFeedback({ text: t.bookDeletedMsg, type: 'success' });
      await onRefreshBooks();
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Delete failed',
        type: 'error',
      });
    }
  };

  if (!adminToken) {
    return (
      <main className="mx-auto max-w-[1200px] px-6 pt-24 pb-24">
        <section className="mx-auto mt-6 max-w-[460px] rounded-xl border border-[#2f343d] bg-[#1b1e23] p-7">
          <h1 className="text-2xl font-bold tracking-tight text-[#f1f3f5]">
            {t.adminLoginTitle}
          </h1>
          <p className="mt-1.5 text-sm text-[#a1a8b3]">{t.adminLoginSubtitle}</p>

          <form onSubmit={handleLoginSubmit} className="mt-5 flex flex-col gap-4">
            <div>
              <label
                htmlFor="admin-fullname"
                className="mb-1.5 block text-xs font-semibold text-[#a1a8b3]"
              >
                {t.fullNameLabel}
              </label>
              <input
                id="admin-fullname"
                type="text"
                required
                autoComplete="off"
                value={fullNameInput}
                onChange={(e) => setFullNameInput(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#2f343d] bg-[#141619] px-3.5 py-2 text-sm text-[#f1f3f5] focus:border-[#10b981] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="mb-1.5 block text-xs font-semibold text-[#a1a8b3]"
              >
                {t.passwordLabel}
              </label>
              <input
                id="admin-password"
                type="password"
                required
                autoComplete="off"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#2f343d] bg-[#141619] px-3.5 py-2 text-sm text-[#f1f3f5] focus:border-[#10b981] focus:outline-none"
              />
            </div>

            {loginError && (
              <div
                role="alert"
                className="rounded-lg border border-red-400/35 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-400"
              >
                {loginError}
              </div>
            )}

            <div className="mt-2 flex flex-wrap gap-2.5">
              <button
                type="submit"
                disabled={loginBusy}
                className="inline-flex min-h-[42px] items-center justify-center rounded-lg bg-[#10b981] px-5 py-2 text-sm font-semibold text-[#06281e] transition-colors hover:bg-[#059669] hover:text-white disabled:opacity-50 whitespace-nowrap"
              >
                {t.loginBtn}
              </button>
              <button
                type="button"
                onClick={onBackToMenu}
                className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-[#2f343d] bg-transparent px-4 py-2 text-sm font-semibold text-[#a1a8b3] transition-colors hover:bg-[#23272e] hover:text-[#f1f3f5] whitespace-nowrap"
              >
                {t.backToMenu}
              </button>
            </div>
          </form>
        </section>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-[1200px] px-6 pt-24 pb-24">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#f1f3f5]">
            {t.adminPanelTitle}
          </h1>
          <p className="mt-1 text-sm text-[#a1a8b3]">
            {t.welcomeAdmin} {adminName}
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onBackToMenu}
            className="inline-flex min-h-[40px] items-center rounded-lg border border-[#2f343d] bg-[#23272e] px-4 py-2 text-sm font-semibold text-[#f1f3f5] transition-colors hover:bg-[#2b3038] whitespace-nowrap"
          >
            {t.backToMenu}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex min-h-[40px] items-center rounded-lg border border-red-400/35 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500/20 whitespace-nowrap"
          >
            {t.logoutBtn}
          </button>
        </div>
      </div>

      {/* 3 Admin Tabs */}
      <div
        role="tablist"
        className="mb-5 inline-flex gap-1.5 rounded-lg border border-[#2f343d] bg-[#1b1e23] p-1"
      >
        {(
          [
            { id: 'add', label: t.tabAdd },
            { id: 'edit', label: t.tabEdit },
            { id: 'delete', label: t.tabDelete },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => {
              setActiveTab(tab.id);
              setFeedback(null);
            }}
            className={`min-h-[38px] rounded-md px-4 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap ${
              activeTab === tab.id
                ? 'bg-[#23272e] text-[#f1f3f5]'
                : 'text-[#a1a8b3] hover:text-[#f1f3f5]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          role="status"
          className={`mb-5 rounded-lg border px-4 py-3 text-sm ${
            feedback.type === 'error'
              ? 'border-red-400/35 bg-red-500/10 text-red-400'
              : feedback.type === 'success'
              ? 'border-emerald-400/35 bg-emerald-500/10 text-emerald-300'
              : 'border-[#2f343d] bg-[#1b1e23] text-[#f1f3f5]'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Tab 1: Add */}
      {activeTab === 'add' && (
        <form
          onSubmit={handleAddSubmit}
          className="rounded-xl border border-[#2f343d] bg-[#1b1e23] p-6"
        >
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#a1a8b3]">
                {t.bookTitleLabel}
              </label>
              <input
                type="text"
                required
                value={addTitle}
                onChange={(e) => setAddTitle(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#2f343d] bg-[#141619] px-3.5 py-2 text-sm text-[#f1f3f5] focus:border-[#10b981] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#a1a8b3]">
                {t.gradeLabel}
              </label>
              <select
                value={addGrade}
                onChange={(e) => setAddGrade(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#2f343d] bg-[#141619] px-3.5 py-2 text-sm text-[#f1f3f5] focus:border-[#10b981] focus:outline-none"
              >
                {ALLOWED_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#a1a8b3]">
                {t.subjectLabel}
              </label>
              <select
                value={addSubject}
                onChange={(e) => setAddSubject(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#2f343d] bg-[#141619] px-3.5 py-2 text-sm text-[#f1f3f5] focus:border-[#10b981] focus:outline-none"
              >
                {ALLOWED_SUBJECTS.map((subj) => (
                  <option key={subj} value={subj}>
                    {subj}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-[#a1a8b3]">
                {t.typeLabel}
              </label>
              <select
                value={addType}
                onChange={(e) => setAddType(e.target.value)}
                className="min-h-[42px] w-full rounded-lg border border-[#2f343d] bg-[#141619] px-3.5 py-2 text-sm text-[#f1f3f5] focus:border-[#10b981] focus:outline-none"
              >
                {ALLOWED_TYPES.map((tp) => (
                  <option key={tp} value={tp}>
                    {translateBookType(lang, tp)}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <label className="mb-1.5 block text-xs font-semibold text-[#a1a8b3]">
                {t.pdfFileLabel}
              </label>
              <input
                id="preview-add-pdf"
                type="file"
                required
                accept="application/pdf,.pdf"
                onChange={(e) => setAddPdfFile(e.target.files?.[0] || null)}
                className="min-h-[42px] w-full rounded-lg border border-[#2f343d] bg-[#141619] px-3 py-2 text-sm text-[#f1f3f5] file:mr-3 file:rounded file:border-0 file:bg-[#23272e] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[#f1f3f5]"
              />
            </div>
          </div>

          <div className="mt-5">
            <button
              type="submit"
              disabled={addBusy}
              className="inline-flex min-h-[42px] items-center rounded-lg bg-[#10b981] px-5 py-2 text-sm font-semibold text-[#06281e] transition-colors hover:bg-[#059669] hover:text-white disabled:opacity-50 whitespace-nowrap"
            >
              {t.uploadBtn}
            </button>
          </div>
        </form>
      )}

      {/* Tab 2: Edit */}
      {activeTab === 'edit' && (
        <div>
          {editingBook && (
            <form
              onSubmit={handleEditSubmit}
              className="mb-6 rounded-xl border border-[#2f343d] bg-[#1b1e23] p-6"
            >
              <h3 className="mb-4 text-base font-semibold text-[#f1f3f5]">
                {t.editBookHeading}
              </h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#a1a8b3]">
                    {t.bookTitleLabel}
                  </label>
                  <input
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-[#2f343d] bg-[#141619] px-3.5 py-2 text-sm text-[#f1f3f5] focus:border-[#10b981] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#a1a8b3]">
                    {t.gradeLabel}
                  </label>
                  <select
                    value={editGrade}
                    onChange={(e) => setEditGrade(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-[#2f343d] bg-[#141619] px-3.5 py-2 text-sm text-[#f1f3f5] focus:border-[#10b981] focus:outline-none"
                  >
                    {ALLOWED_GRADES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#a1a8b3]">
                    {t.subjectLabel}
                  </label>
                  <select
                    value={editSubject}
                    onChange={(e) => setEditSubject(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-[#2f343d] bg-[#141619] px-3.5 py-2 text-sm text-[#f1f3f5] focus:border-[#10b981] focus:outline-none"
                  >
                    {ALLOWED_SUBJECTS.map((subj) => (
                      <option key={subj} value={subj}>
                        {subj}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#a1a8b3]">
                    {t.typeLabel}
                  </label>
                  <select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value)}
                    className="min-h-[42px] w-full rounded-lg border border-[#2f343d] bg-[#141619] px-3.5 py-2 text-sm text-[#f1f3f5] focus:border-[#10b981] focus:outline-none"
                  >
                    {ALLOWED_TYPES.map((tp) => (
                      <option key={tp} value={tp}>
                        {translateBookType(lang, tp)}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="md:col-span-2">
                  <label className="mb-1.5 block text-xs font-semibold text-[#a1a8b3]">
                    {t.replacePdfLabel}
                  </label>
                  <input
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={(e) => setEditPdfFile(e.target.files?.[0] || null)}
                    className="min-h-[42px] w-full rounded-lg border border-[#2f343d] bg-[#141619] px-3 py-2 text-sm text-[#f1f3f5] file:mr-3 file:rounded file:border-0 file:bg-[#23272e] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[#f1f3f5]"
                  />
                </div>
              </div>

              <div className="mt-5 flex flex-wrap gap-2.5">
                <button
                  type="submit"
                  disabled={editBusy}
                  className="inline-flex min-h-[42px] items-center rounded-lg bg-[#10b981] px-5 py-2 text-sm font-semibold text-[#06281e] transition-colors hover:bg-[#059669] hover:text-white disabled:opacity-50 whitespace-nowrap"
                >
                  {t.saveChangesBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setEditingBook(null)}
                  className="inline-flex min-h-[42px] items-center rounded-lg border border-[#2f343d] px-4 py-2 text-sm font-semibold text-[#a1a8b3] hover:bg-[#23272e] hover:text-[#f1f3f5] whitespace-nowrap"
                >
                  {t.cancelBtn}
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {books.map((book) => (
              <article
                key={book.id}
                className="flex flex-col overflow-hidden rounded-xl border border-[#2f343d] bg-[#1b1e23]"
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
                  <div className="mt-auto pt-2">
                    <button
                      type="button"
                      onClick={() => openEditBook(book)}
                      className="inline-flex min-h-[38px] w-full items-center justify-center rounded-lg border border-[#2f343d] bg-[#23272e] px-3 py-2 text-sm font-semibold text-[#f1f3f5] transition-colors hover:bg-[#2b3038] whitespace-nowrap"
                    >
                      {t.editBtn}
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      )}

      {/* Tab 3: Delete with 2-step confirmation */}
      {activeTab === 'delete' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
          {books.map((book) => {
            const step = deleteStep[book.id];
            return (
              <article
                key={book.id}
                className="flex flex-col overflow-hidden rounded-xl border border-[#2f343d] bg-[#1b1e23]"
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

                  <div className="mt-auto pt-2">
                    {!step ? (
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteStep((prev) => ({ ...prev, [book.id]: 1 }))
                        }
                        className="inline-flex min-h-[38px] w-full items-center justify-center rounded-lg border border-red-400/35 bg-red-500/10 px-3 py-2 text-sm font-semibold text-red-400 transition-colors hover:bg-red-500/20 whitespace-nowrap"
                      >
                        {t.deleteBtn}
                      </button>
                    ) : (
                      <div className="flex flex-col gap-2">
                        <p className="text-xs font-medium text-red-400">
                          {step === 1 ? t.deleteStep1Text : t.deleteStep2Text}
                        </p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              if (step === 1) {
                                setDeleteStep((prev) => ({
                                  ...prev,
                                  [book.id]: 2,
                                }));
                              } else {
                                handleConfirmDelete(book.id);
                              }
                            }}
                            className={`inline-flex min-h-[36px] flex-1 items-center justify-center rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap ${
                              step === 1
                                ? 'border border-red-400/35 bg-red-500/15 text-red-300 hover:bg-red-500/25'
                                : 'bg-red-600 text-white hover:bg-red-700'
                            }`}
                          >
                            {step === 1
                              ? t.deleteStep1Confirm
                              : t.deleteStep2Confirm}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setDeleteStep((prev) => {
                                const next = { ...prev };
                                delete next[book.id];
                                return next;
                              })
                            }
                            className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-[#2f343d] px-2.5 py-1.5 text-xs font-semibold text-[#a1a8b3] hover:bg-[#23272e] hover:text-[#f1f3f5] whitespace-nowrap"
                          >
                            {t.cancelBtn}
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
}
