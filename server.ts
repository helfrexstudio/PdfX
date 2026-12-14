import crypto from 'crypto';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, 'data');
const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const UPLOAD_PDF_DIR = path.resolve(UPLOAD_DIR, 'pdfs');
const UPLOAD_COVER_DIR = path.resolve(UPLOAD_DIR, 'covers');
const BOOKS_DB_PATH = path.resolve(DATA_DIR, 'books.json');

const ADMIN_FULL_NAME = 'Mustafa Əliyev';
const ADMIN_PASSWORD_SALT = 'helfrex_salt_v1';
const ADMIN_PASSWORD_HASH =
  process.env.HELFREX_ADMIN_HASH ||
  'da3065d1f5423097506835897b0bc5dcd261f5a5d7d4b87e1269311e9aed0915';

const TOKEN_SECRET =
  process.env.HELFREX_TOKEN_SECRET && process.env.HELFREX_TOKEN_SECRET.length >= 32
    ? process.env.HELFREX_TOKEN_SECRET
    : crypto.randomBytes(32).toString('hex');

const ALLOWED_GRADES = [7, 8, 9, 10, 11];
const ALLOWED_SUBJECTS = [
  'Azərbaycan dili',
  'Ədəbiyyat',
  'Riyaziyyat',
  'Fizika',
  'Kimya',
  'Biologiya',
  'Azərbaycan tarixi',
  'Ümumi tarix',
  'Coğrafiya',
  'İnformatika',
  'İngilis dili',
  'Rus dili',
];
const ALLOWED_TYPES = ['Dərslik', 'İş Dəftəri', 'Digər'];

export interface BookRecord {
  id: number;
  title: string;
  grade: number;
  subject: string;
  book_type: string;
  pdf_path: string;
  cover_path: string | null;
  created_at: string;
  updated_at: string;
}

function ensureStorageDirs(): void {
  for (const dir of [DATA_DIR, UPLOAD_DIR, UPLOAD_PDF_DIR, UPLOAD_COVER_DIR]) {
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }
}

function buildSamplePdfBuffer(title: string, linesPerPage: string[][]): Buffer {
  const objects: string[] = [];
  const pageObjectIds: number[] = [];

  objects.push('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');
  objects.push('');
  objects.push(
    '3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n'
  );

  let nextObjId = 4;
  for (let i = 0; i < linesPerPage.length; i++) {
    const pageId = nextObjId++;
    const contentId = nextObjId++;
    pageObjectIds.push(pageId);

    const escapePdfText = (s: string) =>
      s
        .replace(/[^\x20-\x7E]/g, (ch) => {
          const map: Record<string, string> = {
            'ə': 'e',
            'Ə': 'E',
            'ğ': 'g',
            'Ğ': 'G',
            'ş': 's',
            'Ş': 'S',
            'ç': 'c',
            'Ç': 'C',
            'ö': 'o',
            'Ö': 'O',
            'ü': 'u',
            'Ü': 'U',
            'ı': 'i',
            'İ': 'I',
          };
          return map[ch] || ' ';
        })
        .replace(/\\/g, '\\\\')
        .replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)');

    const lines = linesPerPage[i];
    let stream = 'BT\n/F1 20 Tf\n56 760 Td\n';
    stream += `(${escapePdfText(title)}) Tj\n`;
    stream += '/F1 12 Tf\n0 -28 Td\n';
    stream += `(Page ${i + 1} of ${linesPerPage.length}) Tj\n`;
    stream += '/F1 13 Tf\n0 -36 Td\n';
    for (const line of lines) {
      stream += `(${escapePdfText(line)}) Tj\n0 -22 Td\n`;
    }
    stream += 'ET\n';

    const contentByteLen = Buffer.byteLength(stream, 'utf8');
    objects.push(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );
    objects.push(
      `${contentId} 0 obj\n<< /Length ${contentByteLen} >>\nstream\n${stream}endstream\nendobj\n`
    );
  }

  objects[1] = `2 0 obj\n<< /Type /Pages /Kids [${pageObjectIds
    .map((id) => `${id} 0 R`)
    .join(' ')}] /Count ${pageObjectIds.length} >>\nendobj\n`;

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n`;
  pdf += '0000000000 65535 f \n';
  for (let i = 1; i <= objects.length; i++) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function seedSampleLibraryIfEmpty(): void {
  ensureStorageDirs();
  if (fs.existsSync(BOOKS_DB_PATH)) {
    return;
  }

  const mathPdfPath = path.join(UPLOAD_PDF_DIR, 'sample_riyaziyyat_9.pdf');
  const azLangPdfPath = path.join(UPLOAD_PDF_DIR, 'sample_az_dili_7.pdf');

  fs.writeFileSync(
    mathPdfPath,
    buildSamplePdfBuffer('Riyaziyyat 9 - Derslik', [
      ['Fesil 1: Kvadrat kokler ve heqiqi ededler', '1.1 Hesabi kvadrat kokun xasseleri', 'Numune: sqrt(64) = 8, sqrt(25 * 4) = 10'],
      ['Fesil 2: Kvadrat tenlikler', 'ax^2 + bx + c = 0 tenliyinin diskriminanti', 'D = b^2 - 4ac, x = (-b +- sqrt(D)) / 2a'],
      ['Fesil 3: Funksiyalar ve qrafikler', 'y = kx + b xetti funksiyasinin qurulması', 'Kesisme noqtelerinin tapilmasi'],
      ['Fesil 4: Hendese esaslari', 'Ucbucaqlarin oxsarligi ve Pifaqor teoremi', 'a^2 + b^2 = c^2'],
      ['Fesil 5: Yekun tapsiriqlar', 'Ozunu yoxla testleri ve cavablar', 'Qeydler ucun sagdaki sararmis Not Defteri vereqinden istifade edin.'],
    ])
  );

  fs.writeFileSync(
    azLangPdfPath,
    buildSamplePdfBuffer('Azerbaycan dili 7 - Is Defteri', [
      ['Movzu 1: Nitq hisseleri', 'Isim, sifet, say ve evezliyin morfoloji tehlili', 'Tapsiriq 1: Verilmis metnden feilleri secin.'],
      ['Movzu 2: Durgu isareleri', 'Vergul, tire ve iki noqtenin islenme meqamlari', 'Tapsiriq 2: Cumleleri tamamlayin.'],
      ['Movzu 3: Metn tehlili', 'Verilmis suallari cavablandirin.', 'Qelem ile hem PDF hem de Not Defteri uzerinde yaza bilersiniz.'],
    ])
  );

  const now = new Date().toISOString();
  const initialBooks: BookRecord[] = [
    {
      id: 1,
      title: 'Riyaziyyat 9',
      grade: 9,
      subject: 'Riyaziyyat',
      book_type: 'Dərslik',
      pdf_path: 'uploads/pdfs/sample_riyaziyyat_9.pdf',
      cover_path: null,
      created_at: now,
      updated_at: now,
    },
    {
      id: 2,
      title: 'Azərbaycan dili 7 — İş dəftəri',
      grade: 7,
      subject: 'Azərbaycan dili',
      book_type: 'İş Dəftəri',
      pdf_path: 'uploads/pdfs/sample_az_dili_7.pdf',
      cover_path: null,
      created_at: now,
      updated_at: now,
    },
  ];

  fs.writeFileSync(BOOKS_DB_PATH, JSON.stringify(initialBooks, null, 2), 'utf8');
}

function readBooks(): BookRecord[] {
  seedSampleLibraryIfEmpty();
  try {
    const raw = fs.readFileSync(BOOKS_DB_PATH, 'utf8');
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((row) => ({
      id: Number(row.id),
      title: String(row.title),
      grade: Number(row.grade),
      subject: String(row.subject),
      book_type: String(row.book_type),
      pdf_path: String(row.pdf_path),
      cover_path: row.cover_path ? String(row.cover_path) : null,
      created_at: String(row.created_at),
      updated_at: String(row.updated_at),
    }));
  } catch {
    return [];
  }
}

function writeBooks(books: BookRecord[]): void {
  ensureStorageDirs();
  fs.writeFileSync(BOOKS_DB_PATH, JSON.stringify(books, null, 2), 'utf8');
}

function createAdminToken(fullName: string): string {
  const payload = {
    sub: fullName,
    iat: Math.floor(Date.now() / 1000),
    exp: Math.floor(Date.now() / 1000) + 28800,
    jti: crypto.randomBytes(8).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyAdminToken(req: Request, res: Response, next: NextFunction): void {
  const auth = req.header('authorization') || '';
  const bearerMatch = /^Bearer\s+(.+)$/i.exec(auth.trim());
  const token = bearerMatch ? bearerMatch[1].trim() : (req.header('x-admin-token') || '').trim();

  if (!token || !token.includes('.')) {
    res.status(401).json({ ok: false, error_code: 'unauthorized', message: 'Admin session missing.' });
    return;
  }

  const [encoded, sig] = token.split('.', 2);
  const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(encoded).digest('base64url');
  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');

  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    res.status(401).json({ ok: false, error_code: 'unauthorized', message: 'Invalid admin token.' });
    return;
  }

  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (payload.sub !== ADMIN_FULL_NAME || Number(payload.exp) < Math.floor(Date.now() / 1000)) {
      res.status(401).json({ ok: false, error_code: 'unauthorized', message: 'Admin token expired.' });
      return;
    }
    next();
  } catch {
    res.status(401).json({ ok: false, error_code: 'unauthorized', message: 'Invalid token payload.' });
  }
}

function safeTimingEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function isValidPdfBuffer(filePath: string): boolean {
  try {
    const fd = fs.openSync(filePath, 'r');
    const buf = Buffer.alloc(5);
    fs.readSync(fd, buf, 0, 5, 0);
    fs.closeSync(fd);
    return buf.toString('utf8') === '%PDF-';
  } catch {
    return false;
  }
}

function saveBase64Cover(coverData: string | undefined): string | null {
  const raw = (coverData || '').trim();
  if (!raw) return null;
  const match = /^data:image\/(png|jpeg|jpg|webp);base64,(.+)$/i.exec(raw);
  if (!match) return null;
  const ext = match[1].toLowerCase() === 'jpeg' ? 'jpg' : match[1].toLowerCase();
  const binary = Buffer.from(match[2], 'base64');
  if (binary.length === 0 || binary.length > 5 * 1024 * 1024) return null;

  ensureStorageDirs();
  const filename = `cover_${crypto.randomBytes(8).toString('hex')}.${ext}`;
  fs.writeFileSync(path.join(UPLOAD_COVER_DIR, filename), binary);
  return `uploads/covers/${filename}`;
}

function safeUnlinkUpload(relativePath: string | null | undefined): void {
  if (!relativePath) return;
  const cleaned = relativePath.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!cleaned.startsWith('uploads/')) return;
  const resolved = path.resolve(DATA_DIR, cleaned);
  if (resolved.startsWith(UPLOAD_DIR + path.sep) && fs.existsSync(resolved)) {
    fs.unlinkSync(resolved);
  }
}

const upload = multer({
  dest: path.resolve(DATA_DIR, 'tmp'),
  limits: { fileSize: 50 * 1024 * 1024 },
});

async function startServer(): Promise<void> {
  seedSampleLibraryIfEmpty();

  const app = express();
  app.use(express.json({ limit: '10mb' }));
  app.use('/uploads', express.static(UPLOAD_DIR));

  app.get('/api/books', (req: Request, res: Response) => {
    const q = String(req.query.q || '').trim().toLowerCase();
    const grade = String(req.query.grade || 'all').trim();
    const subject = String(req.query.subject || 'all').trim();
    const bookType = String(req.query.book_type || 'all').trim();

    const books = readBooks()
      .filter((b) => {
        if (q && !b.title.toLowerCase().includes(q)) return false;
        if (grade !== 'all' && String(b.grade) !== grade) return false;
        if (subject !== 'all' && b.subject !== subject) return false;
        if (bookType !== 'all' && b.book_type !== bookType) return false;
        return true;
      })
      .sort((a, b) => b.id - a.id);

    res.json({ ok: true, books });
  });

  app.post('/api/admin/login', (req: Request, res: Response) => {
    const fullName = String(req.body?.full_name || '').trim();
    const password = String(req.body?.password || '');

    if (!fullName || !password) {
      res.status(400).json({ ok: false, message: 'Full name and password are required.' });
      return;
    }

    const digest = crypto
      .createHash('sha256')
      .update(`${ADMIN_PASSWORD_SALT}:${password}`)
      .digest('hex');

    if (
      !safeTimingEqualStrings(fullName, ADMIN_FULL_NAME) ||
      !safeTimingEqualStrings(digest, ADMIN_PASSWORD_HASH)
    ) {
      res.status(401).json({ ok: false, message: 'Invalid admin credentials.' });
      return;
    }

    const token = createAdminToken(ADMIN_FULL_NAME);
    res.json({
      ok: true,
      token,
      admin: { full_name: ADMIN_FULL_NAME },
    });
  });

  app.post(
    '/api/books',
    verifyAdminToken,
    upload.single('pdf_file'),
    (req: Request, res: Response) => {
      const file = req.file;
      const cleanupTmp = () => {
        if (file && fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      };

      const title = String(req.body?.title || '').trim();
      const grade = Number(req.body?.grade || 0);
      const subject = String(req.body?.subject || '').trim();
      const bookType = String(req.body?.book_type || '').trim();
      const coverData = String(req.body?.cover_data || '');

      if (!title || title.length > 255) {
        cleanupTmp();
        res.status(400).json({ ok: false, message: 'Valid title is required.' });
        return;
      }
      if (!ALLOWED_GRADES.includes(grade)) {
        cleanupTmp();
        res.status(400).json({ ok: false, message: 'Grade must be 7-11.' });
        return;
      }
      if (!ALLOWED_SUBJECTS.includes(subject)) {
        cleanupTmp();
        res.status(400).json({ ok: false, message: 'Invalid subject.' });
        return;
      }
      if (!ALLOWED_TYPES.includes(bookType)) {
        cleanupTmp();
        res.status(400).json({ ok: false, message: 'Invalid book type.' });
        return;
      }

      if (!file || !isValidPdfBuffer(file.path)) {
        cleanupTmp();
        res.status(400).json({ ok: false, message: 'A valid PDF file is required.' });
        return;
      }

      ensureStorageDirs();
      const pdfFileName = `book_${crypto.randomBytes(8).toString('hex')}.pdf`;
      const pdfDest = path.join(UPLOAD_PDF_DIR, pdfFileName);
      fs.renameSync(file.path, pdfDest);

      const coverPath = saveBase64Cover(coverData);
      const books = readBooks();
      const nextId = books.reduce((max, b) => Math.max(max, b.id), 0) + 1;
      const now = new Date().toISOString();

      const created: BookRecord = {
        id: nextId,
        title,
        grade,
        subject,
        book_type: bookType,
        pdf_path: `uploads/pdfs/${pdfFileName}`,
        cover_path: coverPath,
        created_at: now,
        updated_at: now,
      };

      books.push(created);
      writeBooks(books);
      res.status(201).json({ ok: true, book: created });
    }
  );

  app.post(
    '/api/books/:id/update',
    verifyAdminToken,
    upload.single('pdf_file'),
    (req: Request, res: Response) => {
      const file = req.file;
      const cleanupTmp = () => {
        if (file && fs.existsSync(file.path)) {
          fs.unlinkSync(file.path);
        }
      };

      const id = Number(req.params.id);
      const books = readBooks();
      const idx = books.findIndex((b) => b.id === id);
      if (idx === -1) {
        cleanupTmp();
        res.status(404).json({ ok: false, message: 'Book not found.' });
        return;
      }

      const title = String(req.body?.title || '').trim();
      const grade = Number(req.body?.grade || 0);
      const subject = String(req.body?.subject || '').trim();
      const bookType = String(req.body?.book_type || '').trim();
      const coverData = String(req.body?.cover_data || '');

      if (!title || !ALLOWED_GRADES.includes(grade) || !ALLOWED_SUBJECTS.includes(subject) || !ALLOWED_TYPES.includes(bookType)) {
        cleanupTmp();
        res.status(400).json({ ok: false, message: 'Invalid book metadata.' });
        return;
      }

      const existing = books[idx];
      let nextPdfPath = existing.pdf_path;
      let nextCoverPath = existing.cover_path;

      if (file) {
        if (!isValidPdfBuffer(file.path)) {
          cleanupTmp();
          res.status(400).json({ ok: false, message: 'Replacement file is not a valid PDF.' });
          return;
        }
        ensureStorageDirs();
        const pdfFileName = `book_${crypto.randomBytes(8).toString('hex')}.pdf`;
        const pdfDest = path.join(UPLOAD_PDF_DIR, pdfFileName);
        fs.renameSync(file.path, pdfDest);
        safeUnlinkUpload(existing.pdf_path);
        nextPdfPath = `uploads/pdfs/${pdfFileName}`;

        const savedCover = saveBase64Cover(coverData);
        if (savedCover) {
          safeUnlinkUpload(existing.cover_path);
          nextCoverPath = savedCover;
        }
      }

      const updated: BookRecord = {
        ...existing,
        title,
        grade,
        subject,
        book_type: bookType,
        pdf_path: nextPdfPath,
        cover_path: nextCoverPath,
        updated_at: new Date().toISOString(),
      };

      books[idx] = updated;
      writeBooks(books);
      res.json({ ok: true, book: updated });
    }
  );

  app.delete('/api/books/:id', verifyAdminToken, (req: Request, res: Response) => {
    const id = Number(req.params.id);
    const books = readBooks();
    const idx = books.findIndex((b) => b.id === id);
    if (idx === -1) {
      res.status(404).json({ ok: false, message: 'Book not found.' });
      return;
    }

    const [removed] = books.splice(idx, 1);
    safeUnlinkUpload(removed.pdf_path);
    safeUnlinkUpload(removed.cover_path);
    writeBooks(books);
    res.json({ ok: true, deleted_id: id });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Helfrex server running on http://0.0.0.0:${port}`);
  });
}

startServer();
