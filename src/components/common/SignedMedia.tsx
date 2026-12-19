/**
 * Helpers to display media stored in (now-private) Supabase buckets.
 * They accept a stored URL (which may be an old public-format URL)
 * and resolve it to a short-lived signed URL when needed.
 */
import { useEffect, useState, ImgHTMLAttributes, AnchorHTMLAttributes } from 'react';
import { resolveStorageUrl } from '@/utils/storageUrl';

export const useResolvedUrl = (storedUrl?: string | null): string | null => {
  const [resolved, setResolved] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!storedUrl) {
      setResolved(null);
      return;
    }
    resolveStorageUrl(storedUrl).then((u) => {
      if (!cancelled) setResolved(u);
    });
    return () => {
      cancelled = true;
    };
  }, [storedUrl]);

  return resolved;
};

interface SignedImageProps extends Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> {
  src?: string | null | undefined;
  fallback?: React.ReactNode | undefined;
}

export const SignedImage = ({ src, fallback = null, ...rest }: SignedImageProps) => {
  const [state, setState] = useState<{ src?: string | null | undefined; url: string | null; done: boolean }>({ url: null, done: false });
  useEffect(() => {
    let cancelled = false;
    setState({ src, url: null, done: !src });
    if (src) resolveStorageUrl(src).then((u) => { if (!cancelled) setState({ src, url: u, done: true }); });
    return () => { cancelled = true; };
  }, [src]);
  if (!state.url) return <>{fallback}</>;
  return <img src={state.url} {...rest} />;
};

/** SignedImage with visible loading / error text, for full-size previews. */
export const SignedImageWithStatus = ({ src, ...rest }: SignedImageProps) => {
  const [url, setUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<'loading' | 'ok' | 'error'>('loading');
  useEffect(() => {
    let cancelled = false;
    setUrl(null); setStatus('loading');
    if (!src) { setStatus('error'); return; }
    resolveStorageUrl(src).then((u) => { if (cancelled) return; if (u) setUrl(u); else setStatus('error'); });
    return () => { cancelled = true; };
  }, [src]);
  return (
    <>
      {status === 'loading' && <p className="text-xs text-muted-foreground">Loading…</p>}
      {status === 'error' && <p className="text-xs text-destructive">Couldn't load proof</p>}
      {url && status !== 'error' && <img src={url} {...rest} onLoad={() => setStatus('ok')} onError={() => setStatus('error')} />}
    </>
  );
};

interface SignedLinkProps extends Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'> {
  href?: string | null | undefined;
  children: React.ReactNode;
}

export const SignedLink = ({ href, children, onClick, ...rest }: SignedLinkProps) => {
  const resolved = useResolvedUrl(href);
  const handleClick = async (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (onClick) onClick(e);
    if (e.defaultPrevented) return;
    if (!href) return;
    // If already resolved, let the browser follow the signed href naturally.
    if (resolved && resolved !== href) return;
    // Otherwise prevent default and resolve on demand before opening.
    e.preventDefault();
    const r = await resolveStorageUrl(href);
    if (r) window.open(r, rest.target ?? '_blank', 'noopener,noreferrer');
  };
  return (
    <a href={resolved ?? href ?? '#'} {...rest} onClick={handleClick}>
      {children}
    </a>
  );
};

/** Open a stored URL in a new tab, resolving signed URL if needed. */
export const openSignedUrl = async (storedUrl?: string | null) => {
  if (!storedUrl) return;
  const resolved = await resolveStorageUrl(storedUrl);
  if (resolved) window.open(resolved, '_blank', 'noopener,noreferrer');
};
