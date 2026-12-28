'use client';

import * as React from 'react';
import { ExternalLink, MapPin, CheckCircle2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

type Selection = { mapUrl: string; latitude: number | null; longitude: number | null };

export function getMapTarget(raw: string): { embedUrl: string; latitude: number | null; longitude: number | null } | null {
  const value = raw.trim();
  if (!value) return null;
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  const host = url.hostname.toLowerCase();
  if (!(host === 'google.com' || host.endsWith('.google.com') || host === 'maps.app.goo.gl' || host === 'goo.gl')) return null;
  if (!url.pathname.includes('/maps') && host !== 'maps.app.goo.gl' && host !== 'goo.gl') return null;

  const patterns = [/@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/, /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/];
  const coordinateMatch = patterns.map((pattern) => value.match(pattern)).find(Boolean);
  const latitude = coordinateMatch ? Number(coordinateMatch[1]) : null;
  const longitude = coordinateMatch ? Number(coordinateMatch[2]) : null;
  if (latitude !== null && (Math.abs(latitude) > 90 || Math.abs(longitude ?? 0) > 180)) return null;

  const query = url.searchParams.get('q') ?? url.searchParams.get('query') ?? url.searchParams.get('ll');
  const placePath = url.pathname.match(/\/maps\/place\/([^/]+)/)?.[1];
  const target = coordinateMatch ? `${latitude},${longitude}` : query ?? (placePath ? decodeURIComponent(placePath.replaceAll('+', ' ')) : value);
  return { embedUrl: `https://www.google.com/maps?q=${encodeURIComponent(target)}&output=embed`, latitude, longitude };
}

export function LocationPicker({ value, onConfirm }: { value?: string | null; onConfirm: (selection: Selection) => void }) {
  const [draft, setDraft] = React.useState(value ?? '');
  const [confirmed, setConfirmed] = React.useState(value ?? '');
  const parsed = getMapTarget(draft);
  const hasChanged = draft.trim() !== confirmed;

  React.useEffect(() => {
    setDraft(value ?? '');
    setConfirmed(value ?? '');
  }, [value]);

  const confirm = () => {
    if (!parsed) return;
    const mapUrl = draft.trim();
    onConfirm({ mapUrl, latitude: parsed.latitude, longitude: parsed.longitude });
    setConfirmed(mapUrl);
  };

  return (
    <section className="space-y-3 rounded-xl border border-border bg-card p-3" aria-label="Chọn vị trí bằng liên kết Google Maps">
      <div className="flex items-start gap-2">
        <MapPin aria-hidden="true" className="mt-1 size-5 shrink-0 text-primary" />
        <div>
          <h3 className="text-sm font-semibold text-foreground">Vị trí trên Google Maps</h3>
          <p className="text-xs text-muted-foreground">Dán liên kết Google Maps. Bản xem trước sẽ cập nhật để bạn kiểm tra trước khi chốt.</p>
        </div>
      </div>
      <Input label="Liên kết Google Maps" type="url" placeholder="https://maps.google.com/... hoặc https://maps.app.goo.gl/..." value={draft} onChange={(event) => setDraft(event.target.value)} />
      {parsed ? (
        <>
          <div className="overflow-hidden rounded-lg border border-border bg-muted">
            <iframe title="Xem trước vị trí Google Maps" className="h-56 w-full" src={parsed.embedUrl} loading="lazy" referrerPolicy="strict-origin-when-cross-origin" />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <a href={draft.trim()} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
              Mở liên kết gốc <ExternalLink className="size-3.5" aria-hidden="true" />
            </a>
            <Button type="button" variant={hasChanged ? 'primary' : 'outline'} size="sm" onClick={confirm} disabled={!hasChanged} className="gap-2">
              <CheckCircle2 className="size-4" aria-hidden="true" />
              {hasChanged ? 'Chốt vị trí này' : 'Đã chốt vị trí'}
            </Button>
          </div>
          {parsed.latitude !== null && parsed.longitude !== null && <p className="text-xs text-muted-foreground">Tọa độ nhận diện: {parsed.latitude.toFixed(6)}, {parsed.longitude.toFixed(6)}</p>}
        </>
      ) : !draft.trim() && confirmed ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-muted/30 p-3">
          <p className="text-sm text-muted-foreground">Liên kết vị trí hiện tại đã được lưu.</p>
          <Button type="button" variant="outline" size="sm" onClick={() => {
            onConfirm({ mapUrl: '', latitude: null, longitude: null });
            setConfirmed('');
          }}>Xóa vị trí đã lưu</Button>
        </div>
      ) : draft.trim() ? (
        <p role="status" className="text-sm text-destructive">Liên kết chưa đúng định dạng Google Maps. Hãy sao chép liên kết Chia sẻ từ Google Maps.</p>
      ) : (
        <div className="grid h-32 place-items-center rounded-lg border border-dashed border-border bg-muted/30 text-sm text-muted-foreground">Bản đồ xem trước sẽ hiện ở đây</div>
      )}
    </section>
  );
}
