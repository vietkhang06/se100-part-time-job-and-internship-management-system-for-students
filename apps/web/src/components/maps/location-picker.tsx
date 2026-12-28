'use client';

import * as React from 'react';
import { MapPin, Minus, Plus } from 'lucide-react';

const TILE_SIZE = 256;
const DEFAULT_CENTER = { lat: 10.8231, lng: 106.6297 };
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function toWorldPoint(lat: number, lng: number, zoom: number) {
  const scale = TILE_SIZE * 2 ** zoom;
  const safeLat = clamp(lat, -85.05112878, 85.05112878) * Math.PI / 180;
  return {
    x: ((lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + Math.sin(safeLat)) / (1 - Math.sin(safeLat))) / (4 * Math.PI)) * scale,
  };
}

function fromWorldPoint(x: number, y: number, zoom: number) {
  const scale = TILE_SIZE * 2 ** zoom;
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  return { lat: (180 / Math.PI) * Math.atan(Math.sinh(n)), lng };
}

export function LocationPicker({
  latitude,
  longitude,
  onSelect,
}: {
  latitude: number | null;
  longitude: number | null;
  onSelect: (point: { lat: number; lng: number }) => void;
}) {
  const [center, setCenter] = React.useState(() => ({
    lat: latitude ?? DEFAULT_CENTER.lat,
    lng: longitude ?? DEFAULT_CENTER.lng,
  }));
  const [zoom, setZoom] = React.useState(13);
  const [size, setSize] = React.useState({ width: 640, height: 256 });
  const mapRef = React.useRef<HTMLDivElement>(null);
  const dragRef = React.useRef<{ x: number; y: number; worldX: number; worldY: number; moved: boolean } | null>(null);

  React.useEffect(() => {
    const element = mapRef.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const centerWorld = toWorldPoint(center.lat, center.lng, zoom);
  const tileX = Math.floor(centerWorld.x / TILE_SIZE);
  const tileY = Math.floor(centerWorld.y / TILE_SIZE);
  const originX = centerWorld.x - size.width / 2;
  const originY = centerWorld.y - size.height / 2;
  const selected = latitude != null && longitude != null;
  const selectedWorld = selected ? toWorldPoint(latitude, longitude, zoom) : null;

  React.useEffect(() => {
    if (latitude != null && longitude != null) setCenter({ lat: latitude, lng: longitude });
  }, [latitude, longitude]);

  const selectAt = (clientX: number, clientY: number) => {
    const rect = mapRef.current?.getBoundingClientRect();
    if (!rect) return;
    const point = fromWorldPoint(centerWorld.x + clientX - rect.left - rect.width / 2, centerWorld.y + clientY - rect.top - rect.height / 2, zoom);
    setCenter(point);
    onSelect(point);
  };

  return (
    <section className="space-y-2" aria-label="Chọn vị trí chi nhánh trên bản đồ">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Chọn vị trí trên bản đồ</h3>
          <p className="text-xs text-muted-foreground">Kéo bản đồ để di chuyển, bấm vào vị trí để ghim chính xác.</p>
        </div>
        <div className="flex items-center gap-1">
          <button type="button" className="grid size-9 place-items-center rounded-md border border-border bg-background hover:bg-muted" aria-label="Thu nhỏ bản đồ" onClick={() => setZoom((value) => Math.max(3, value - 1))}><Minus className="size-4" /></button>
          <button type="button" className="grid size-9 place-items-center rounded-md border border-border bg-background hover:bg-muted" aria-label="Phóng to bản đồ" onClick={() => setZoom((value) => Math.min(18, value + 1))}><Plus className="size-4" /></button>
        </div>
      </div>
      <div
        ref={mapRef}
        className="relative h-64 overflow-hidden rounded-xl border border-border bg-slate-100 touch-none cursor-crosshair"
        onPointerDown={(event) => {
          const world = toWorldPoint(center.lat, center.lng, zoom);
          dragRef.current = { x: event.clientX, y: event.clientY, worldX: world.x, worldY: world.y, moved: false };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={(event) => {
          if (!dragRef.current) return;
          const dx = event.clientX - dragRef.current.x;
          const dy = event.clientY - dragRef.current.y;
          if (Math.abs(dx) + Math.abs(dy) > 4) dragRef.current.moved = true;
          if (dragRef.current.moved) setCenter(fromWorldPoint(dragRef.current.worldX - dx, dragRef.current.worldY - dy, zoom));
        }}
        onPointerUp={(event) => {
          if (dragRef.current && !dragRef.current.moved) selectAt(event.clientX, event.clientY);
          dragRef.current = null;
        }}
        onPointerCancel={() => { dragRef.current = null; }}
      >
        {Array.from({ length: 25 }, (_, index) => {
          const dx = index % 5 - 2;
          const dy = Math.floor(index / 5) - 2;
          const x = tileX + dx;
          const y = tileY + dy;
          const tileCount = 2 ** zoom;
          if (y < 0 || y >= tileCount) return null;
          const left = x * TILE_SIZE - originX;
          const top = y * TILE_SIZE - originY;
          const wrappedX = ((x % tileCount) + tileCount) % tileCount;
          return <div key={`${zoom}-${x}-${y}`} aria-hidden="true" className="pointer-events-none absolute size-64 select-none bg-cover" style={{ left, top, backgroundImage: `url(https://tile.openstreetmap.org/${zoom}/${wrappedX}/${y}.png)` }} />;
        })}
        {selectedWorld && <MapPin aria-label="Vị trí đã chọn" className="pointer-events-none absolute size-9 -translate-x-1/2 -translate-y-full fill-primary text-white drop-shadow-md" style={{ left: selectedWorld.x - originX, top: selectedWorld.y - originY }} />}
        {!selected && <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full rounded-full bg-primary p-2 text-white shadow"><MapPin className="size-5" /></div>}
      </div>
      <p className="text-xs text-muted-foreground">Bản đồ © OpenStreetMap contributors. {selected ? `Đã ghim: ${latitude?.toFixed(6)}, ${longitude?.toFixed(6)}` : 'Chưa chọn vị trí.'}</p>
    </section>
  );
}
