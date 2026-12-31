'use client';

import * as React from 'react';
import type { SanctionDto } from '@campusjob/contracts';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  SANCTION_STATUS_LABEL,
  SANCTION_STATUS_VARIANT,
  SANCTION_TYPE_LABEL,
  formatDate,
  formatDateTime,
} from '@/lib/m05-labels';

export function SanctionItems({
  sanctions,
  onOpen,
}: {
  sanctions: SanctionDto[];
  /** Có thì hiện nút "Chi tiết" (trang quản trị). */
  onOpen?: (id: string) => void;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full min-w-[820px] text-left text-sm">
        <thead className="border-b border-border bg-secondary/40 text-xs uppercase text-muted-foreground"><tr><th className="px-4 py-3">Đối tượng</th><th className="px-4 py-3">Hình thức</th><th className="px-4 py-3">Trạng thái</th><th className="px-4 py-3">Thời hạn</th><th className="px-4 py-3">Lý do</th>{onOpen && <th className="px-4 py-3 text-right">Thao tác</th>}</tr></thead>
        <tbody className="divide-y divide-border">{sanctions.map(s => <tr key={s.id} className="align-top hover:bg-secondary/20"><td className="px-4 py-3"><div className="font-medium">{s.targetLabel || (s.targetType === 'COMPANY' ? 'Doanh nghiệp (không còn tên)' : 'Sinh viên (không còn tên)')}</div><div className="text-xs text-muted-foreground">{s.targetType === 'COMPANY' ? 'Doanh nghiệp' : 'Sinh viên'}</div></td><td className="px-4 py-3">{SANCTION_TYPE_LABEL[s.type] ?? s.type}</td><td className="px-4 py-3"><Badge variant={SANCTION_STATUS_VARIANT[s.status] ?? 'outline'}>{SANCTION_STATUS_LABEL[s.status] ?? s.status}</Badge></td><td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDateTime(s.startsAt)}<div>{s.endsAt ? `Đến ${formatDate(s.endsAt)}` : 'Không thời hạn'}</div></td><td className="max-w-sm px-4 py-3"><p className="line-clamp-2 text-muted-foreground">{s.reason}</p>{s.liftedAt && <p className="mt-1 text-xs">Thu hồi {formatDateTime(s.liftedAt)}</p>}</td>{onOpen && <td className="px-4 py-3 text-right"><Button type="button" size="sm" variant="outline" onClick={() => onOpen(s.id)}>Chi tiết</Button></td>}</tr>)}</tbody>
      </table>
    </div>
  );
}
