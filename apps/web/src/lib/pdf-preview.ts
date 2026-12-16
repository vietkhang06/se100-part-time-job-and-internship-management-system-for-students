'use client';

import type { PDFDocumentProxy } from 'pdfjs-dist';
import { m02Api } from './m02-api';

export interface PdfThumbnailResult {
  dataUrl: string;
  pageCount: number;
  width: number;
  height: number;
}

const bufferCache = new Map<string, ArrayBuffer>();
const inflightBufferRequests = new Map<string, Promise<ArrayBuffer>>();
const thumbnailCache = new Map<string, PdfThumbnailResult>();
const inflightThumbnails = new Map<string, Promise<PdfThumbnailResult>>();

let pdfjsPromise: Promise<typeof import('pdfjs-dist')> | null = null;

export function buildCvPdfCacheKey(
  cvId: string,
  updatedAt?: string | null,
  fileAssetId?: string | null,
): string {
  return `${cvId}::${fileAssetId || 'none'}::${updatedAt || '0'}`;
}

export function invalidateCvPdfCache(cvId?: string): void {
  if (!cvId) {
    bufferCache.clear();
    inflightBufferRequests.clear();
    thumbnailCache.clear();
    inflightThumbnails.clear();
    return;
  }
  const prefix = `${cvId}::`;
  for (const cache of [bufferCache, thumbnailCache, inflightBufferRequests, inflightThumbnails]) {
    for (const key of cache.keys()) {
      if (key.startsWith(prefix)) cache.delete(key);
    }
  }
}

async function getPdfJs(): Promise<typeof import('pdfjs-dist')> {
  if (typeof window === 'undefined') {
    throw new Error('PDF preview is only available in browser environments.');
  }
  if (!pdfjsPromise) {
    pdfjsPromise = import('pdfjs-dist').then((mod) => {
      mod.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';
      return mod;
    });
  }
  return pdfjsPromise;
}

export async function fetchCvPdfArrayBuffer(
  cvId: string,
  cacheKey: string,
): Promise<ArrayBuffer> {
  const cached = bufferCache.get(cacheKey);
  if (cached) {
    return cached.slice(0);
  }

  let pending = inflightBufferRequests.get(cacheKey);
  if (!pending) {
    pending = m02Api
      .fetchCvFileBlob(cvId)
      .then(async ({ blob }) => {
        const buf = await blob.arrayBuffer();
        if (inflightBufferRequests.get(cacheKey) === pending) bufferCache.set(cacheKey, buf);
        return buf;
      })
      .finally(() => {
        if (inflightBufferRequests.get(cacheKey) === pending) inflightBufferRequests.delete(cacheKey);
      });
    inflightBufferRequests.set(cacheKey, pending);
  }

  const resolved = await pending;
  // Clone before handing off to PDF.js worker so the cached buffer is never detached.
  return resolved.slice(0);
}

export async function loadPdfDocumentForViewer(
  cvId: string,
  cacheKey: string,
): Promise<PDFDocumentProxy> {
  const [pdfjs, data] = await Promise.all([
    getPdfJs(),
    fetchCvPdfArrayBuffer(cvId, cacheKey),
  ]);
  const task = pdfjs.getDocument({
    data: new Uint8Array(data),
    useSystemFonts: true,
  });
  return task.promise;
}

export async function renderPdfFirstPageThumbnail(
  cvId: string,
  cacheKey: string,
  targetWidth = 480,
): Promise<PdfThumbnailResult> {
  const cached = thumbnailCache.get(cacheKey);
  if (cached) return cached;

  let pending = inflightThumbnails.get(cacheKey);
  if (!pending) {
    pending = (async () => {
      const [pdfjs, data] = await Promise.all([
        getPdfJs(),
        fetchCvPdfArrayBuffer(cvId, cacheKey),
      ]);

      const loadingTask = pdfjs.getDocument({
        data: new Uint8Array(data),
        useSystemFonts: true,
      });

      const pdfDoc = await loadingTask.promise;
      try {
        const page = await pdfDoc.getPage(1);
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.max(
          0.6,
          Math.min(2.2, targetWidth / Math.max(1, baseViewport.width)),
        );
        const viewport = page.getViewport({ scale });

        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(viewport.width));
        canvas.height = Math.max(1, Math.round(viewport.height));

        const ctx = canvas.getContext('2d', { alpha: false });
        if (!ctx) {
          throw new Error('Canvas 2D context unavailable.');
        }

        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        await page.render({
          canvasContext: ctx,
          viewport,
        }).promise;

        const dataUrl = canvas.toDataURL('image/png');
        const result: PdfThumbnailResult = {
          dataUrl,
          pageCount: pdfDoc.numPages,
          width: canvas.width,
          height: canvas.height,
        };
        if (inflightThumbnails.get(cacheKey) === pending) thumbnailCache.set(cacheKey, result);
        return result;
      } finally {
        await pdfDoc.destroy();
      }
    })().finally(() => {
      if (inflightThumbnails.get(cacheKey) === pending) inflightThumbnails.delete(cacheKey);
    });

    inflightThumbnails.set(cacheKey, pending);
  }

  return pending;
}

