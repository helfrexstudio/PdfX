import { useEffect, useState } from 'react';
import { LangCode, translateBookType } from '../i18n';
import { pdfjsLib } from '../pdfUtils';
import { BookItem } from '../types';

interface BookCoverProps {
  book: BookItem;
  lang: LangCode;
}

export function BookCover({ book, lang }: BookCoverProps) {
  const [renderedThumb, setRenderedThumb] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const explicitCoverUrl = book.cover_path
    ? book.cover_path.startsWith('/') || book.cover_path.startsWith('http')
      ? book.cover_path
      : `/${book.cover_path}`
    : null;

  useEffect(() => {
    setImgFailed(false);
    setRenderedThumb(null);
    if (explicitCoverUrl) return;

    let cancelled = false;
    const pdfUrl =
      book.pdf_path.startsWith('/') || book.pdf_path.startsWith('http')
        ? book.pdf_path
        : `/${book.pdf_path}`;

    (async () => {
      try {
        const doc = await pdfjsLib.getDocument({ url: pdfUrl }).promise;
        const page = await doc.getPage(1);
        const viewport = page.getViewport({ scale: 0.55 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        await page.render({ canvasContext: ctx, canvas, viewport }).promise;
        if (!cancelled) {
          setRenderedThumb(canvas.toDataURL('image/jpeg', 0.8));
        }
      } catch {
        // Fallback container stays visible
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [book.id, book.pdf_path, explicitCoverUrl]);

  const activeSrc = explicitCoverUrl && !imgFailed ? explicitCoverUrl : renderedThumb;

  if (activeSrc) {
    return (
      <div className="aspect-[3/4] w-full overflow-hidden border-b border-[#2f343d] bg-[#23272e]">
        <img
          src={activeSrc}
          alt={book.title}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div className="flex aspect-[3/4] w-full flex-col justify-between border-b border-[#2f343d] bg-gradient-to-br from-[#21252c] to-[#171a1f] p-5 text-[#a1a8b3]">
      <span className="text-xs font-medium text-[#767e8a]">
        {book.grade} · {book.subject}
      </span>
      <span className="line-clamp-3 text-base font-bold leading-snug text-[#f1f3f5]">
        {book.title}
      </span>
      <span className="text-xs text-[#767e8a]">
        {translateBookType(lang, book.book_type)}
      </span>
    </div>
  );
}
