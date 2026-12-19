import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { supabase } from '@/integrations/supabase/client';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { ZoomIn } from 'lucide-react';

interface PublicNotice {
  id: string; subject: string; content: string | null; image_url: string | null; link: string | null;
  payment_product_id: string | null; payment_variant: string | null; payment_amount: number | null; product_name: string | null;
}

/** Shows active notices for the student's branch every visit, in the set order; a linked product opens its shop category. */
export default function HelloNoticesPopup({ enabled, studentKey, branchId, onOrder, onDone }: {
  enabled: boolean; studentKey: string; branchId: string; onOrder: (productId: string) => void;
  /** Called once all notices are closed (or there are none), so later pop-ups can show. */
  onDone?: ((studentKey: string) => void) | undefined;
}) {
  // Dismissed only for this visit, so every notice shows again next time.
  const [seen, setSeen] = useState<string[]>([]);
  const { data = [], isFetched, isError } = useQuery({
    queryKey: ['hello-notices', branchId],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('get_public_notices' as any, { p_branch_id: branchId });
      if (error) throw error;
      return (data || []) as PublicNotice[];
    },
    enabled: !!branchId,
    staleTime: 60_000,
  });
  const [showFullImage, setShowFullImage] = useState(false);
  const current = useMemo(() => data.find((n) => !seen.includes(n.id)), [data, seen]);
  const dismiss = () => {
    if (!current) return;
    const next = [...seen, current.id];
    setShowFullImage(false);
    setSeen(next);
  };
  const finished = (!branchId || isFetched || isError) && !current;
  useEffect(() => { if (finished) onDone?.(studentKey); }, [finished, studentKey]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!enabled || !current) return null;
  return (
    <>
    <Dialog open onOpenChange={(o) => !o && !showFullImage && dismiss()}>
      <DialogContent className="max-w-[95vw] sm:max-w-md max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="break-words">{current.subject}</DialogTitle></DialogHeader>
        {current.image_url && (
          <button type="button" aria-label="Enlarge image" onClick={() => setShowFullImage(true)} className="relative group cursor-zoom-in block w-full">
            <img src={current.image_url} alt={current.subject} className="max-w-full rounded" />
            <span className="absolute bottom-2 right-2 rounded-full bg-black/50 p-1.5"><ZoomIn className="h-4 w-4 text-white" /></span>
          </button>
        )}
        {current.content && <div className="text-sm whitespace-pre-wrap break-words" dangerouslySetInnerHTML={/<[a-z]/i.test(current.content) ? { __html: current.content } : undefined}>{/<[a-z]/i.test(current.content) ? undefined : current.content}</div>}
        {current.link && <a href={current.link} target="_blank" rel="noreferrer" className="text-sm text-primary underline break-all">{current.link}</a>}
        {current.payment_product_id && (
          <p className="text-sm">
            <span className="font-medium">{current.product_name || 'Item'}</span>
            {current.payment_variant ? ` · ${current.payment_variant}` : ''}
            {current.payment_amount != null ? ` · $${Number(current.payment_amount).toFixed(2)}` : ''}
          </p>
        )}
        <DialogFooter className="gap-2">
          <Button variant="outline" onClick={dismiss}>Close</Button>
          {current.payment_product_id && <Button onClick={() => { const id = current.payment_product_id!; dismiss(); onOrder(id); }}>Order / Pay</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
    {current.image_url && (
      <Dialog open={showFullImage} onOpenChange={setShowFullImage}>
        <DialogContent className="max-w-[95vw] max-h-[95vh] p-2">
          <DialogHeader><DialogTitle className="text-sm break-words">{current.subject}</DialogTitle></DialogHeader>
          <img src={current.image_url} alt={current.subject} className="w-full h-auto max-h-[85vh] object-contain rounded-md" />
        </DialogContent>
      </Dialog>
    )}
    </>
  );
}
