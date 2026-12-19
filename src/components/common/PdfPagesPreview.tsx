/**
 * Renders a PDF (object/blob URL) as canvas pages so it displays on mobile
 * browsers that cannot show PDFs inside an iframe. Falls back to rendering
 * without the background worker, and shows an error + open link instead of
 * an empty box if rendering fails or hangs.
 */
import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const withTimeout = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);

export const PdfPagesPreview = ({ url, className }: { url: string; className?: string | undefined }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const box = ref.current;
    if (!box) return;
    box.innerHTML = '';
    setError(null);
    setLoading(true);
    const open = async (worker: boolean) => {
      const task = pdfjs.getDocument(worker ? url : ({ url, disableWorker: true } as any));
      try { return await withTimeout(task.promise, 8000); } catch (e) { task.destroy?.(); throw e; }
    };
    (async () => {
      try {
        let doc;
        try { doc = await open(true); } catch { doc = await open(false); }
        const width = box.clientWidth || 600;
        const dpr = window.devicePixelRatio || 1;
        for (let i = 1; i <= doc.numPages; i++) {
          if (cancelled) return;
          const page = await doc.getPage(i);
          const base = page.getViewport({ scale: 1 });
          const vp = page.getViewport({ scale: (width / base.width) * dpr });
          const canvas = document.createElement('canvas');
          canvas.width = vp.width;
          canvas.height = vp.height;
          canvas.style.width = '100%';
          canvas.style.display = 'block';
          canvas.className = 'mb-2 bg-background shadow-xs';
          await withTimeout(page.render({ canvasContext: canvas.getContext('2d')!, viewport: vp }).promise, 10000);
          if (cancelled) return;
          box.appendChild(canvas);
          if (i === 1) setLoading(false);
        }
        if (!cancelled && doc.numPages === 0) setError('This invoice has no pages to show');
      } catch (e: any) {
        if (!cancelled) setError('Could not display the invoice here');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [url]);

  return (
    <div className={className ?? 'w-full max-h-[70vh] overflow-auto rounded border bg-muted p-2'}>
      {loading && !error && (
        <div className="flex items-center justify-center gap-2 py-10 text-xs text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" /> Loading invoice…
        </div>
      )}
      {error && (
        <p className="py-6 text-center text-xs text-destructive">
          {error}.{' '}
          <a href={url} target="_blank" rel="noreferrer" className="text-primary underline">Open invoice</a>
        </p>
      )}
      <div ref={ref} />
    </div>
  );
};

export default PdfPagesPreview;
