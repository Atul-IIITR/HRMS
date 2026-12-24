import fs from 'node:fs';
import path from 'node:path';
import { logger } from '../../lib/logger';

export interface DocumentSection {
  section: string;
  page: number;
  content: string;
}

export interface ExtractedDocument {
  fileName: string;
  fullText: string;
  /** Whitespace-normalized text used for evidence verification. */
  normalizedText: string;
  sections: DocumentSection[];
  pageCount: number;
}

const cache = new Map<string, { mtimeMs: number; doc: ExtractedDocument }>();

export function normalizeWhitespace(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Extract raw text from a PDF (maintained `pdf-parse`) or a text/markdown file. */
async function extractText(filePath: string): Promise<{ text: string; pageCount: number }> {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.pdf') {
    // Import the library module directly to avoid pdf-parse's debug self-test on index.
    // eslint-disable-next-line @typescript-eslint/no-var-requires, @typescript-eslint/no-require-imports
    const pdfParse = require('pdf-parse/lib/pdf-parse.js') as (b: Buffer) => Promise<{ text: string; numpages: number }>;
    const buffer = fs.readFileSync(filePath);
    const parsed = await pdfParse(buffer);
    return { text: parsed.text, pageCount: parsed.numpages || 1 };
  }
  const text = fs.readFileSync(filePath, 'utf8');
  // Treat form-feeds (if any) as page breaks; otherwise single page.
  const pageCount = (text.match(/\f/g)?.length ?? 0) + 1;
  return { text, pageCount };
}

/**
 * Split document text into sections by heading. Recognizes Markdown headings (`#`),
 * numbered headings ("1. Title"), and short ALL-CAPS / Title-case heading lines.
 * Page is best-effort (incremented on form-feed page breaks).
 */
function splitIntoSections(text: string): DocumentSection[] {
  const lines = text.split(/\r?\n/);
  const sections: DocumentSection[] = [];
  let current: DocumentSection | null = null;
  let page = 1;

  const isHeading = (line: string): string | null => {
    const trimmed = line.trim();
    if (!trimmed) return null;
    const md = trimmed.match(/^#{1,6}\s+(.*)$/);
    if (md) return md[1].trim();
    const numbered = trimmed.match(/^(\d+(?:\.\d+)*)[.)]\s+(.{3,80})$/);
    if (numbered && numbered[2].length < 80) return trimmed;
    // Short heading-like line (no terminal punctuation, few words).
    if (trimmed.length <= 60 && /^[A-Z0-9][\w &/,'-]+$/.test(trimmed) && trimmed.split(' ').length <= 8) {
      return trimmed;
    }
    return null;
  };

  for (const raw of lines) {
    if (raw.includes('\f')) page += 1;
    const heading = isHeading(raw);
    if (heading) {
      if (current) sections.push(current);
      current = { section: heading, page, content: '' };
    } else if (current) {
      current.content += (current.content ? '\n' : '') + raw;
    } else {
      current = { section: 'Preamble', page, content: raw };
    }
  }
  if (current) sections.push(current);
  return sections.filter((s) => s.content.trim().length > 0);
}

/** Find the first supported document file in a directory. */
export function findDocumentFile(dir: string, preferredExts = ['.pdf', '.md', '.txt']): string | null {
  if (!fs.existsSync(dir)) return null;
  const files = fs.readdirSync(dir).filter((f) => !f.startsWith('.'));
  for (const ext of preferredExts) {
    const match = files.find((f) => path.extname(f).toLowerCase() === ext);
    if (match) return path.join(dir, match);
  }
  return null;
}

export function listDocumentFiles(dir: string, exts = ['.pdf', '.md', '.txt']): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => !f.startsWith('.') && exts.includes(path.extname(f).toLowerCase()))
    .sort()
    .map((f) => path.join(dir, f));
}

/** Load + extract + section-split a document, cached by path and mtime. */
export async function loadDocument(filePath: string): Promise<ExtractedDocument> {
  const stat = fs.statSync(filePath);
  const cached = cache.get(filePath);
  if (cached && cached.mtimeMs === stat.mtimeMs) return cached.doc;

  const { text, pageCount } = await extractText(filePath);
  const doc: ExtractedDocument = {
    fileName: path.basename(filePath),
    fullText: text,
    normalizedText: normalizeWhitespace(text),
    sections: splitIntoSections(text),
    pageCount,
  };
  cache.set(filePath, { mtimeMs: stat.mtimeMs, doc });
  logger.debug({ file: doc.fileName, sections: doc.sections.length }, 'Document loaded');
  return doc;
}

/** Verify a quoted evidence string actually appears in the source (whitespace-insensitive). */
export function evidenceIsGrounded(evidence: string, sourceNormalized: string): boolean {
  const needle = normalizeWhitespace(evidence);
  if (needle.length < 8) return false; // too short to be a meaningful citation
  return sourceNormalized.toLowerCase().includes(needle.toLowerCase());
}
