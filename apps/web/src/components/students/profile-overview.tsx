import styles from './profile-overview.module.css';
import {
  BadgeCheck, BriefcaseBusiness, GraduationCap, Shapes,
  ShieldQuestion, CircleCheck, type LucideIcon,
} from 'lucide-react';
import { JobSeekingStatus, type StudentProfileDto } from '@campusjob/contracts';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { JOB_SEEKING_LABELS, type StudentProfileFormValues } from '@/lib/m02-validation';
import { getNameInitials, StudentAvatarUpload } from './student-avatar-upload';
import { SkillChips } from './skill-editor';

const SHORT_STATUS: Record<JobSeekingStatus, string> = {
  [JobSeekingStatus.ACTIVELY_LOOKING]: 'Đang tìm việc / thực tập',
  [JobSeekingStatus.OPEN_FOR_OPPORTUNITIES]: 'Sẵn sàng đón nhận cơ hội',
  [JobSeekingStatus.NOT_LOOKING]: 'Chưa tìm việc',
};

function SeekingStatus({ status }: { status: JobSeekingStatus }) {
  return (
    <span className="inline-flex items-center gap-2 text-balance text-xs font-medium sm:text-sm">
      <span
        aria-hidden="true"
        className={status === JobSeekingStatus.NOT_LOOKING
          ? 'size-2 shrink-0 rounded-full bg-slate-300'
          : 'size-2 shrink-0 rounded-full bg-emerald-300'}
      />
      {SHORT_STATUS[status]}
    </span>
  );
}

export function ProfileHeader({
  profile, displayName, saving, onAvatarChange,
}: {
  profile: StudentProfileDto;
  displayName: string;
  saving: boolean;
  onAvatarChange: (profile: StudentProfileDto) => void;
}) {
  const verified = profile.isCampusVerified;
  const VerificationIcon = verified ? BadgeCheck : ShieldQuestion;
  const status = profile.jobSeekingStatus ?? JobSeekingStatus.ACTIVELY_LOOKING;
  return (
    <section aria-label="Hồ sơ cá nhân" className={styles.banner + " " + styles.header + " rounded-2xl bg-[#deebff] bg-no-repeat bg-right p-4 dark:bg-blue-950 sm:p-6 lg:p-7 xl:pr-[51%]"}>
      <StudentAvatarUpload
        fullName={displayName}
        avatarUrl={profile.avatarUrl}
        disabled={saving}
        onProfileUpdated={onAvatarChange}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h2 className="text-xl font-bold leading-tight tracking-tight sm:text-2xl lg:text-3xl">{displayName}</h2>
            <span className="sr-only">
              <VerificationIcon size={16} aria-hidden="true" />
              {verified ? 'Đã xác thực' : 'Chưa xác thực'}
            </span>
          </div>
          <p className="mt-1 text-pretty text-sm">{[profile.major, profile.university].filter(Boolean).join(' · ') || 'Chưa cập nhật học vấn'}</p>
        </div>
        <div className="col-span-full flex justify-center min-[500px]:col-start-2 min-[500px]:justify-start">
          <SeekingStatus status={status} />
        </div>
      </StudentAvatarUpload>
    </section>
  );
}

export function SectionHeading({ icon: Icon, children }: { icon: LucideIcon; children: React.ReactNode }) {
  return (
    <h2 className="mb-3 flex items-center gap-2.5 text-base font-semibold tracking-tight sm:text-lg">
      <Icon size={20} className="shrink-0 text-primary" aria-hidden="true" />
      {children}
    </h2>
  );
}

export function ProfileSummary({ form }: { form: StudentProfileFormValues }) {
  return (
    <div className="divide-y divide-border rounded-2xl border border-border bg-card px-4 sm:px-7 sm:[&>section>:not(h2)]:ml-8">
      <section className="py-5 sm:py-6">
        <SectionHeading icon={GraduationCap}>Học vấn</SectionHeading>
        <p className="font-semibold">{form.university || 'Chưa thêm trường đại học'}</p>
        <p className="mt-1 text-sm text-muted-foreground">{form.major || 'Chưa thêm chuyên ngành'}</p>
        <dl className="mt-4 flex flex-wrap gap-x-10 gap-y-3 text-sm">
          <div className="min-w-0">
            <dt className="text-muted-foreground">Mã số sinh viên</dt>
            <dd className="mt-1 font-medium">{form.studentCode || 'Chưa cập nhật'}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Tốt nghiệp dự kiến</dt>
            <dd className="mt-1 font-medium">{form.graduationYear || 'Chưa cập nhật'}</dd>
          </div>
        </dl>
      </section>
      <section className="py-5 sm:py-6">
        <SectionHeading icon={BriefcaseBusiness}>Định hướng nghề nghiệp</SectionHeading>
        <p className="sr-only">{JOB_SEEKING_LABELS[form.jobSeekingStatus]}</p>
        <h3 className="sr-only">Giới thiệu bản thân</h3>
        <p className="whitespace-pre-line text-sm leading-6 text-muted-foreground">{form.bio.trim() || 'Chưa có phần giới thiệu bản thân.'}</p>
      </section>
      <section className="py-5 sm:py-6">
        <SectionHeading icon={Shapes}>Kỹ năng nổi bật</SectionHeading>
        <SkillChips skills={form.skills} />
      </section>
    </div>
  );
}

export function ProfilePreview({
  open, onClose, displayName, form, dirty,
}: {
  open: boolean;
  onClose: () => void;
  displayName: string;
  form: StudentProfileFormValues;
  dirty: boolean;
}) {
  const major = form.major.trim();
  const university = form.university.trim();
  const year = form.graduationYear.trim();

  return (
    <Dialog
      isOpen={open}
      onClose={onClose}
      title="Xem trước hồ sơ"
      className={styles.preview + " max-h-[calc(100dvh-1.5rem)] max-w-[840px] [overflow-wrap:anywhere] sm:max-h-[90dvh] [&_button]:min-h-11 [&_button]:min-w-11"}
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="mr-auto flex min-w-0 items-center gap-2 text-xs text-muted-foreground sm:text-sm">
            {dirty ? <span className="size-2 shrink-0 rounded-full bg-primary" /> : <CircleCheck size={18} aria-hidden="true" />}
            {dirty ? 'Có thay đổi chưa lưu' : 'Đang hiển thị hồ sơ đã lưu'}
          </p>
          <Button onClick={onClose} className="shrink-0 rounded-lg px-5 sm:px-8">Đóng</Button>
        </div>
      }
    >
      <article className="py-1 text-sm leading-relaxed sm:py-2 sm:text-base">
        <div className={styles.banner + " flex items-center gap-3 rounded-xl bg-[#deebff] p-4 sm:gap-5 sm:p-6 md:!pr-[46%]"}>
          <span
            className="grid size-16 shrink-0 place-items-center rounded-full border-2 border-white bg-blue-100 text-2xl font-bold text-blue-900 dark:border-[#80a5ef] dark:bg-[#435b87] dark:text-[#b7ceff]"
            aria-hidden="true"
          >
            {getNameInitials(displayName)}
          </span>
          <div className="min-w-0 sm:border-l sm:border-border sm:pl-4">
            <h3 className="text-balance text-xl font-bold leading-tight tracking-tight sm:text-[23px]">
              {displayName}
            </h3>
            {major && <p className="mt-1 font-medium text-muted-foreground">{major}</p>}
            <div className="mt-2 flex">
              <SeekingStatus status={form.jobSeekingStatus} />
            </div>
          </div>
        </div>
        <div className="divide-y divide-border">
          <section className="py-5">
            <SectionHeading icon={BriefcaseBusiness}>Giới thiệu</SectionHeading>
            <p className="whitespace-pre-line text-muted-foreground">
              {form.bio.trim() || 'Chưa có phần giới thiệu bản thân.'}
            </p>
          </section>
          <section className="py-5">
            <SectionHeading icon={GraduationCap}>Học vấn</SectionHeading>
            {university && <p className="font-semibold">{university}</p>}
            <p className="mt-1 text-muted-foreground">
              {[major, year && 'Dự kiến tốt nghiệp ' + year].filter(Boolean).join(' · ')}
              {!university && !major && !year && 'Chưa có thông tin học vấn.'}
            </p>
          </section>
          <section className="pt-5">
            <SectionHeading icon={Shapes}>Kỹ năng nổi bật</SectionHeading>
            <SkillChips skills={form.skills} />
          </section>
        </div>
      </article>
    </Dialog>
  );
}
