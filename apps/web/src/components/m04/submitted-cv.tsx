import { useState } from 'react';
import { Download, ExternalLink, FileText, BriefcaseBusiness } from 'lucide-react';
import { m02Api } from '@/lib/m02-api';
import { formatM02ErrorMessage, isValidHttpUrl } from '@/lib/m02-validation';
import { formatDateTime, type ApplicationItem } from '@/lib/m04-api';

export function SubmittedCv({ item, open, children }: {
  item: ApplicationItem;
  open: () => void;
  children: React.ReactNode;
}) {
  const cv = item.cvSnapshot;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const external = cv.fileUrl && isValidHttpUrl(cv.fileUrl) ? cv.fileUrl : null;
  async function download() {
    setError('');
    setBusy(true);
    try {
      await m02Api.downloadCvFile(cv.originalCvId, cv.title.replace(/[^\p{L}\d ._-]/gu, '') || 'CV', item.id);
    } catch (e) {
      setError(formatM02ErrorMessage(e, 'Chưa tải được bản CV đã nộp.'));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="nh-submitted">
      <button className="nh-preview" type="button" onClick={open} aria-label="Xem chi tiết">
        <span aria-hidden="true" className="nh-paper">
          {cv.fileAssetId || external ? <FileText size={26} /> : <>
            <strong>{cv.fullName}</strong>
            <b>Hồ sơ cá nhân</b>
            <span>{cv.summary?.slice(0, 90)}</span>
            <b>Kỹ năng</b>
            <span>{cv.skills?.join(' · ')}</span>
          </>}
        </span>
        <span className="min-w-0">
          <b>{cv.title}</b>
          <span className="flex items-center gap-1.5 text-primary"><BriefcaseBusiness size={15} />
            {cv.fileAssetId ? 'CV tải lên' : external ? 'Liên kết CV' : 'Tạo bằng CampusJob'}
          </span>
          <span>{formatDateTime(item.createdAt)}</span>
        </span>
      </button>
      <div className="nh-cv-actions">
        {cv.fileAssetId ? <button type="button" disabled={busy} onClick={download}><Download size={16} />{busy ? 'Đang tải…' : 'Tải CV'}</button> :
          external ? <a href={external} target="_blank" rel="noreferrer"><ExternalLink size={16} />Mở CV</a> :
          <button type="button" onClick={open}><FileText size={16} />Xem CV</button>}
        {children}
      </div>
      {error && <p role="alert" className="w-full text-destructive">{error}</p>}
    </div>
  );
}
