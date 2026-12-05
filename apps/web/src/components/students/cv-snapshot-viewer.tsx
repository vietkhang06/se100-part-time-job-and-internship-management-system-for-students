'use client';

import * as React from 'react';
import { Download, ExternalLink, FileText } from 'lucide-react';
import type { CvSnapshotDto } from '@campusjob/contracts';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { m02Api } from '@/lib/m02-api';
import { formatM02ErrorMessage, isValidHttpUrl } from '@/lib/m02-validation';
import { formatDateTime } from '@/lib/m04-api';
import {
  analyzeCvSkillGap,
  formatMatchingScoreLabel,
  type MatchingScoreView,
} from '@/lib/cv-skill-match';

export interface SkillGapNoticeProps {
  cvSkills?: readonly string[] | null;
  requiredSkills?: readonly string[] | null;
  emptyCvLabel?: string;
}

/** Displays skill coverage and missing required skills clearly without inventing a numeric score. */
export function SkillGapNotice({
  cvSkills,
  requiredSkills,
  emptyCvLabel = 'CV chưa khai báo kỹ năng — chưa đủ dữ liệu kỹ năng đầu vào.',
}: SkillGapNoticeProps) {
  const analysis = React.useMemo(
    () => analyzeCvSkillGap(cvSkills, requiredSkills),
    [cvSkills, requiredSkills],
  );

  const hasJobSkillsProp = requiredSkills !== undefined && requiredSkills !== null;

  return (
    <div className="space-y-2.5">
      {!analysis.cvHasSkills && (
        <Alert variant="warning" title="CV chưa có danh sách kỹ năng">
          {emptyCvLabel}
        </Alert>
      )}

      {hasJobSkillsProp && !analysis.jobHasRequiredSkills && (
        <p className="text-xs text-muted-foreground">
          Tin tuyển dụng chưa khai báo danh sách kỹ năng yêu cầu (<code>requiredSkills</code> rỗng).
        </p>
      )}

      {analysis.jobHasRequiredSkills && (
        <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-2 text-xs">
          {analysis.matchedSkills.length > 0 && (
            <div>
              <p className="font-medium text-foreground mb-1">
                Kỹ năng đáp ứng ({analysis.matchedSkills.length}/{analysis.requiredSkills.length}):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {analysis.matchedSkills.map((skill) => (
                  <Badge key={skill} variant="success">
                    {skill}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          {analysis.missingSkills.length > 0 ? (
            <div>
              <p className="font-medium text-amber-800 dark:text-amber-300 mb-1">
                Kỹ năng tin yêu cầu còn thiếu ({analysis.missingSkills.length}):
              </p>
              <div className="flex flex-wrap gap-1.5">
                {analysis.missingSkills.map((skill) => (
                  <Badge key={skill} variant="warning">
                    Thiếu: {skill}
                  </Badge>
                ))}
              </div>
            </div>
          ) : (
            <p className="font-medium text-emerald-700 dark:text-emerald-300">
              CV đã có đủ các kỹ năng yêu cầu của tin ({analysis.requiredSkills.length} kỹ năng).
            </p>
          )}
        </div>
      )}
    </div>
  );
}

export interface CvSnapshotViewerProps {
  snapshot: CvSnapshotDto;
  applicationId?: string;
  requiredSkills?: readonly string[] | null;
  matchingScore?: MatchingScoreView | null;
  coverLetter?: string | null;
}

/** Renders the complete immutable C-03 CV snapshot captured at application time. */
export function CvSnapshotViewer({
  snapshot,
  applicationId,
  requiredSkills,
  matchingScore,
  coverLetter,
}: CvSnapshotViewerProps) {
  const [downloading, setDownloading] = React.useState(false);
  const [downloadError, setDownloadError] = React.useState<string | null>(null);

  const hasFileAsset = Boolean(snapshot.fileAssetId);
  const isLegacyFileReference = !Object.prototype.hasOwnProperty.call(snapshot, 'fileAssetId');
  const hasExternalUrl = Boolean(snapshot.fileUrl && isValidHttpUrl(snapshot.fileUrl));
  const educations = Array.isArray(snapshot.educations) ? snapshot.educations : [];
  const experiences = Array.isArray(snapshot.experiences) ? snapshot.experiences : [];
  const projects = Array.isArray(snapshot.projects) ? snapshot.projects : [];
  const certifications = Array.isArray(snapshot.certifications) ? snapshot.certifications : [];
  const skills = Array.isArray(snapshot.skills) ? snapshot.skills : [];

  const handleDownloadSnapshotFile = async () => {
    setDownloading(true);
    setDownloadError(null);
    try {
      const slug = (snapshot.title || 'cv-snapshot')
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/gi, '-')
        .replace(/^-|-$/g, '');
      await m02Api.downloadCvFile(
        snapshot.originalCvId,
        `${slug || 'cv-snapshot'}.pdf`,
        applicationId,
      );
    } catch (err) {
      setDownloadError(
        formatM02ErrorMessage(err, 'Không thể tải tệp CV từ bản chụp snapshot này.'),
      );
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-5 text-sm">
      <div className="rounded-lg border border-border bg-muted/30 p-3.5 space-y-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-foreground">{snapshot.title}</h3>
            <p className="text-sm text-foreground mt-0.5">
              {snapshot.fullName} · {snapshot.email}
              {snapshot.phone ? ` · ${snapshot.phone}` : ' · Chưa có SĐT'}
            </p>
          </div>
          <Badge variant="secondary">Snapshot C-03 bất biến</Badge>
        </div>

        <p className="text-xs text-muted-foreground tabular-nums">
          Chụp lúc {formatDateTime(snapshot.capturedAt)} · Mã snapshot:{' '}
          <span className="font-mono">{snapshot.snapshotId.slice(0, 8)}</span>
        </p>

        {matchingScore && (
          <p className="text-xs text-muted-foreground">
            {formatMatchingScoreLabel(matchingScore)}
          </p>
        )}

        {(hasFileAsset || hasExternalUrl) && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {hasFileAsset && (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                isLoading={downloading}
                onClick={() => void handleDownloadSnapshotFile()}
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tải tệp CV snapshot</span>
              </Button>
            )}
            {hasExternalUrl && snapshot.fileUrl && (
              <a
                href={snapshot.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-background px-3 text-xs font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mở liên kết CV ngoài</span>
              </a>
            )}
          </div>
        )}

        {!hasFileAsset && !hasExternalUrl && (
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground pt-0.5">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isLegacyFileReference
              ? 'Snapshot cũ không ghi nhận tệp đính kèm; không thể xác minh tệp đã nộp để tải xuống.'
              : 'Bản nộp dùng nội dung CV trực tuyến (không đính kèm tệp tại thời điểm nộp).'}</span>
          </p>
        )}

        {downloadError && (
          <Alert variant="destructive" title="Chưa tải được tệp CV snapshot">
            {downloadError}
          </Alert>
        )}
      </div>

      <section className="space-y-2">
        <h4 className="font-semibold text-foreground">Kỹ năng trong snapshot</h4>
        {skills.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {skills.map((skill) => (
              <Badge key={skill} variant="outline">
                {skill}
              </Badge>
            ))}
          </div>
        )}
        <SkillGapNotice
          cvSkills={skills}
          requiredSkills={requiredSkills}
          emptyCvLabel="CV tại thời điểm nộp chưa khai báo kỹ năng — chưa đủ dữ liệu kỹ năng cho matching score."
        />
      </section>

      <section className="space-y-1.5">
        <h4 className="font-semibold text-foreground">Mục tiêu nghề nghiệp</h4>
        <p className="whitespace-pre-wrap text-sm text-muted-foreground">
          {snapshot.summary?.trim() || 'Không có phần giới thiệu.'}
        </p>
      </section>

      {educations.length > 0 && (
        <section className="space-y-2">
          <h4 className="font-semibold text-foreground">Học vấn</h4>
          <div className="space-y-2.5">
            {educations.map((edu, idx) => (
              <div key={edu.id || idx} className="border-l-2 border-primary/50 pl-3 space-y-0.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 font-medium text-foreground">
                  <span>{edu.school}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {edu.startDate} — {edu.isCurrent || !edu.endDate ? 'Hiện tại' : edu.endDate}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">
                  Chuyên ngành: {edu.major}{edu.degree ? ` · ${edu.degree}` : ''}
                  {edu.gpa ? ` · GPA: ${edu.gpa}` : ''}
                </p>
                {edu.description && (
                  <p className="whitespace-pre-wrap text-xs text-foreground/90">{edu.description}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {experiences.length > 0 && (
        <section className="space-y-2">
          <h4 className="font-semibold text-foreground">Kinh nghiệm làm việc</h4>
          <div className="space-y-2.5">
            {experiences.map((exp, idx) => (
              <div key={exp.id || idx} className="border-l-2 border-primary/50 pl-3 space-y-0.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 font-medium text-foreground">
                  <span>{exp.position}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {exp.startDate} — {exp.isCurrent || !exp.endDate ? 'Hiện tại' : exp.endDate}
                  </span>
                </div>
                <p className="text-xs font-medium text-primary">{exp.company}</p>
                {exp.description && (
                  <p className="whitespace-pre-wrap text-xs text-foreground/90">{exp.description}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {projects.length > 0 && (
        <section className="space-y-2">
          <h4 className="font-semibold text-foreground">Dự án</h4>
          <div className="space-y-2.5">
            {projects.map((proj, idx) => (
              <div key={proj.id || idx} className="border-l-2 border-primary/50 pl-3 space-y-0.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 font-medium text-foreground">
                  <span>{proj.name}</span>
                  {(proj.startDate || proj.endDate) && (
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {proj.startDate || ''}
                      {proj.endDate ? ` — ${proj.endDate}` : ''}
                    </span>
                  )}
                </div>
                {proj.role && <p className="text-xs text-muted-foreground">Vai trò: {proj.role}</p>}
                {proj.url && isValidHttpUrl(proj.url) && (
                  <a
                    href={proj.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block text-xs text-primary underline break-all"
                  >
                    {proj.url}
                  </a>
                )}
                {proj.description && (
                  <p className="whitespace-pre-wrap text-xs text-foreground/90">{proj.description}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {certifications.length > 0 && (
        <section className="space-y-2">
          <h4 className="font-semibold text-foreground">Chứng chỉ</h4>
          <div className="space-y-2">
            {certifications.map((cert, idx) => (
              <div key={cert.id || idx} className="border-l-2 border-primary/50 pl-3 space-y-0.5">
                <p className="font-medium text-foreground">{cert.name}</p>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {cert.issuer}
                  {cert.issueDate ? ` · ${cert.issueDate}` : ''}
                </p>
                {cert.url && isValidHttpUrl(cert.url) && (
                  <a
                    href={cert.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block text-xs text-primary underline break-all"
                  >
                    {cert.url}
                  </a>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {!!snapshot.languages?.length && <section className="space-y-2"><h4 className="font-semibold text-foreground">Ngoại ngữ</h4>{snapshot.languages.map((item, index) => <p key={index}>{item.language}{item.proficiency ? ` · ${item.proficiency}` : ''}</p>)}</section>}
      {coverLetter && (
        <Alert title="Thư giới thiệu">
          <p className="whitespace-pre-wrap">{coverLetter}</p>
        </Alert>
      )}
    </div>
  );
}

