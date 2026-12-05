'use client';

import { useState } from 'react';
import type { CvSnapshotDto } from '@campusjob/contracts';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ApiClientError } from '@/lib/api-client';
import { m02Api } from '@/lib/m02-api';
import { isValidHttpUrl } from '@/lib/m02-validation';
import { formatDateTime } from '@/lib/m04-api';

export function CvSnapshotViewer({ snapshot, applicationId, cvId }: { snapshot: CvSnapshotDto; applicationId: string; cvId: string }) {
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const capturedAt = snapshot.capturedAt && Number.isFinite(new Date(snapshot.capturedAt).getTime())
    ? formatDateTime(snapshot.capturedAt) : 'Chưa xác minh';
  const download = async () => {
    setDownloading(true); setError(null);
    try { await m02Api.downloadCvFile(cvId, `${snapshot.title}.pdf`, applicationId); }
    catch (cause) { setError(cause instanceof ApiClientError ? cause.message : 'Không thể tải tệp CV đã nộp.'); }
    finally { setDownloading(false); }
  };

  return <section className="space-y-4 break-words">
    <div><h3 className="font-semibold">{snapshot.title}</h3>
      <p className="text-xs text-muted-foreground">Bản chụp lúc {capturedAt}; nội dung không thay đổi theo CV gốc.</p>
      <p className="mt-2 text-sm">{snapshot.fullName} · {snapshot.email}{snapshot.phone ? ` · ${snapshot.phone}` : ''}</p>
    </div>
    <p className="whitespace-pre-wrap text-sm">{snapshot.summary || 'Không có phần giới thiệu.'}</p>
    <div><h4 className="mb-2 text-sm font-semibold">Kỹ năng</h4>
      <div className="flex flex-wrap gap-2">{snapshot.skills?.length ? snapshot.skills.map(skill => <Badge key={skill} variant="outline">{skill}</Badge>) : <p className="text-sm text-muted-foreground">Chưa khai báo kỹ năng.</p>}</div>
    </div>
    {(snapshot.educations?.length ?? 0) > 0 && <div><h4 className="text-sm font-semibold">Học vấn</h4>{snapshot.educations.map((item, index) => <div key={index} className="mt-2 rounded border p-3 text-sm">
      <p className="font-medium">{item.school} · {item.major}</p><p>{item.degree ? `${item.degree} · ` : ''}{item.startDate} – {item.isCurrent ? 'Hiện tại' : item.endDate || 'Chưa khai báo'}</p>
      {item.gpa && <p>GPA: {item.gpa}</p>}{item.description && <p className="whitespace-pre-wrap">{item.description}</p>}
    </div>)}</div>}
    {(snapshot.experiences?.length ?? 0) > 0 && <div><h4 className="text-sm font-semibold">Kinh nghiệm</h4>{snapshot.experiences.map((item, index) => <div key={index} className="mt-2 rounded border p-3 text-sm">
      <p className="font-medium">{item.position} · {item.company}</p><p>{item.startDate} – {item.isCurrent ? 'Hiện tại' : item.endDate || 'Chưa khai báo'}</p>
      {item.description && <p className="whitespace-pre-wrap">{item.description}</p>}
    </div>)}</div>}
    {(snapshot.projects?.length ?? 0) > 0 && <div><h4 className="text-sm font-semibold">Dự án</h4>{snapshot.projects.map((item, index) => <div key={index} className="mt-2 rounded border p-3 text-sm">
      <p className="font-medium">{item.name}{item.role ? ` · ${item.role}` : ''}</p>{(item.startDate || item.endDate) && <p>{item.startDate || 'Chưa khai báo'} – {item.endDate || 'Chưa khai báo'}</p>}
      {item.description && <p className="whitespace-pre-wrap">{item.description}</p>}{item.url && isValidHttpUrl(item.url) && <a className="text-primary underline" href={item.url} target="_blank" rel="noopener noreferrer">Liên kết dự án</a>}
    </div>)}</div>}
    {(snapshot.certifications?.length ?? 0) > 0 && <div><h4 className="text-sm font-semibold">Chứng chỉ</h4>{snapshot.certifications.map((item, index) => <div key={index} className="mt-2 rounded border p-3 text-sm">
      <p>{item.name} · {item.issuer}{item.issueDate ? ` · ${item.issueDate}` : ''}</p>{item.url && isValidHttpUrl(item.url) && <a className="text-primary underline" href={item.url} target="_blank" rel="noopener noreferrer">Liên kết chứng chỉ</a>}
    </div>)}</div>}
    {!!snapshot.languages?.length && <div><h4 className="text-sm font-semibold">Ngoại ngữ</h4>{snapshot.languages.map((item, index) => <p className="text-sm" key={index}>{item.language}{item.proficiency ? ` · ${item.proficiency}` : ''}</p>)}</div>}
    {error && <Alert variant="destructive">{error}</Alert>}
    {snapshot.fileAssetId ? <Button type="button" variant="outline" isLoading={downloading} onClick={() => void download()}>Tải tệp CV tại thời điểm nộp</Button> : <p className="text-sm text-muted-foreground">Bản chụp không ghi nhận tệp đính kèm.</p>}
    {snapshot.fileUrl && isValidHttpUrl(snapshot.fileUrl) && <p className="text-sm"><a className="text-primary underline" href={snapshot.fileUrl} target="_blank" rel="noopener noreferrer">Liên kết CV ghi trong bản chụp</a></p>}
  </section>;
}
