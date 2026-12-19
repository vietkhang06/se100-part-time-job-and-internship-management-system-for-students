'use client';

import { CvPaper } from './cv-paper';
import * as React from 'react';
import { clsx } from 'clsx';
import { Download, ExternalLink, FileText, Pencil, Printer, ZoomIn, ZoomOut } from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Alert } from '@/components/ui/alert';
import { Spinner } from '@/components/ui/spinner';
import { ErrorState } from '@/components/ui/error-state';
import {
  formatCvAttachmentDisplay,
  formatFileSize,
  getMimeTypeLabel,
  isValidHttpUrl,
} from '@/lib/m02-validation';
import { buildCvPdfCacheKey, loadPdfDocumentForViewer } from '@/lib/pdf-preview';
import type { CvDto } from '@campusjob/contracts';

export interface CvPreviewModalProps {
  isOpen: boolean;
  loading: boolean;
  loadError: string | null;
  onRetryLoad: () => void;
  cv: CvDto | null;
  userFullName?: string;
  userEmail?: string;
  userPhone?: string | null;
  userUniversity?: string | null;
  userMajor?: string | null;
  downloading: boolean;
  downloadError: string | null;
  onDownload: (cv: CvDto) => void;
  onEdit?: (cvId: string) => void;
  onClose: () => void;
}

type ViewerTab = 'pdf' | 'structured';

export function CvPreviewModal({
  isOpen,
  loading,
  loadError,
  onRetryLoad,
  cv,
  userFullName,
  userEmail,
  userPhone,
  userUniversity,
  userMajor,
  downloading,
  downloadError,
  onDownload,
  onEdit,
  onClose,
}: CvPreviewModalProps) {
  const [activeTab, setActiveTab] = React.useState<ViewerTab>('pdf');
  const [pdfZoom, setPdfZoom] = React.useState<number>(1);
  const [showTechnicalName, setShowTechnicalName] = React.useState(false);

  const hasFileAsset = Boolean(cv?.fileAssetId);
  const attachment = React.useMemo(
    () => (cv ? formatCvAttachmentDisplay(cv) : null),
    [cv],
  );
  const isPdf = attachment?.kind === 'pdf' && hasFileAsset;
  const hasExternalUrl = Boolean(cv?.fileUrl && isValidHttpUrl(cv.fileUrl));
  const mimeLabel = getMimeTypeLabel(cv?.fileAsset?.mimeType);

  const hasStructuredSections = Boolean(
    cv &&
      (cv.summary?.trim() ||
        cv.skills.length > 0 ||
        cv.educations.length > 0 ||
        cv.experiences.length > 0 ||
        (cv.projects && cv.projects.length > 0) ||
        (cv.certifications && cv.certifications.length > 0)),
  );

  React.useEffect(() => {
    if (!isOpen || !cv) return;
    setActiveTab(isPdf ? 'pdf' : 'structured');
    setPdfZoom(1);
    setShowTechnicalName(false);
  }, [isOpen, cv?.id, isPdf, cv]);

  const showPdfView = Boolean(isPdf && activeTab === 'pdf');

  const footer =
    !loading && !loadError && cv ? (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {onEdit && (
            <Button
              type="button"
              variant="outline"
              onClick={() => onEdit(cv.id)}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Chỉnh sửa</span>
            </Button>
          )}
          {hasFileAsset && (
            <Button
              type="button"
              variant="secondary"
              isLoading={downloading}
              onClick={() => onDownload(cv)}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Tải tệp {mimeLabel}</span>
            </Button>
          )}
          {!hasFileAsset && hasExternalUrl && cv.fileUrl && (
            <a
              href={cv.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 items-center gap-1.5 rounded-md border border-border bg-card px-4 text-sm font-medium text-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mở liên kết CV</span>
            </a>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 ml-auto">
          {!showPdfView && (
            <Button
              type="button"
              variant="outline"
              onClick={() => window.print()}
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>In CV (A4)</span>
            </Button>
          )}
          <Button type="button" variant="primary" onClick={onClose}>
            Đóng
          </Button>
        </div>
      </div>
    ) : undefined;

  return (
    <Dialog
      isOpen={isOpen}
      onClose={onClose}
      title={cv ? cv.title : 'Xem trước CV'}
      description={
        cv && attachment
          ? `${attachment.summarySpec} · Cập nhật ${new Date(cv.updatedAt).toLocaleDateString('vi-VN')}${cv.isDefault ? ' · CV mặc định' : ''}`
          : 'Xem toàn văn nội dung CV và tệp đính kèm.'
      }
      className="max-w-5xl sm:max-h-[92dvh]"
      footer={footer}
    >
      {loading ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16" role="status">
          <Spinner />
          <span className="text-sm text-muted-foreground">Đang tải nội dung CV…</span>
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

          {/* Switch between attached PDF and CampusJob structured sheet when both exist */}
          {(isPdf || showTechnicalName || attachment?.isTechnicalFileName) && (
            <div className="flex flex-wrap items-center justify-between gap-2 no-print">
              {isPdf && hasStructuredSections ? (
                <div
                  role="tablist"
                  aria-label="Chế độ xem CV"
                  className="inline-flex items-center rounded-md border border-border bg-muted p-0.5"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'pdf'}
                    onClick={() => setActiveTab('pdf')}
                    className={clsx(
                      'rounded px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      activeTab === 'pdf'
                        ? 'bg-card text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Tài liệu PDF đính kèm
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeTab === 'structured'}
                    onClick={() => setActiveTab('structured')}
                    className={clsx(
                      'rounded px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary',
                      activeTab === 'structured'
                        ? 'bg-card text-foreground shadow-sm'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    Thông tin hồ sơ CV
                  </button>
                </div>
              ) : (
                <div />
              )}

              {showPdfView && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Thu nhỏ tài liệu"
                    disabled={pdfZoom <= 0.75}
                    onClick={() => setPdfZoom((z) => Math.max(0.75, Number((z - 0.15).toFixed(2))))}
                    className="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-card text-muted-foreground hover:text-foreground disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <ZoomOut className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                  <span className="min-w-[46px] text-center text-xs font-medium text-muted-foreground tabular-nums">
                    {Math.round(pdfZoom * 100)}%
                  </span>
                  <button
                    type="button"
                    aria-label="Phóng to tài liệu"
                    disabled={pdfZoom >= 1.6}
                    onClick={() => setPdfZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
                    className="inline-flex h-8 w-8 items-center justify-center rounded border border-border bg-card text-muted-foreground hover:text-foreground disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  >
                    <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              )}
            </div>
          )}

          {showPdfView ? (
            <div className="space-y-3 no-print">
              <PdfDocumentViewer
                cv={cv}
                zoom={pdfZoom}
                onDownload={() => onDownload(cv)}
                downloading={downloading}
              />

              {attachment?.isTechnicalFileName && attachment.rawOriginalName && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  <button
                    type="button"
                    aria-expanded={showTechnicalName}
                    onClick={() => setShowTechnicalName((prev) => !prev)}
                    className="underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
                  >
                    {showTechnicalName ? 'Ẩn thông tin tệp gốc' : 'Xem thông tin tệp gốc'}
                  </button>
                  {showTechnicalName && (
                    <span className="font-mono text-[11px] break-all">
                      {attachment.rawOriginalName}
                    </span>
                  )}
                </div>
              )}
            </div>
          ) : !hasFileAsset && !hasExternalUrl ? (
            <CvPaper cv={cv} name={userFullName} email={userEmail} phone={userPhone}
              university={userUniversity} major={userMajor} />
          ) : (
            <div className="rounded-lg border border-border bg-muted p-3 sm:p-6 print:border-0 print:bg-white print:p-0">
              {/* Non-PDF attachment banner when viewing structured sheet */}
              {cv.fileAsset && !isPdf && (
                <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-md border border-border bg-card px-4 py-3 text-sm no-print">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <FileText className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                    <div className="min-w-0">
                      <p
                        className="font-medium text-foreground truncate"
                        title={cv.fileAsset.originalName || undefined}
                      >
                        {attachment?.displayFileName}
                      </p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {mimeLabel} · {formatFileSize(cv.fileAsset.sizeBytes)} · Định dạng tài liệu này tải xuống để xem nguyên bản trên thiết bị.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <div
                id="cv-printable-document"
                className="mx-auto max-w-[794px] bg-white text-[#171B26] p-5 sm:p-10 rounded-[3px] ring-1 ring-black/[0.06] shadow-[0_4px_16px_rgba(23,27,38,0.08)] print:ring-0 print:shadow-none print:p-0 print:max-w-none font-sans"
              >
                <div className="border-b-2 border-[#171B26] pb-5 mb-6">
                  <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-[#171B26] uppercase break-words">
                    {userFullName || 'Sinh viên CampusJob'}
                  </h1>
                  <h2 className="text-base sm:text-lg font-semibold text-[#2563EB] mt-1 break-words">
                    {cv.title}
                  </h2>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-[#626976]">
                    {userEmail && (
                      <span className="break-all">
                        <strong className="font-medium text-[#171B26]">Email:</strong> {userEmail}
                      </span>
                    )}
                    {userPhone && (
                      <span className="tabular-nums">
                        <strong className="font-medium text-[#171B26]">Điện thoại:</strong>{' '}
                        {userPhone}
                      </span>
                    )}
                    {(userUniversity || userMajor) && (
                      <span>
                        <strong className="font-medium text-[#171B26]">Học vấn:</strong>{' '}
                        {[userUniversity, userMajor].filter(Boolean).join(' — ')}
                      </span>
                    )}
                  </div>

                  {!hasFileAsset && hasExternalUrl && cv.fileUrl && (
                    <div className="mt-2 text-xs text-[#626976] no-print break-all">
                      Liên kết hồ sơ ngoài:{' '}
                      <a
                        href={cv.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[#2563EB] underline underline-offset-2 hover:opacity-80"
                      >
                        {cv.fileUrl}
                      </a>
                    </div>
                  )}
                </div>

                {!hasStructuredSections ? (
                  <p className="text-sm text-[#626976] leading-relaxed py-4">
                    CV này hiện sử dụng tệp đính kèm hoặc liên kết ngoài làm nội dung chính và chưa bổ sung thêm các mục tóm tắt trực tuyến trên CampusJob.
                  </p>
                ) : (
                  <div className="space-y-6">
                    {cv.summary && (
                      <section>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#626976] border-b border-[#DDE1E8] pb-1 mb-2">
                          Mục tiêu nghề nghiệp
                        </h3>
                        <p className="text-sm text-[#171B26] leading-relaxed whitespace-pre-line">
                          {cv.summary}
                        </p>
                      </section>
                    )}

                    {cv.skills.length > 0 && (
                      <section>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#626976] border-b border-[#DDE1E8] pb-1 mb-2.5">
                          Kỹ năng chuyên môn
                        </h3>
                        <p className="text-sm text-[#171B26] leading-relaxed break-words">
                          {cv.skills.join(' · ')}
                        </p>
                      </section>
                    )}

                    {!!cv.languages?.length && <section><h3 className="font-semibold">Ngoại ngữ</h3><ul>{cv.languages.map((item, index) => <li key={index}>{item.language}{item.proficiency ? ` · ${item.proficiency}` : ''}</li>)}</ul></section>}
                    {cv.educations.length > 0 && (
                      <section>
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#626976] border-b border-[#DDE1E8] pb-1 mb-3">
                          Học vấn & Bằng cấp
                        </h3>
                        <div className="space-y-3">
                          {cv.educations.map((edu, idx) => (
                            <div key={idx} className="text-sm border-l-2 border-[#2563EB]/60 pl-3">
                              <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between font-semibold text-[#171B26] gap-1">
                                <span className="break-words">{edu.school}</span>
                                <span className="text-xs font-normal text-[#626976] sm:text-right shrink-0 tabular-nums">
                                  {edu.startDate} —{' '}
                                  {edu.isCurrent || !edu.endDate ? 'Hiện tại' : edu.endDate}
                                </span>
                              </div>
                              <div className="text-[#626976] text-xs sm:text-sm mt-0.5">
                                Chuyên ngành:{' '}
                                <span className="font-medium text-[#171B26]">{edu.major}{edu.degree ? ` · ${edu.degree}` : ''}</span>
                                {edu.gpa && (
                                  <span className="ml-2 text-[#626976]">(GPA: {edu.gpa})</span>
                                )}
                              </div>
                              {edu.description && (
                                <p className="text-xs sm:text-sm text-[#171B26]/90 mt-1 leading-relaxed whitespace-pre-line">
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
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#626976] border-b border-[#DDE1E8] pb-1 mb-3">
                          Kinh nghiệm làm việc & Thực tập
                        </h3>
                        <div className="space-y-3.5">
                          {cv.experiences.map((exp, idx) => (
                            <div key={idx} className="text-sm border-l-2 border-[#2563EB]/60 pl-3">
                              <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between font-semibold text-[#171B26] gap-1">
                                <span className="break-words">{exp.position}</span>
                                <span className="text-xs font-normal text-[#626976] sm:text-right shrink-0 tabular-nums">
                                  {exp.startDate} —{' '}
                                  {exp.isCurrent || !exp.endDate ? 'Hiện tại' : exp.endDate}
                                </span>
                              </div>
                              <div className="text-[#2563EB] font-medium text-xs sm:text-sm mt-0.5 break-words">
                                {exp.company}
                              </div>
                              {exp.description && (
                                <p className="text-xs sm:text-sm text-[#171B26]/90 mt-1 leading-relaxed whitespace-pre-line">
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
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#626976] border-b border-[#DDE1E8] pb-1 mb-3">
                          Dự án tiêu biểu
                        </h3>
                        <div className="space-y-3">
                          {cv.projects.map((proj, idx) => (
                            <div key={idx} className="text-sm border-l-2 border-[#2563EB]/60 pl-3">
                              <div className="flex flex-col sm:flex-row sm:items-baseline sm:justify-between font-semibold text-[#171B26] gap-1">
                                <span className="break-words">{proj.name}</span>
                                {(proj.startDate || proj.endDate) && (
                                  <span className="text-xs font-normal text-[#626976] sm:text-right shrink-0 tabular-nums">
                                    {proj.startDate || ''} {proj.endDate ? `— ${proj.endDate}` : ''}
                                  </span>
                                )}
                              </div>
                              {proj.role && (
                                <div className="text-xs text-[#626976] font-medium">
                                  Vai trò: {proj.role}
                                </div>
                              )}
                              {proj.url && isValidHttpUrl(proj.url) && (
                                <div className="text-xs mt-0.5 break-all">
                                  <span className="text-[#626976]">Liên kết: </span>
                                  <a
                                    href={proj.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[#2563EB] underline hover:opacity-80"
                                  >
                                    {proj.url}
                                  </a>
                                </div>
                              )}
                              {proj.description && (
                                <p className="text-xs sm:text-sm text-[#171B26]/90 mt-1 leading-relaxed whitespace-pre-line">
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
                        <h3 className="text-xs font-bold uppercase tracking-wider text-[#626976] border-b border-[#DDE1E8] pb-1 mb-3">
                          Chứng chỉ & Giải thưởng
                        </h3>
                        <div className="space-y-2.5">
                          {cv.certifications.map((cert, idx) => (
                            <div key={idx} className="text-sm border-l-2 border-[#2563EB]/60 pl-3">
                              <div className="font-semibold text-[#171B26] break-words">
                                {cert.name}
                              </div>
                              <div className="text-xs text-[#626976] tabular-nums">
                                {cert.issuer} {cert.issueDate && `· ${cert.issueDate}`}
                              </div>
                              {cert.url && isValidHttpUrl(cert.url) && (
                                <div className="text-xs mt-0.5 break-all">
                                  <span className="text-[#626976]">Link xác thực: </span>
                                  <a
                                    href={cert.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="text-[#2563EB] underline hover:opacity-80"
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
                )}
              </div>
            </div>
          )}
        </div>
      ) : null}
    </Dialog>
  );
}

function PdfDocumentViewer({
  cv,
  zoom,
  onDownload,
  downloading,
}: {
  cv: CvDto;
  zoom: number;
  onDownload: () => void;
  downloading: boolean;
}) {
  const [pdfDoc, setPdfDoc] = React.useState<PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const cacheKey = buildCvPdfCacheKey(cv.id, cv.updatedAt, cv.fileAssetId);

  React.useEffect(() => {
    let cancelled = false;
    let loadedDoc: PDFDocumentProxy | null = null;
    setLoading(true);
    setError(null);
    setPdfDoc(null);
    setPageCount(0);

    loadPdfDocumentForViewer(cv.id, cacheKey)
      .then((doc) => {
        if (cancelled) {
          void doc.destroy();
          return;
        }
        loadedDoc = doc;
        setPdfDoc(doc);
        setPageCount(doc.numPages);
      })
      .catch(() => {
        if (!cancelled) {
          setError('Không thể hiển thị trực tiếp tệp PDF này trong trình duyệt.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
      if (loadedDoc) {
        void loadedDoc.destroy();
      }
    };
  }, [cv.id, cacheKey]);

  if (loading) {
    return (
      <div
        className="flex min-h-[340px] flex-col items-center justify-center gap-2.5 rounded-lg border border-border bg-muted p-8"
        role="status"
      >
        <Spinner />
        <p className="text-sm text-muted-foreground">Đang dựng các trang tài liệu PDF…</p>
      </div>
    );
  }

  if (error || !pdfDoc) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-border bg-muted p-8 text-center">
        <FileText className="h-7 w-7 text-muted-foreground" aria-hidden="true" />
        <div className="space-y-1">
          <p className="text-sm font-medium text-foreground">{error}</p>
          <p className="text-xs text-muted-foreground">
            Bạn vẫn có thể tải xuống tệp PDF để mở bằng trình đọc trên máy.
          </p>
        </div>
        <Button type="button" variant="secondary" size="sm" isLoading={downloading} onClick={onDownload}>
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Tải tệp PDF</span>
        </Button>
      </div>
    );
  }

  const pageNumbers = Array.from({ length: pageCount }, (_, i) => i + 1);

  return (
    <div className="rounded-lg border border-border bg-muted p-3 sm:p-5 overflow-x-auto">
      <div className="mb-3 flex items-center justify-between text-xs text-muted-foreground tabular-nums">
        <span>Tài liệu PDF ({pageCount} trang)</span>
      </div>

      <div
        className="mx-auto space-y-4"
        style={{
          width: zoom > 1 ? `${Math.round(760 * zoom)}px` : `${Math.round(zoom * 100)}%`,
          maxWidth: zoom > 1 ? 'none' : `${Math.round(760 * zoom)}px`,
        }}
      >
        {pageNumbers.map((pageNum) => (
          <PdfCanvasPage key={pageNum} pdfDoc={pdfDoc} pageNumber={pageNum} zoom={zoom} />
        ))}
      </div>
    </div>
  );
}

function PdfCanvasPage({
  pdfDoc,
  pageNumber,
  zoom,
}: {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  zoom: number;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const [rendered, setRendered] = React.useState(false);

  React.useEffect(() => {
    let cancelled = false;
    let renderTask: { cancel: () => void; promise: Promise<void> } | null = null;

    pdfDoc.getPage(pageNumber).then((page) => {
      if (cancelled || !canvasRef.current) return;
      const baseViewport = page.getViewport({ scale: 1 });
      const dpr = typeof window !== 'undefined' ? Math.min(window.devicePixelRatio || 1, 2) : 1;
      const desiredCssWidth = 760 * zoom;
      const scale = Math.max(0.8, (desiredCssWidth * dpr) / Math.max(1, baseViewport.width));
      const viewport = page.getViewport({ scale });

      const canvas = canvasRef.current;
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));

      const ctx = canvas.getContext('2d', { alpha: false });
      if (!ctx) return;

      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      renderTask = page.render({
        canvasContext: ctx,
        viewport,
      });

      renderTask.promise
        .then(() => {
          if (!cancelled) setRendered(true);
        })
        .catch(() => {
          // Ignore cancelled render tasks cleanly when zooming or closing
        });
    });

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [pdfDoc, pageNumber, zoom]);

  return (
    <div className="mx-auto w-full max-w-[1100px] overflow-hidden rounded-[3px] bg-white ring-1 ring-black/[0.06] shadow-[0_3px_12px_rgba(23,27,38,0.08)]">
      {!rendered && (
        <div className="flex aspect-[210/297] w-full items-center justify-center bg-white text-xs text-[#626976]">
          Đang hiển thị trang {pageNumber}…
        </div>
      )}
      <canvas
        ref={canvasRef}
        aria-label={`Trang ${pageNumber}`}
        className={clsx('block w-full h-auto', !rendered && 'hidden')}
      />
    </div>
  );
}
