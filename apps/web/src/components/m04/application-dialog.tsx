'use client';

import { useEffect, useRef, useState, type FormEventHandler } from 'react';
import Link from 'next/link';
import { CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, Clock3, Copy, FileText, Info, Plus, Send, Upload, Zap } from 'lucide-react';
import type { CvListItemDto, PublicJobPostingDto } from '@campusjob/contracts';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { EmptyState } from '@/components/ui/empty-state';
import { useApplicationScore, ScoreBreakdown } from './application-score';
import './application.css';

interface Props {
  job: PublicJobPostingDto;
  cvs: CvListItemDto[];
  cv?: CvListItemDto | null;
  choose: (id: string) => void;
  letter: string;
  setLetter: (text: string) => void;
  template: string;
  error: string | null;
  busy: boolean;
  submit: FormEventHandler<HTMLFormElement>;
  close: () => void;
  manage: () => void;
}

export function ApplicationDialog({ job, cvs, cv, choose, letter, setLetter, template, busy, error, submit, close, manage }: Props) {
  const [view, setView] = useState<'apply' | 'pick' | 'score'>('apply');
  const { gap, score, value, message, retry } = useApplicationScore(job, cv);
  const opener = useRef<HTMLButtonElement | null>(null);
  const body = useRef<HTMLDivElement>(null);
  const pick = view === 'pick';
  const apply = view === 'apply';
  const company = job.companyName || 'Doanh nghiệp';
  const back = () => setView('apply');
  function openSubview(next: 'pick' | 'score', trigger: HTMLButtonElement) {
    opener.current = trigger;
    setView(next);
  }
  useEffect(() => {
    if (apply) opener.current?.focus();
    else body.current?.focus();
  }, [apply]);

  const copyNotice = <p className="nh-copy"><b>CampusJob lưu bản sao CV tại thời điểm nộp.</b> Chỉnh sửa CV sau này sẽ không thay đổi hồ sơ đã gửi.</p>;
  return (
    <Dialog isOpen onClose={busy ? () => undefined : apply ? close : back}
      className={'nh-modal nh-' + view}
      title={pick ? 'Chọn CV' : <span className="nh-heading">
        <span className="nh-mark"><Zap size={25} /></span>
        <span>{apply ? <><span aria-hidden="true" className="nh-title">Ứng tuyển</span><span className="nh-mobile-title" aria-hidden="true">{job.title}</span><span className="sr-only">Ứng tuyển {job.title}</span></> : 'Chi tiết điểm'}
          <small aria-hidden="true"><span className="nh-title">{job.title} ・ </span>{company}</small>
        </span>
      </span>}
      footer={pick || !cv ? null : apply ? (
        <div className="nh-footer">{copyNotice}
          <Button variant="outline" disabled={busy} onClick={close}>Hủy</Button>
          <Button type="submit" form="submit-application" isLoading={busy}><Send size={18} /> Nộp hồ sơ</Button>
        </div>
      ) : <div className="flex justify-end"><Button onClick={back}><ChevronLeft size={18} />Quay lại ứng tuyển</Button></div>}>
      <div tabIndex={-1} ref={body} className="outline-none">
        {pick && <div className="nh-options">
          <p>Chọn một CV để đối chiếu lại kỹ năng và điểm phù hợp.</p>
          {cvs.map(option => (
            <button key={option.id} type="button" aria-pressed={option.id === cv?.id}
              onClick={() => { choose(option.id); back(); }}>
              <FileText size={20} />
              <span><b>{option.title}</b><small>{option.skills?.join(', ') || 'Chưa khai báo kỹ năng'}</small></span>
              {option.id === cv?.id && <CheckCircle2 size={20} className="text-emerald-600" />}
            </button>
          ))}
        </div>}
        {view === 'score' && score && cv && <ScoreBreakdown score={score} title={cv.title} />}
        <form id="submit-application" onSubmit={submit} hidden={!apply}>
          {error && <Alert variant="destructive">{error}</Alert>}
          {cv ? <div className="nh-form">
            <div className="nh-resume">
              <div className="nh-row"><b>CV ứng tuyển</b><button type="button" disabled={busy} onClick={manage}>Quản lý CV</button></div>
              <button type="button" className="nh-choice" aria-label={`Chọn CV: ${cv.title}`} data-cv-id={cv.id} disabled={busy} aria-haspopup="dialog"
                onClick={event => openSubview('pick', event.currentTarget)}>
                <FileText size={34} /><b>{cv.title}</b>{cv.isDefault && <span>Mặc định</span>}<ChevronDown size={16} />
              </button>
              <div className="nh-create" inert={busy} aria-disabled={busy}>
                <Link href={`/candidate/cvs?applyTo=${job.id}&action=upload`}><Upload size={16} />Tải CV lên</Link>
                <Link href={`/candidate/cvs?applyTo=${job.id}&action=create`}><Plus size={16} />Tạo CV mới</Link>
              </div>
            </div>
            <aside className="nh-match">
              <div className="flex items-center gap-4">
                {typeof value === 'number' && Number.isFinite(value) && <div className="nh-ring" style={{ background: 'conic-gradient(var(--nh-blue) ' + value + '%, var(--track) 0)' }}>
                  <div><b>{value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}</b>/ 100</div>
                </div>}
                <div><b>Điểm phù hợp</b>
                  <small role="status"><Clock3 size={13} />{message}</small>
                  {retry && <button type="button" disabled={busy} onClick={retry}>Thử lại</button>}
                </div>
              </div>
              <p>Điểm tham khảo khi đối chiếu CV với tin tuyển dụng, không dự báo kết quả tuyển dụng.</p>
              {gap.jobHasRequiredSkills && <div className="nh-skills">
                <div className="nh-row"><b>Kỹ năng đáp ứng</b><b>{gap.matchedSkills.length}/{gap.requiredSkills.length}</b></div>
                {gap.matchedSkills.map(skill => <span key={skill} className="nh-met">✓ {skill}</span>)}
                {gap.missingSkills.map(skill => <span key={skill}><span className="sr-only">Thiếu: </span>{skill}</span>)}
              </div>}
              {score && <button className="nh-more" type="button" disabled={busy} onClick={event => openSubview('score', event.currentTarget)}>Xem chi tiết điểm <ChevronRight size={16} /></button>}
              <small className="nh-mobile-note"><Info size={14} /> Điểm chỉ mang tính tham khảo.</small>
            </aside>
            <div className="nh-letter">
              <div className="nh-row"><label htmlFor="cover-letter">Thư giới thiệu</label>
                {(!letter || letter === template) && <button type="button" disabled={busy} onClick={() => setLetter(letter ? '' : template)}>
                  <Copy size={15} />{letter ? 'Xóa mẫu' : 'Dùng mẫu'}
                </button>}
              </div>
              <textarea id="cover-letter" placeholder="Giới thiệu ngắn về kinh nghiệm và lý do bạn muốn ứng tuyển vị trí này."
                disabled={busy} value={letter} onChange={event => setLetter(event.target.value)} />
              <div className="nh-row">Không bắt buộc <span>{letter.length} ký tự</span></div>
            </div>
            {copyNotice}
          </div> : <EmptyState title="Bạn chưa có CV" description="Sau khi lưu CV, bạn sẽ quay lại tin này để tiếp tục ứng tuyển."
            actionLabel="Tải lên hoặc tạo CV" onAction={manage} />}
        </form>
      </div>
    </Dialog>
  );
}
