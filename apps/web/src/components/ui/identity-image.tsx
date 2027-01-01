'use client';

import { useEffect, useState } from 'react';
import { m02Api } from '@/lib/m02-api';
import { resolveCompanyLogoUrl } from '@/lib/m03-api';

export function IdentityImage({ name, src, alt, className = 'size-9', square = false }: {
  name: string;
  src?: string | null;
  alt?: string;
  className?: string;
  square?: boolean;
}) {
  const [loaded, setLoaded] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const initials = name.trim().split(/\s+/).filter(Boolean).slice(0, 2)
    .map((word) => Array.from(word)[0]).join('').toLocaleUpperCase('vi') || 'CJ';
  const resolvedSrc = resolveCompanyLogoUrl(src);
  return (
    <span className={`relative inline-grid shrink-0 place-items-center overflow-hidden bg-primary/10 font-semibold text-primary ${square ? 'rounded-lg' : 'rounded-full'} ${className}`}>
      <span aria-hidden="true">{initials}</span>
      {resolvedSrc && failed !== resolvedSrc && (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={resolvedSrc} src={resolvedSrc} alt={alt ?? ''} onLoad={() => setLoaded(resolvedSrc)} onError={() => setFailed(resolvedSrc)}
          className={`absolute inset-0 size-full ${square ? 'bg-card object-contain p-0.5' : 'object-cover'} ${loaded === resolvedSrc ? '' : 'opacity-0'}`} />
      )}
    </span>
  );
}

export function StudentIdentityImage({ url, name, className }: {
  url?: string | null;
  name: string;
  className?: string;
}) {
  const [image, setImage] = useState<{ source: string; blob: string }>();
  useEffect(() => {
    if (!url) return;
    let cancelled = false;
    let blob: string | undefined;
    void m02Api.fetchProfileAvatarBlob(url).then((result) => {
      if (cancelled) return;
      blob = URL.createObjectURL(result);
      setImage({ source: url, blob });
    }).catch(() => undefined);
    return () => {
      cancelled = true;
      if (blob) URL.revokeObjectURL(blob);
    };
  }, [url]);
  return <IdentityImage name={name} src={image?.source === url ? image?.blob : undefined} className={className} />;
}