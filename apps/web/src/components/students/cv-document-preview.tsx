'use client';

import { CvPaper } from './cv-paper';
import * as React from 'react';
import { clsx } from 'clsx';
import { FileText, Link2 } from 'lucide-react';
import { Spinner } from '@/components/ui/spinner';
import { formatCvAttachmentDisplay } from '@/lib/m02-validation';
import {
  buildCvPdfCacheKey,
  PdfThumbnailResult,
  renderPdfFirstPageThumbnail,
} from '@/lib/pdf-preview';
import type { CvDto, CvListItemDto } from '@campusjob/contracts';

export interface CvDocumentPreviewProps {
  cv: CvListItemDto;
  detail?: CvDto | null;
  studentName?: string;
  studentEmail?: string;
  size: 'featured' | 'gallery';
  onView: (cvId: string) => void;
  disabled?: boolean;
  priority?: boolean;
}

export function CvDocumentPreview({
  cv,
  detail,
  studentName,
  studentEmail,
  size,
  onView,
  disabled = false,
  priority = false,
}: CvDocumentPreviewProps) {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const [inView, setInView] = React.useState(priority);
  const [pdfThumb, setPdfThumb] = React.useState<PdfThumbnailResult | null>(null);
  const [pdfFailed, setPdfFailed] = React.useState(false);
  const [pdfLoading, setPdfLoading] = React.useState(false);

  const attachment = React.useMemo(() => formatCvAttachmentDisplay(cv), [cv]);
  const isPdf = attachment.kind === 'pdf' && Boolean(cv.fileAssetId);
  const cacheKey = buildCvPdfCacheKey(cv.id, cv.updatedAt, cv.fileAssetId);

  React.useEffect(() => {
    if (priority || inView) return;
    const node = containerRef.current;
    if (!node || typeof IntersectionObserver === 'undefined') {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: '160px' },
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [priority, inView]);

  React.useEffect(() => {
    if (!isPdf || !inView) {
      setPdfThumb(null);
      setPdfFailed(false);
      setPdfLoading(false);
      return;
    }

    let cancelled = false;
    setPdfLoading(true);
    setPdfFailed(false);

    const targetWidth = size === 'featured' ? 560 : 400;

    renderPdfFirstPageThumbnail(cv.id, cacheKey, targetWidth)
      .then((result) => {
        if (!cancelled) {
          setPdfThumb(result);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPdfFailed(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setPdfLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isPdf, inView, cv.id, cacheKey, size]);

  const hasStructuredContent = Boolean(
    detail &&
      (detail.summary?.trim() ||
        detail.educations.length > 0 ||
        detail.experiences.length > 0 ||
        detail.projects.length > 0 ||
        detail.certifications.length > 0 ||
        detail.skills.length > 0),
  );

  const isFeatured = size === 'featured';

  const renderPaperInterior = () => {
    // 1. Uploaded PDF -> Render real Page 1 thumbnail
    if (isPdf) {
      if (pdfThumb) {
        return (
          // eslint-disable-next-line @next/next/no-img-element -- Rasterized in-memory PDF page bitmap cannot use static Image loader
          <img
            src={pdfThumb.dataUrl}
            alt={`Trang đầu của ${cv.title}`}
            className="h-full w-full select-none bg-white object-contain object-top"
            draggable={false}
          />
        );
      }

      if (pdfLoading || !inView) {
        return (
          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-white px-4 text-center">
            <Spinner className="h-4 w-4 text-[#626976]" />
            <span className="text-[11px] font-medium text-[#626976]">
              Đang dựng trang đầu…
            </span>
          </div>
        );
      }

      if (pdfFailed && hasStructuredContent && detail) {
        return (
          <StructuredPaperSheet
            cv={cv}
            detail={detail}
            studentName={studentName}
            studentEmail={studentEmail}
            featured={isFeatured}
          />
        );
      }

      return (
        <DocumentTypeFallbackSheet
          title={cv.title}
          typeLabel="PDF"
          detailLabel={attachment.sizeLabel || 'Tài liệu PDF'}
          featured={isFeatured}
        />
      );
    }

    // 2. DOCX / DOC -> Honest document-type fallback (never fabricate fake CV content)
    if (attachment.kind === 'docx' || attachment.kind === 'doc' || attachment.kind === 'file') {
      if (hasStructuredContent && detail && (detail.educations.length > 0 || detail.experiences.length > 0)) {
        return (
          <StructuredPaperSheet
            cv={cv}
            detail={detail}
            studentName={studentName}
            studentEmail={studentEmail}
            featured={isFeatured}
          />
        );
      }
      return (
        <DocumentTypeFallbackSheet
          title={cv.title}
          typeLabel={attachment.formatLabel}
          detailLabel={
            attachment.sizeLabel
              ? `${attachment.formatLabel} · ${attachment.sizeLabel}`
              : attachment.displayFileName
          }
          featured={isFeatured}
        />
      );
    }

    // 3. External URL CV without uploaded binary
    if (attachment.kind === 'external') {
      return (
        <DocumentTypeFallbackSheet
          title={cv.title}
          typeLabel="LINK"
          detailLabel={attachment.externalHost || 'Liên kết trực tuyến'}
          featured={isFeatured}
          isLink
        />
      );
    }

    if (detail) {
      return <CvPaper cv={detail} name={studentName} email={studentEmail} miniature />;
    }
    return (
      <StructuredPaperSheet
        cv={cv}
        detail={detail}
        studentName={studentName}
        studentEmail={studentEmail}
        featured={isFeatured}
      />
    );
  };

  return (
    <div
      ref={containerRef}
      className={clsx(
        'group relative w-full rounded-lg border border-border bg-muted transition-colors duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] motion-reduce:transition-none',
        isFeatured ? 'p-4 sm:p-6' : 'p-3.5 sm:p-4',
      )}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => onView(cv.id)}
        aria-label={`Xem trước CV ${cv.title}`}
        className={clsx(
          'relative mx-auto block aspect-[210/297] w-full overflow-hidden rounded-[3px] bg-white text-left ring-1 ring-black/[0.06] shadow-[0_2px_6px_rgba(23,27,38,0.06),0_12px_28px_-8px_rgba(23,27,38,0.12)] transition-[transform,box-shadow] duration-[180ms] ease-[cubic-bezier(0.2,0.8,0.2,1)] group-hover:-translate-y-0.5 group-hover:shadow-[0_6px_14px_rgba(23,27,38,0.09),0_18px_36px_-10px_rgba(23,27,38,0.16)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-60 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0',
          isFeatured ? 'max-w-[232px]' : 'max-w-full',
        )}
      >
        {renderPaperInterior()}
      </button>
    </div>
  );
}

function DocumentTypeFallbackSheet({
  title,
  typeLabel,
  detailLabel,
  featured,
  isLink = false,
}: {
  title: string;
  typeLabel: string;
  detailLabel: string;
  featured: boolean;
  isLink?: boolean;
}) {
  return (
    <div
      className={clsx(
        'flex h-full w-full flex-col justify-between bg-white',
        featured ? 'p-5' : 'p-3.5',
      )}
    >
      <div className="space-y-3">
        <div className="h-[2px] w-9 bg-[#171B26]" />
        <div className="flex items-center gap-1.5 text-[#626976]">
          {isLink ? (
            <Link2 className={clsx(featured ? 'h-4 w-4' : 'h-3.5 w-3.5')} aria-hidden="true" />
          ) : (
            <FileText className={clsx(featured ? 'h-4 w-4' : 'h-3.5 w-3.5')} aria-hidden="true" />
          )}
          <span
            className={clsx(
              'font-semibold uppercase tracking-[0.12em] text-[#626976]',
              featured ? 'text-[11px]' : 'text-[9px]',
            )}
          >
            {typeLabel}
          </span>
        </div>
        <p
          className={clsx(
            'font-semibold leading-snug text-[#171B26] break-words line-clamp-4',
            featured ? 'text-[14px]' : 'text-[11px]',
          )}
        >
          {title}
        </p>
      </div>

      <div className="space-y-1.5 border-t border-[#EAEDF2] pt-2.5">
        <p
          className={clsx(
            'text-[#626976] truncate tabular-nums',
            featured ? 'text-[11px]' : 'text-[9px]',
          )}
        >
          {detailLabel}
        </p>
        <p
          className={clsx(
            'font-medium text-[#2563EB]',
            featured ? 'text-[10px]' : 'text-[8.5px]',
          )}
        >
          Nhấn để xem chi tiết
        </p>
      </div>
    </div>
  );
}

function StructuredPaperSheet({
  cv,
  detail,
  studentName,
  studentEmail,
  featured,
}: {
  cv: CvListItemDto;
  detail?: CvDto | null;
  studentName?: string;
  studentEmail?: string;
  featured: boolean;
}) {
  const skills = detail?.skills?.length ? detail.skills : cv.skills || [];
  const summary = detail?.summary?.trim() || '';
  const educations = detail?.educations || [];
  const experiences = detail?.experiences || [];
  const projects = detail?.projects || [];

  return (
    <div
      className={clsx(
        'flex h-full w-full flex-col bg-white text-[#171B26] select-none overflow-hidden',
        featured ? 'p-4 sm:p-5' : 'p-3',
      )}
    >
      {/* Letterhead matching CampusJob A4 printable template */}
      <div
        className={clsx(
          'border-b border-[#171B26]/75',
          featured ? 'pb-2 mb-2.5' : 'pb-1.5 mb-2',
        )}
      >
        <p
          className={clsx(
            'font-bold uppercase tracking-wide text-[#171B26] truncate',
            featured ? 'text-[10px]' : 'text-[7.5px]',
          )}
        >
          {studentName || 'Sinh viên CampusJob'}
        </p>
        <p
          className={clsx(
            'font-semibold text-[#2563EB] leading-tight line-clamp-2 break-words mt-0.5',
            featured ? 'text-[9.5px]' : 'text-[7.5px]',
          )}
        >
          {cv.title}
        </p>
        {studentEmail && (
          <p
            className={clsx(
              'text-[#626976] truncate mt-0.5',
              featured ? 'text-[7.5px]' : 'text-[6px]',
            )}
          >
            {studentEmail}
          </p>
        )}
      </div>

      {/* Real stored sections only — never invent sample lines */}
      <div className={clsx('flex-1 overflow-hidden', featured ? 'space-y-2' : 'space-y-1.5')}>
        {summary && (
          <div>
            <p
              className={clsx(
                'font-bold uppercase tracking-wider text-[#626976] border-b border-[#EAEDF2] pb-0.5 mb-0.5',
                featured ? 'text-[7px]' : 'text-[5.5px]',
              )}
            >
              Mục tiêu
            </p>
            <p
              className={clsx(
                'text-[#171B26]/85 leading-relaxed line-clamp-3 break-words',
                featured ? 'text-[7.5px]' : 'text-[6px]',
              )}
            >
              {summary}
            </p>
          </div>
        )}

        {skills.length > 0 && (
          <div>
            <p
              className={clsx(
                'font-bold uppercase tracking-wider text-[#626976] border-b border-[#EAEDF2] pb-0.5 mb-1',
                featured ? 'text-[7px]' : 'text-[5.5px]',
              )}
            >
              Kỹ năng
            </p>
            <p
              className={clsx(
                'text-[#171B26]/90 leading-snug break-words line-clamp-2',
                featured ? 'text-[7.5px]' : 'text-[6px]',
              )}
            >
              {skills.slice(0, 8).join(' · ')}
            </p>
          </div>
        )}

        {experiences.length > 0 && (
          <div>
            <p
              className={clsx(
                'font-bold uppercase tracking-wider text-[#626976] border-b border-[#EAEDF2] pb-0.5 mb-1',
                featured ? 'text-[7px]' : 'text-[5.5px]',
              )}
            >
              Kinh nghiệm
            </p>
            <div className="space-y-1">
              {experiences.slice(0, 2).map((exp, idx) => (
                <div key={idx} className="border-l border-[#2563EB]/60 pl-1.5">
                  <p
                    className={clsx(
                      'font-semibold text-[#171B26] truncate',
                      featured ? 'text-[7.5px]' : 'text-[6px]',
                    )}
                  >
                    {exp.position}
                  </p>
                  <p
                    className={clsx(
                      'text-[#626976] truncate',
                      featured ? 'text-[6.8px]' : 'text-[5.5px]',
                    )}
                  >
                    {exp.company}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {educations.length > 0 && (
          <div>
            <p
              className={clsx(
                'font-bold uppercase tracking-wider text-[#626976] border-b border-[#EAEDF2] pb-0.5 mb-1',
                featured ? 'text-[7px]' : 'text-[5.5px]',
              )}
            >
              Học vấn
            </p>
            <div className="space-y-1">
              {educations.slice(0, 2).map((edu, idx) => (
                <div key={idx} className="border-l border-[#2563EB]/60 pl-1.5">
                  <p
                    className={clsx(
                      'font-semibold text-[#171B26] truncate',
                      featured ? 'text-[7.5px]' : 'text-[6px]',
                    )}
                  >
                    {edu.school}
                  </p>
                  <p
                    className={clsx(
                      'text-[#626976] truncate',
                      featured ? 'text-[6.8px]' : 'text-[5.5px]',
                    )}
                  >
                    {edu.major}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {experiences.length === 0 && projects.length > 0 && (
          <div>
            <p
              className={clsx(
                'font-bold uppercase tracking-wider text-[#626976] border-b border-[#EAEDF2] pb-0.5 mb-1',
                featured ? 'text-[7px]' : 'text-[5.5px]',
              )}
            >
              Dự án
            </p>
            {projects.slice(0, 2).map((proj, idx) => (
              <p
                key={idx}
                className={clsx(
                  'font-medium text-[#171B26] truncate',
                  featured ? 'text-[7.5px]' : 'text-[6px]',
                )}
              >
                {proj.name}
              </p>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
