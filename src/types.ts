export interface BookItem {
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
