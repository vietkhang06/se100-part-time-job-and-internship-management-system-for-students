'use client';

import * as React from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { Spinner } from '@/components/ui/spinner';
import { ErrorState } from '@/components/ui/error-state';
import { formatFileSize, getMimeTypeLabel, isValidHttpUrl } from '@/lib/m02-validation';
import type { CvDto } from '@campusjob/contracts';

export interface CvPreviewModalProps {
  isOpen: boolean;
  loading: boolean;
  loadError: string | null;
  onRetryLoad: () => void;
  cv: CvDto | null;
  userFullName?: string;
  userEmail?: string;
  downloading: boolean;
  downloadError: string | null;
  onDownload: (cv: CvDto) => void;
  onClose: () => void;
}

export function CvPreviewModal({
  isOpen,
  loading,
  loadError,
  onRetryLoad,
  cv,
  userFullName,
  userEmail,
  downloading,
  downloadError,
  onDownload,
  onClose,
}: CvPreviewModalProps) {
  const hasFileAsset = Boolean(cv?.fileAssetId);
  const hasExternalUrl = Boolean(cv?.fileUrl && isValidHttpUrl(cv.fileUrl));
  const mimeLabel = getMimeTypeLabel(cv?.fileAsset?.mimeType);

  const footer =
    !loading && !loadError && cv ? (
      <div className="flex flex-wrap justify-end gap-2">
        {hasFileAsset && (
          <Button
            type="button"
            variant="secondary"
            isLoading={downloading}
            onClick={() => onDownload(cv)}
          >
            Tải tệp CV đính kèm
          </Button>
        )}
        <Button type="button" variant="outline" onClick={() => window.print()}>
          In CV (A4)
        </Button>
        <Button type="button" variant="primary" onClick={onClose}>
          Đóng
        </Button>
      </div>
    ) : undefined;

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title="Xem trước hồ sơ CV"
      description="Định dạng hồ sơ CV chuẩn dành cho xem trước, tải tệp đính kèm và in ấn (khổ A4)."
      className="max-w-3xl"
      footer={footer}
    >
      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3 py-10" role="status">
          <Spinner />
          <span className="text-sm text-muted-foreground">Đang tải chi tiết CV...</span>
        </div>
      ) : loadError ? (
        <ErrorState message={loadError} onRetry={onRetryLoad} />
      ) : cv ? (
        <div className="space-y-4">
          {downloadError && (
            <Alert variant="destructive" title="Không thể tải tệp CV">
              {downloadError}
            </Alert>
          )}

          <div
            id="cv-printable-document"
            className="bg-card text-card-foreground p-4 sm:p-8 rounded-lg border border-border print:border-none print:p-0 print:m-0 print:bg-white print:text-gray-900 font-sans"
          >
            <div className="border-b-2 border-gray-800 pb-5 mb-6">
              <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2">
                <div className="min-w-0">
                  <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-foreground uppercase break-words">
                    {userFullName || 'Sinh viên CampusJob'}
                  </h1>
                  <h2 className="text-base sm:text-lg font-semibold text-primary mt-1 break-words">
                    {cv.title}
                  </h2>
                </div>
                <div className="flex flex-wrap items-center gap-2 no-print shrink-0">
                  {cv.isDefault && <Badge variant="success">CV Mặc định</Badge>}
                  {hasFileAsset && (
                    <Badge variant="outline">
                      Có tệp {cv.fileAsset?.mimeType ? mimeLabel : 'PDF/DOCX'}
                    </Badge>
                  )}
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-muted-foreground">
                {userEmail && (
                  <span className="flex items-center gap-1.5 break-all">
                    <span className="font-medium text-foreground">Email:</span> {userEmail}
                  </span>
                )}
                <span className="flex items-center gap-1.5">
                  <span className="font-medium text-foreground">Cập nhật:</span>{' '}
                  {new Date(cv.updatedAt).toLocaleDateString('vi-VN')}
                </span>
              </div>

              {(cv.fileAsset || hasExternalUrl) && (
                <div className="mt-2 text-xs text-muted-foreground no-print break-all">
                  {cv.fileAsset ? (
                    <span>
                      Tệp đính kèm:{' '}
                      <strong className="text-foreground">
                        {cv.fileAsset.originalName || 'Tệp tài liệu CV'}
                      </strong>{' '}
                      ({mimeLabel} · {formatFileSize(cv.fileAsset.sizeBytes)})
                    </span>
                  ) : hasExternalUrl && cv.fileUrl ? (
                    <span>
                      Liên kết CV:{' '}
                      <a
                        href={cv.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary underline hover:opacity-80"
                      >
                        {cv.fileUrl}
                      </a>
                    </span>
                  ) : null}
                </div>
              )}
            </div>

            <div className="space-y-6">
              {cv.summary && (
                <section>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground border-b border-border pb-1 mb-2">
                    Mục tiêu nghề nghiệp
                  </h3>
                  <p className="text-sm text-foreground leading-relaxed whitespace-pre-line bg-muted/30 p-3 rounded-md print:bg-transparent print:p-0">
                    {cv.summary}
                  </p>
                </section>
              )}

              {cv.skills.length > 0 && (
                <section>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground border-b border-border pb-1 mb-2.5">
                    Kỹ năng chuyên môn
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {cv.skills.map((skill, idx) => (
                      <span
                        key={`${skill}-${idx}`}
                        className="px-2.5 py-1 text-xs font-medium rounded bg-muted text-foreground border border-border print:bg-white print:border-gray-300 break-all"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </section>
              )}

              {!!cv.languages?.length && <section><h3 className="font-semibold">Ngoại ngữ</h3><ul>{cv.languages.map((x, i) => <li key={i}>{x.language}{x.proficiency ? ` · ${x.proficiency}` : ''}</li>)}</ul></section>}
              {cv.educations.length > 0 && (
                <section>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground border-b border-border pb-1 mb-3">
                    Học vấn & Bằng cấp
                  </h3>
                  <div className="space-y-3">
                    {cv.educations.map((edu, idx) => (
                      <div key={idx} className="text-sm border-l-2 border-primary/60 pl-3">
                        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between font-semibold text-foreground gap-1">
                          <span className="break-words">{edu.school}</span>
                          <span className="text-xs font-normal text-muted-foreground sm:text-right shrink-0">
                            {edu.startDate} — {edu.isCurrent || !edu.endDate ? 'Hiện tại' : edu.endDate}
                          </span>
                        </div>
                        <div className="text-muted-foreground text-xs sm:text-sm mt-0.5">
                          Chuyên ngành:{' '}
                          <span className="font-medium text-foreground">{edu.major}{edu.degree ? ` · ${edu.degree}` : ''}</span>
                          {edu.gpa && (
                            <span className="ml-2 text-muted-foreground">(GPA: {edu.gpa})</span>
                          )}
                        </div>
                        {edu.description && (
                          <p className="text-xs sm:text-sm text-foreground mt-1 leading-relaxed whitespace-pre-line">
                            {edu.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {cv.experiences.length > 0 && (
                <section>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground border-b border-border pb-1 mb-3">
                    Kinh nghiệm làm việc & Thực tập
                  </h3>
                  <div className="space-y-3.5">
                    {cv.experiences.map((exp, idx) => (
                      <div key={idx} className="text-sm border-l-2 border-primary/60 pl-3">
                        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between font-semibold text-foreground gap-1">
                          <span className="break-words">{exp.position}</span>
                          <span className="text-xs font-normal text-muted-foreground sm:text-right shrink-0">
                            {exp.startDate} — {exp.isCurrent || !exp.endDate ? 'Hiện tại' : exp.endDate}
                          </span>
                        </div>
                        <div className="text-primary font-medium text-xs sm:text-sm mt-0.5 break-words">
                          {exp.company}
                        </div>
                        {exp.description && (
                          <p className="text-xs sm:text-sm text-foreground mt-1 leading-relaxed whitespace-pre-line">
                            {exp.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {cv.projects && cv.projects.length > 0 && (
                <section>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground border-b border-border pb-1 mb-3">
                    Dự án tiêu biểu
                  </h3>
                  <div className="space-y-3">
                    {cv.projects.map((proj, idx) => (
                      <div key={idx} className="text-sm border-l-2 border-primary/60 pl-3">
                        <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between font-semibold text-foreground gap-1">
                          <span className="break-words">{proj.name}</span>
                          {(proj.startDate || proj.endDate) && (
                            <span className="text-xs font-normal text-muted-foreground sm:text-right shrink-0">
                              {proj.startDate || ''} {proj.endDate ? `— ${proj.endDate}` : ''}
                            </span>
                          )}
                        </div>
                        {proj.role && (
                          <div className="text-xs text-muted-foreground font-medium">
                            Vai trò: {proj.role}
                          </div>
                        )}
                        {proj.url && isValidHttpUrl(proj.url) && (
                          <div className="text-xs mt-0.5 break-all">
                            <span className="text-muted-foreground">Liên kết: </span>
                            <a
                              href={proj.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary underline hover:opacity-80"
                            >
                              {proj.url}
                            </a>
                          </div>
                        )}
                        {proj.description && (
                          <p className="text-xs sm:text-sm text-foreground mt-1 leading-relaxed whitespace-pre-line">
                            {proj.description}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {cv.certifications && cv.certifications.length > 0 && (
                <section>
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground border-b border-border pb-1 mb-3">
                    Chứng chỉ & Giải thưởng
                  </h3>
                  <div className="space-y-2.5">
                    {cv.certifications.map((cert, idx) => (
                      <div key={idx} className="text-sm border-l-2 border-primary/60 pl-3">
                        <div className="font-semibold text-foreground break-words">{cert.name}</div>
                        <div className="text-xs text-muted-foreground">
                          {cert.issuer} {cert.issueDate && `• ${cert.issueDate}`}
                        </div>
                        {cert.url && isValidHttpUrl(cert.url) && (
                          <div className="text-xs mt-0.5 break-all">
                            <span className="text-muted-foreground">Link xác thực: </span>
                            <a
                              href={cert.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-primary underline hover:opacity-80"
                            >
                              {cert.url}
                            </a>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </Dialog>
  );
}

