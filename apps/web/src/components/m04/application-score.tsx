'use client';

import { useEffect, useState } from 'react';
import type { CvListItemDto, MatchingResultDto, PublicJobPostingDto } from '@campusjob/contracts';
import { analyzeCvSkillGap } from '@/lib/cv-skill-match';
import { m04Api } from '@/lib/m04-api';
import { MatchingScoreDetails } from './matching-score';

export function ApplicationScore({ job, cv }: { job: PublicJobPostingDto; cv: CvListItemDto }) {
  const gap = analyzeCvSkillGap(cv.skills, job.skills);
  const [score, setScore] = useState<MatchingResultDto>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const reason = !gap.jobHasRequiredSkills && !gap.cvHasSkills
    ? 'Chưa đủ thông tin kỹ năng để tính điểm phù hợp.'
    : !gap.jobHasRequiredSkills ? 'Tin tuyển dụng chưa nêu kỹ năng yêu cầu.'
    : !gap.cvHasSkills ? 'CV của bạn chưa có thông tin kỹ năng.' : null;

  useEffect(() => {
    if (reason) return;
    let active = true;
    m04Api.previewMatching(job.id, cv.id).then(result => {
      if (!active) return;
      if (result?.state) setScore(result);
      else setFailed(true);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [job.id, cv.id, reason, attempt]);

  const value = score?.state === 'AVAILABLE' ? score.value :
    score?.state === 'PROVISIONAL' ? score.coreScore : null;
  return (
    <aside className="flex min-w-0 flex-col gap-4 rounded-2xl border border-[#cbdafa] bg-[#f2f6ff] dark:border-slate-700 dark:bg-slate-800 p-4 text-sm sm:p-5">
      <div className="flex flex-wrap items-center gap-4">
        {typeof value === 'number' && Number.isFinite(value) && (
          <div className="size-24 rounded-full p-1.5" style={{ background: 'conic-gradient(#2453eb ' + value + '%, #cedbfc 0)' }}>
            <div className="flex h-full flex-col items-center justify-center rounded-full bg-card">
              <strong className="text-2xl">{value.toLocaleString('vi-VN', { maximumFractionDigits: 1 })}</strong>/ 100
            </div>
          </div>
        )}
        <div><h3 className="text-base font-bold">Điểm phù hợp</h3>
          <p role="status" className="mt-1 text-muted-foreground">
            {reason || (failed ? 'Chưa thể tính điểm phù hợp.' : !score ? 'Đang tính điểm…' :
              value == null ? 'Chưa có điểm phù hợp' : 'Tạm tính')}
          </p>
        </div>
      </div>
      {failed && <button type="button" className="text-primary underline" onClick={() => {
        setFailed(false);
        setAttempt(n => n + 1);
      }}>Thử lại</button>}
      <p className="text-muted-foreground">Điểm tham khảo khi đối chiếu CV với tin tuyển dụng, không dự báo kết quả tuyển dụng.</p>
      {gap.jobHasRequiredSkills && (
        <div className="border-t pt-4">
          <div className="flex justify-between font-semibold">Kỹ năng đáp ứng <span>{gap.matchedSkills.length}/{gap.requiredSkills.length}</span></div>
          <div className="mt-3 flex flex-wrap gap-2">
            {gap.matchedSkills.map(skill => <span key={skill} className="rounded-lg bg-blue-100 dark:bg-blue-950 px-2 py-1 text-primary">✓ {skill}</span>)}
            {gap.missingSkills.map(skill => <span key={skill} className="rounded-lg bg-card px-2 py-1">{skill}</span>)}
          </div>
        </div>
      )}
      {score && <details className="mt-auto">
        <summary className="cursor-pointer rounded-lg border bg-card p-3 text-center font-semibold">Xem chi tiết điểm</summary>
        <MatchingScoreDetails score={score} />
      </details>}
    </aside>
  );
}
