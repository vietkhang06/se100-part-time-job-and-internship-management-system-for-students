'use client';

import { useEffect, useState } from 'react';
import type { CvListItemDto, MatchingResultDto, PublicJobPostingDto } from '@campusjob/contracts';
import { analyzeCvSkillGap } from '@/lib/cv-skill-match';
import { m04Api } from '@/lib/m04-api';
import { FileText } from 'lucide-react';
import { matchingLabel } from './matching-score';

export function useApplicationScore(job: PublicJobPostingDto, cv?: CvListItemDto | null) {
  const gap = analyzeCvSkillGap(cv?.skills, job.skills);
  const [score, setScore] = useState<MatchingResultDto>();
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const reason = !gap.jobHasRequiredSkills && !gap.cvHasSkills
    ? 'Chưa đủ thông tin kỹ năng để tính điểm phù hợp.'
    : !gap.jobHasRequiredSkills ? 'Tin tuyển dụng chưa nêu kỹ năng yêu cầu.'
    : !gap.cvHasSkills ? 'CV chưa có danh sách kỹ năng' : null;

  useEffect(() => {
    setScore(undefined);
    setFailed(false);
    if (reason || !cv) return;
    let active = true;
    m04Api.previewMatching(job.id, cv.id).then(result => {
      if (!active) return;
      if (result?.state) setScore(result);
      else setFailed(true);
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [job.id, cv, reason, attempt]);

  const value = score?.state === 'AVAILABLE' ? score.value :
    score?.state === 'PROVISIONAL' ? score.coreScore : null;
  return {
    gap, score, value,
    message: reason || (failed ? 'Chưa thể tính điểm phù hợp.' :
      !score ? 'Đang tính điểm…' : value == null ? 'Chưa có điểm phù hợp' : 'Tạm tính'),
    retry: failed ? () => setAttempt(n => n + 1) : undefined,
  };
}

const names = {
  R: 'Kỹ năng bắt buộc', P: 'Kỹ năng ưu tiên', E: 'Kinh nghiệm',
  D: 'Học vấn', J: 'Độ phủ từ khóa CV', S: 'Tương đồng nội dung',
};
const number = new Intl.NumberFormat('vi-VN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function ScoreBreakdown({ score, title }: { score: MatchingResultDto; title: string }) {
  const factors = score.factors ?? [];
  const skipped = factors.filter(f => f.status === 'NOT_APPLICABLE').map(f => names[f.name]);
  return (
    <section className="nh-breakdown">
      <div className="nh-row"><div><b>{title}</b><small>Điểm {score.state === 'AVAILABLE' ? 'phù hợp' : 'tạm tính'}</small></div>
        <strong>{matchingLabel(score).replace('Tạm tính ', '').replace('.', ',')}</strong>
      </div>
      {score.required && <p className="flex items-center gap-2"><FileText size={16} />
        Đáp ứng {score.required.matched}/{score.required.total} kỹ năng.
        {score.required.missing.length > 0 && ' CV chưa có ' + score.required.missing.join(', ') + '.'}
      </p>}
      {!!factors.length && <table>
        <thead><tr><th>Tiêu chí</th><th>Điểm</th><th>Trọng số</th><th>Đóng góp</th></tr></thead>
        <tbody>{factors.filter(f => f.status !== 'NOT_APPLICABLE').map(f => (
          <tr key={f.name}>
            <th scope="row">{names[f.name]}{f.status === 'MISSING_EVIDENCE' && ' (thiếu minh chứng)'}</th>
            <td>{number.format(f.score)}</td><td>{number.format(f.effectiveWeight * 100)}%</td>
            <td>{number.format(f.weightedContribution)}</td>
          </tr>
        ))}</tbody>
      </table>}
      {!!skipped.length && <p><b className="block">Không áp dụng</b>{skipped.join(', ')} có trọng số 0%.</p>}
      <small>Học vấn dựa trên từ khóa, chưa xác minh bằng cấp. Độ phủ xét toàn bộ CV, chưa chấm riêng từng dự án. GitHub chưa được xác minh nên chưa tính điểm.</small>
      <small>Điểm chỉ để tham khảo. Nhà tuyển dụng quyết định kết quả.</small>
    </section>
  );
}
