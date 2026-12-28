'use client';

import * as React from 'react';
import {
  Briefcase,
  Plus,
  Eye,
  Bookmark,
  Edit,
  Send,
  Pause,
  Play,
  XCircle,
  AlertTriangle,
  ShieldAlert,
} from 'lucide-react';
import { BranchStatus, JobStatus, JobType } from '@campusjob/contracts';
import Link from 'next/link';
import { useAuth } from '@/lib/auth-context';
import type {
  JobPostingDto,
  CompanyBranchDto,
  CreateJobPostingRequestDto,
  UpdateJobPostingRequestDto,
} from '@campusjob/contracts';
import { PageHeader } from '@/components/layout/page-header';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Pager } from '@/components/m05/pager';
import { Badge } from '@/components/ui/badge';
import { Alert } from '@/components/ui/alert';
import { Dialog } from '@/components/ui/dialog';
import { Spinner } from '@/components/ui/spinner';
import { EmptyState } from '@/components/ui/empty-state';
import {
  fetchEmployerJobs,
  fetchEmployerBranches,
  createEmployerJob,
  updateEmployerJob,
  submitEmployerJob,
  pauseEmployerJob,
  resumeEmployerJob,
  closeEmployerJob,
} from '@/lib/m03-api';
import {
  JOB_STATUS_MAP,
  JOB_TYPE_MAP,
  formatSalary,
  getM03ErrorMessage,
} from '@/lib/m03-labels';

function jobSalary(job: JobPostingDto) {
  if (job.isSalaryNegotiable || job.salaryMin != null || job.salaryMax != null) {
    return formatSalary(job.salaryMin, job.salaryMax, job.isSalaryNegotiable);
  }
  return job.salary?.trim() || 'Thỏa thuận';
}

function getEmployerJobStatusMeta(job: JobPostingDto): {
  label: string;
  variant: 'default' | 'success' | 'warning' | 'destructive' | 'secondary' | 'outline';
  borderClass: string;
  canSubmit: boolean;
  isQueued: boolean;
} {
  if (job.status === JobStatus.PENDING_APPROVAL) {
    if (job.inModerationQueue === true) {
      return {
        label: 'Chờ duyệt',
        variant: 'warning',
        borderClass: 'border-l-amber-500',
        canSubmit: false,
        isQueued: true,
      };
    }
    if (job.rejectionReason) {
      return {
        label: 'Bị từ chối',
        variant: 'destructive',
        borderClass: 'border-l-red-500',
        canSubmit: true,
        isQueued: false,
      };
    }
    return {
      label: 'Chưa gửi duyệt',
      variant: 'secondary',
      borderClass: 'border-l-slate-400',
      canSubmit: true,
      isQueued: false,
    };
  }

  const mapped = JOB_STATUS_MAP[job.status] || { label: job.status, variant: 'outline' as const };
  return {
    label: mapped.label,
    variant: mapped.variant,
    borderClass:
      job.status === JobStatus.OPEN
        ? 'border-l-emerald-500'
        : job.status === JobStatus.CLOSED
          ? 'border-l-red-400'
          : 'border-l-slate-400',
    canSubmit: false,
    isQueued: false,
  };
}

function jobDeadline(value: string | null | undefined) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? null
    : date.toLocaleDateString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
}

function toVietnamDateInput(value: string | null | undefined) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export default function EmployerJobsPage() {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [success, setSuccess] = React.useState<string | null>(null);
  const [jobs, setJobs] = React.useState<JobPostingDto[]>([]);
  const [jobPage, setJobPage] = React.useState(1);
  const [jobStatus, setJobStatus] = React.useState('');
  const [jobSort, setJobSort] = React.useState<'title' | 'deadline-asc' | 'deadline-desc'>('title');
  const pageSize = 5;
  React.useEffect(() => {
    const status = new URLSearchParams(window.location.search).get('status');
    if (status && Object.values(JobStatus).includes(status as JobStatus)) setJobStatus(status);
  }, []);
  const [jobTotal, setJobTotal] = React.useState(0);
  const latestLoad = React.useRef(0);
  const [branches, setBranches] = React.useState<CompanyBranchDto[]>([]);

  // Action loading state
  const [confirmedAction, setConfirmedAction] = React.useState<{ jobId: string; action: 'submit' | 'close' } | null>(null);
  const [actionInProgress, setActionInProgress] = React.useState<string | null>(null);
  const actionPending = React.useRef(false);

  // Create / Edit / Preview modals
  const [isModalOpen, setIsModalOpen] = React.useState(false);
  const [editingJob, setEditingJob] = React.useState<JobPostingDto | null>(null);
  const [previewJob, setPreviewJob] = React.useState<JobPostingDto | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);

  // Form Fields (All FR-08 fields)
  const [title, setTitle] = React.useState('');
  const [branchId, setBranchId] = React.useState('');
  const [industry, setIndustry] = React.useState('');
  const [type, setType] = React.useState<JobType>(JobType.PART_TIME);
  const [schedule, setSchedule] = React.useState('Linh hoạt theo lịch học');
  const [quantity, setQuantity] = React.useState(1);
  const [salary, setSalary] = React.useState('');
  const [salaryMin, setSalaryMin] = React.useState('');
  const [salaryMax, setSalaryMax] = React.useState('');
  const [isSalaryNegotiable, setIsSalaryNegotiable] = React.useState(false);
  const [deadline, setDeadline] = React.useState('');
  const [description, setDescription] = React.useState('');
  const [benefits, setBenefits] = React.useState('');
  const [skills, setSkills] = React.useState('');
  const [preferredSkills, setPreferredSkills] = React.useState('');

  const loadData = React.useCallback(async () => {
    const revision = ++latestLoad.current;
    try {
      setLoading(true);
      setError(null);
      const [jobsRes, branchesRes] = await Promise.all([
        fetchEmployerJobs(100, 1, jobStatus),
        fetchEmployerBranches(),
      ]);
      if (revision !== latestLoad.current) return;
      const totalPages = Math.ceil(jobsRes.total / 100);
      const additionalPages = [];
      for (let firstPage = 2; firstPage <= totalPages; firstPage += 5) {
        const batch = Array.from({ length: Math.min(5, totalPages - firstPage + 1) }, (_, index) => firstPage + index);
        additionalPages.push(...await Promise.all(batch.map((page) => fetchEmployerJobs(100, page, jobStatus))));
      }
      if (revision !== latestLoad.current) return;
      setJobs([...(jobsRes.jobs || []), ...additionalPages.flatMap((result) => result.jobs || [])]);
      setJobTotal(jobsRes.total);
      setBranches(branchesRes.data || []);
    } catch (err) {
      if (revision === latestLoad.current) setError(getM03ErrorMessage(err, 'Không thể tải danh sách tin tuyển dụng.'));
    } finally {
      if (revision === latestLoad.current) setLoading(false);
    }
  }, [jobStatus]);

  const sortedJobs = React.useMemo(() => [...jobs].sort((a, b) => {
    if (jobSort === 'title') return a.title.localeCompare(b.title, 'vi', { sensitivity: 'base' });
    const dateA = a.deadline ? Date.parse(a.deadline) : Number.NaN;
    const dateB = b.deadline ? Date.parse(b.deadline) : Number.NaN;
    if (Number.isNaN(dateA) && Number.isNaN(dateB)) return a.title.localeCompare(b.title, 'vi', { sensitivity: 'base' });
    if (Number.isNaN(dateA)) return 1;
    if (Number.isNaN(dateB)) return -1;
    return jobSort === 'deadline-asc' ? dateA - dateB : dateB - dateA;
  }), [jobs, jobSort]);
  const paginatedJobs = sortedJobs.slice((jobPage - 1) * pageSize, jobPage * pageSize);
  const selectableBranches = branches.filter((branch) => branch.status === BranchStatus.ACTIVE || branch.id === editingJob?.branchId);

  React.useEffect(() => {
    const lastPage = Math.max(1, Math.ceil(jobTotal / pageSize));
    if (jobPage > lastPage) setJobPage(lastPage);
  }, [jobPage, jobTotal, pageSize]);

  React.useEffect(() => {
    if (!authLoading && isAuthenticated) void loadData();
    else if (!authLoading) setLoading(false);
  }, [authLoading, isAuthenticated, loadData]);

  const openCreateModal = () => {
    setEditingJob(null);
    setTitle('');
    setBranchId(branches.find((branch) => branch.status === BranchStatus.ACTIVE)?.id || '');
    setIndustry('');
    setType(JobType.PART_TIME);
    setSchedule('Linh hoạt theo lịch học');
    setQuantity(1);
    setSalary('');
    setSalaryMin('');
    setSalaryMax('');
    setIsSalaryNegotiable(false);
    setDeadline('');
    setDescription('');
    setBenefits('');
    setSkills('');
    setPreferredSkills('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (job: JobPostingDto) => {
    setEditingJob(job);
    setTitle(job.title);
    setBranchId(job.branchId);
    setIndustry(job.industry);
    setType(job.type);
    setSchedule(job.schedule ?? '');
    setQuantity(job.quantity || 1);
    setSalary(job.salary || '');
    setSalaryMin(job.salaryMin != null ? String(job.salaryMin) : '');
    setSalaryMax(job.salaryMax != null ? String(job.salaryMax) : '');
    setIsSalaryNegotiable(Boolean(job.isSalaryNegotiable));
    setDeadline(toVietnamDateInput(job.deadline));
    setDescription(job.description);
    setBenefits(job.benefits || '');
    setSkills(job.skills?.join(', ') || '');
    setPreferredSkills(job.preferredSkills?.join(', ') || '');
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError('Vui lòng nhập tiêu đề tin tuyển dụng.');
      return;
    }
    if (!branchId) {
      setFormError('Vui lòng chọn chi nhánh làm việc.');
      return;
    }
    if (!industry.trim()) {
      setFormError('Vui lòng nhập ngành nghề.');
      return;
    }
    if (description.trim().length < 10) {
      setFormError('Mô tả công việc phải có tối thiểu 10 ký tự.');
      return;
    }

    if (!Number.isInteger(quantity) || quantity < 1) {
      setFormError('Số lượng tuyển phải là số nguyên lớn hơn hoặc bằng 1.');
      return;
    }

    const min = salaryMin.trim() ? Number(salaryMin) : undefined;
    const max = salaryMax.trim() ? Number(salaryMax) : undefined;
    if (min != null && max != null && min > max) {
      setFormError('Mức lương tối thiểu không được lớn hơn mức lương tối đa.');
      return;
    }

    if (!deadline.trim()) {
      setFormError('Vui lòng chọn hạn nộp hồ sơ.');
      return;
    }

    const deadlineDate = new Date(`${deadline}T23:59:59+07:00`);
    if (Number.isNaN(deadlineDate.getTime()) || deadlineDate.getTime() <= Date.now()) {
      setFormError('Hạn nộp hồ sơ phải là thời điểm trong tương lai.');
      return;
    }

    const skillsArray = skills
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    const preferredSkillsArray = preferredSkills
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    try {
      setSubmitting(true);
      setFormError(null);

      if (editingJob) {
        const updatePayload: UpdateJobPostingRequestDto = {
          title: title.trim(),
          branchId,
          industry: industry.trim(),
          type,
          schedule: schedule.trim() || null,
          quantity,
          salary: salary.trim() || null,
          salaryMin: min,
          salaryMax: max,
          isSalaryNegotiable,
          deadline: deadline === toVietnamDateInput(editingJob.deadline)
            ? undefined
            : deadlineDate.toISOString(),
          description: description.trim(),
          benefits: benefits.trim() || null,
          skills: skillsArray,
          preferredSkills: preferredSkillsArray,
        };
        const { job } = await updateEmployerJob(editingJob.id, updatePayload);
        setSuccess(editingJob.status !== JobStatus.PENDING_APPROVAL && job.status === JobStatus.PENDING_APPROVAL
          ? 'Đã lưu nội dung mới. Hãy gửi kiểm duyệt để công khai lại tin tuyển dụng.'
          : `Cập nhật tin tuyển dụng "${title}" thành công.`);
      } else {
        const createPayload: CreateJobPostingRequestDto = {
          title: title.trim(),
          branchId,
          industry: industry.trim(),
          type,
          schedule: schedule.trim() || null,
          quantity,
          salary: salary.trim() || null,
          salaryMin: min,
          salaryMax: max,
          isSalaryNegotiable,
          deadline: deadlineDate.toISOString(),
          description: description.trim(),
          benefits: benefits.trim() || null,
          skills: skillsArray,
          preferredSkills: preferredSkillsArray,
        };
        await createEmployerJob(createPayload);
        setSuccess(`Tạo mới tin tuyển dụng "${title}" thành công. Hãy bấm "Gửi kiểm duyệt" để đưa tin vào hàng đợi xét duyệt.`);
      }

      setIsModalOpen(false);
      await loadData();
      setConfirmedAction(null);
    } catch (err: unknown) {
      setFormError(getM03ErrorMessage(err, 'Lưu tin tuyển dụng thất bại.'));
    } finally {
      setSubmitting(false);
    }
  };

  // State transitions: submit, pause, resume, close
  const handleAction = async (
    jobId: string,
    action: 'submit' | 'pause' | 'resume' | 'close',
    confirmed = false,
  ) => {
    if (actionPending.current) return;
    if ((action === 'close' || action === 'submit') && !confirmed) { setError(null); setConfirmedAction({ jobId, action }); return; }

    try {
      actionPending.current = true;
      setActionInProgress(`${action}-${jobId}`);
      setError(null);

      if (action === 'submit') {
        await submitEmployerJob(jobId);
        setSuccess('Đã gửi tin tuyển dụng vào hàng đợi xét duyệt.');
      } else if (action === 'pause') {
        await pauseEmployerJob(jobId);
        setSuccess('Đã tạm dừng tin tuyển dụng.');
      } else if (action === 'resume') {
        await resumeEmployerJob(jobId);
        setSuccess('Đã mở lại tin tuyển dụng.');
      } else if (action === 'close') {
        await closeEmployerJob(jobId);
        setSuccess('Đã đóng tin tuyển dụng.');
      }

      await loadData();
      setConfirmedAction(null);
    } catch (err) {
      setError(getM03ErrorMessage(err, 'Thao tác trên tin tuyển dụng thất bại.'));
    } finally {
      actionPending.current = false;
      setActionInProgress(null);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Tin tuyển dụng của tôi"
        action={
          <Button variant="primary" onClick={openCreateModal} disabled={authLoading || !isAuthenticated || loading || !branches.some((branch) => branch.status === BranchStatus.ACTIVE)} className="gap-2">
            <Plus className="w-4 h-4" />
            <span>Tạo tin tuyển dụng</span>
          </Button>
        }
      />

      {isAuthenticated && <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Trạng thái tin tuyển dụng">
          {['', ...Object.values(JobStatus)].map(status => <Button key={status} variant={jobStatus === status ? 'primary' : 'outline'} aria-pressed={jobStatus === status} onClick={() => {
            if (status === jobStatus) return;
            latestLoad.current++; setLoading(true); setJobPage(1); setJobStatus(status);
          }}>{status ? JOB_STATUS_MAP[status as JobStatus].label : 'Tất cả'}</Button>)}
        </div>
        <div className="flex w-full flex-wrap items-end gap-3 sm:ml-auto sm:w-auto">
          {jobStatus && <Button variant="outline" onClick={() => {
            latestLoad.current++; setLoading(true); setJobPage(1); setJobStatus('');
          }}>Xóa lọc</Button>}
          <div className="w-full sm:w-64"><Select label="Sắp xếp tin" value={jobSort} onChange={(event) => { setJobSort(event.target.value as typeof jobSort); setJobPage(1); }} options={[{ value: 'title', label: 'Tên tin A–Z' }, { value: 'deadline-asc', label: 'Hạn gần nhất trước' }, { value: 'deadline-desc', label: 'Hạn xa nhất trước' }]} /></div>
        </div>
      </div>}
      {error && <Alert variant="destructive">{error} <Button variant="outline" onClick={() => void loadData()}>Thử lại</Button></Alert>}
      {success && <Alert variant="success">{success}</Alert>}
      {!authLoading && !isAuthenticated && (
        <Alert variant="destructive">Vui lòng đăng nhập bằng tài khoản nhà tuyển dụng.</Alert>
      )}
      {!loading && isAuthenticated && branches.length === 0 && !error && (
        <Alert>
          Bạn cần tạo chi nhánh trước khi đăng tin.{' '}
          <Link href="/employer/branches" className="text-primary underline">Đi đến Chi nhánh</Link>.
        </Alert>
      )}

      {!loading && isAuthenticated && branches.length > 0 && !branches.some((branch) => branch.status === BranchStatus.ACTIVE) && !error && (
        <Alert variant="warning">Tất cả chi nhánh đang tạm ngưng. Hãy kích hoạt một chi nhánh trước khi tạo tin mới. Tin hiện tại vẫn được quản lý bình thường.</Alert>
      )}

      {loading && isAuthenticated && (
        <div className="py-16 flex flex-col items-center justify-center gap-3">
          <Spinner className="w-8 h-8 text-primary" />
          <p className="text-sm text-muted-foreground">Đang tải danh sách tin tuyển dụng...</p>
        </div>
      )}

      {!authLoading && isAuthenticated && !loading && !error && jobs.length === 0 && (
        <EmptyState
          title={jobStatus ? 'Không có tin phù hợp' : 'Chưa có tin tuyển dụng nào'}
          description={jobStatus ? 'Chọn trạng thái khác hoặc xóa bộ lọc để xem tất cả tin.' : 'Tạo tin tuyển dụng đầu tiên để tìm ứng viên.'}
          actionLabel="Tạo tin tuyển dụng ngay"
          onAction={branches.some((branch) => branch.status === BranchStatus.ACTIVE) ? openCreateModal : undefined}
        />
      )}

      {!loading && !error && jobs.length > 0 && (
        <div className="space-y-4">
          <div className="text-xs text-muted-foreground">
            Tổng cộng: <strong className="text-foreground">{jobTotal}</strong> tin tuyển dụng · Trang {jobPage} / {Math.max(1, Math.ceil(jobTotal / pageSize))}
          </div>

          <div className="space-y-4">
            {paginatedJobs.map((job) => {
              const statusMeta = getEmployerJobStatusMeta(job);

              const salaryText = jobSalary(job);
              const deadlineFormatted = jobDeadline(job.deadline);

              const isActionLoading = (act: string) => actionInProgress === `${act}-${job.id}`;

              const branchObj = branches.find((b) => b.id === job.branchId);

              return (
                <Card key={job.id} role="group" aria-label={`${job.title}${job.status === JobStatus.CLOSED ? ', đã đóng' : ''}`} className={`border-l-4 transition-all hover:shadow-sm ${statusMeta.borderClass} ${job.status === JobStatus.CLOSED ? 'bg-muted/50 opacity-65 grayscale-[0.12]' : ''}`}>
                  <CardContent className="p-4 space-y-3">
                    {/* Header: Title, Status & Metrics */}
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1.5 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="min-w-0 flex-1 line-clamp-2 font-semibold text-xl text-foreground" title={job.title}>
                            {job.title}
                          </h3>
                          <Badge variant={statusMeta.variant}>{statusMeta.label}</Badge>

                          {job.hiddenByModeration && (
                            <Badge variant="destructive" className="gap-1 text-[11px]">
                              <ShieldAlert className="w-3 h-3" />
                              <span>Bị ẩn bởi kiểm duyệt</span>
                            </Badge>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                          <span className="inline-flex items-center gap-1 font-medium text-foreground">
                            <Briefcase className="w-3.5 h-3.5 text-primary" />
                            {JOB_TYPE_MAP[job.type] || job.type}
                          </span>
                          {branchObj && (
                            <span>Chi nhánh: {branchObj.branchName}</span>
                          )}
                          <span>Lương: <strong className="text-primary">{salaryText}</strong></span>
                          {deadlineFormatted && <span>Hạn: {deadlineFormatted}</span>}
                        </div>
                      </div>

                      {/* Metrics: ViewCount & SaveCount (Employer only) */}
                      <div className="flex items-center gap-3 bg-secondary/30 p-2.5 rounded-lg border border-border text-xs shrink-0">
                        <div className="flex items-center gap-1.5 text-foreground" title="Lượt xem thực tế từ ứng viên (đã dedup theo ngày)">
                          <Eye className="w-4 h-4 text-primary" />
                          <span><strong>{job.viewCount ?? 0}</strong> lượt xem</span>
                        </div>
                        <span className="text-border">|</span>
                        <div className="flex items-center gap-1.5 text-foreground" title="Số lượng sinh viên đã lưu tin này">
                          <Bookmark className="w-4 h-4 text-amber-600" />
                          <span><strong>{job.saveCount ?? 0}</strong> đã lưu</span>
                        </div>
                      </div>
                    </div>

                    {/* Rejection notice */}
                    {job.rejectionReason && !statusMeta.isQueued && (
                      <div className="p-3 bg-destructive/10 rounded-lg border border-destructive/20 text-xs text-destructive flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <div>
                          <strong>Lý do từ chối trước đó: </strong>
                          {job.rejectionReason}
                          <p className="mt-1 text-muted-foreground">
                            Bạn có thể bấm &quot;Chỉnh sửa&quot; để cập nhật lại thông tin và nộp duyệt lại.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Moderation hidden notice */}
                    {job.hiddenByModeration && (
                      <div className="p-3 bg-destructive/10 rounded-lg border border-destructive/20 text-xs text-destructive flex items-start gap-2">
                        <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
                        <div>
                          <strong>Tin tuyển dụng đang bị tạm ẩn bởi ban quản trị kiểm duyệt nội dung.</strong>
                          <p className="text-muted-foreground mt-0.5">
                            Thao tác [Mở lại tin] đã bị vô hiệu hóa. Vui lòng chỉnh sửa nội dung vi phạm hoặc liên hệ ban quản trị để được hỗ trợ.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Action Bar (State-aware) */}
                    <div className="pt-3 border-t border-border flex flex-wrap items-center justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setPreviewJob(job)}
                        className="gap-1.5 text-xs"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Xem trước</span>
                      </Button>

                      {job.status !== JobStatus.CLOSED && !statusMeta.isQueued && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => openEditModal(job)}
                          className="gap-1.5 text-xs"
                        >
                          <Edit className="w-3.5 h-3.5" />
                          <span>Chỉnh sửa</span>
                        </Button>
                      )}

                      {/* Resubmit action if rejected / not yet queued */}
                      {statusMeta.canSubmit && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleAction(job.id, 'submit')}
                          disabled={isActionLoading('submit')}
                          className="gap-1.5 text-xs"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>{isActionLoading('submit') ? 'Đang gửi...' : job.rejectionReason ? 'Nộp duyệt lại' : 'Gửi kiểm duyệt'}</span>
                        </Button>
                      )}
                      {statusMeta.isQueued && (
                        <span className="inline-flex items-center rounded-md bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                          Đã gửi vào hàng đợi duyệt
                        </span>
                      )}

                      {/* Pause action (Available for OPEN) */}
                      {job.status === JobStatus.OPEN && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleAction(job.id, 'pause')}
                          disabled={isActionLoading('pause')}
                          className="gap-1.5 text-xs"
                        >
                          <Pause className="w-3.5 h-3.5" />
                          <span>{isActionLoading('pause') ? 'Đang xử lý...' : 'Tạm dừng'}</span>
                        </Button>
                      )}

                      {/* Resume action (Available for PAUSED) */}
                      {job.status === JobStatus.PAUSED && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => handleAction(job.id, 'resume')}
                          disabled={job.hiddenByModeration || isActionLoading('resume')}
                          title={
                            job.hiddenByModeration
                              ? 'Không thể mở lại tin đang bị tạm ẩn bởi ban quản trị'
                              : 'Mở lại tin tuyển dụng'
                          }
                          className="gap-1.5 text-xs"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>{isActionLoading('resume') ? 'Đang xử lý...' : 'Mở lại tin'}</span>
                        </Button>
                      )}

                      {/* Close action (Available unless already closed) */}
                      {job.status !== JobStatus.CLOSED && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleAction(job.id, 'close')}
                          disabled={isActionLoading('close')}
                          className="text-destructive hover:bg-destructive/10 gap-1.5 text-xs"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>{isActionLoading('close') ? 'Đang đóng...' : 'Đóng tin'}</span>
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Create / Edit Job Modal */}
      {isAuthenticated && !loading && !error && jobTotal > pageSize && (
        <Pager meta={{ page: jobPage, totalItems: jobTotal, totalPages: Math.ceil(jobTotal / pageSize), hasNextPage: jobPage * pageSize < jobTotal, hasPrevPage: jobPage > 1 }}
          onPage={setJobPage} />
      )}
      <Dialog
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingJob ? 'Chỉnh sửa tin tuyển dụng' : 'Tạo mới tin tuyển dụng'}
        description={editingJob && editingJob.status !== JobStatus.PENDING_APPROVAL
          ? 'Thay đổi nội dung sẽ đưa tin về trạng thái chưa gửi duyệt. Bạn cần gửi duyệt để công khai lại tin.'
          : 'Điền thông tin vị trí tuyển dụng và kiểm tra trước khi gửi kiểm duyệt.'}
        className="max-w-2xl max-h-[90vh] overflow-y-auto"
      >
        <form onSubmit={handleSubmitForm} className="space-y-4 py-2">
          {formError && <Alert variant="destructive">{formError}</Alert>}

          <Input
            label="Chức danh tuyển dụng (*)"
            placeholder="VD: Thực tập sinh NodeJS Backend Developer"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            required
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Select
              label="Chi nhánh làm việc (*)"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              required
            >
          {selectableBranches.length === 0 ? (
                <option value="">(Không có chi nhánh hoạt động - vui lòng kích hoạt chi nhánh)</option>
              ) : (
                selectableBranches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.branchName} ({b.city}){b.status === BranchStatus.PAUSED ? ' · Đang tạm ngưng' : ''}
                  </option>
                ))
              )}
            </Select>

            <Input
              label="Ngành nghề (*)"
              placeholder="VD: Công nghệ thông tin"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select
              label="Hình thức làm việc (*)"
              value={type}
              onChange={(e) => setType(e.target.value as JobType)}
            >
              <option value={JobType.PART_TIME}>{JOB_TYPE_MAP[JobType.PART_TIME]}</option>
              <option value={JobType.INTERNSHIP}>{JOB_TYPE_MAP[JobType.INTERNSHIP]}</option>
              <option value={JobType.FULL_TIME}>{JOB_TYPE_MAP[JobType.FULL_TIME]}</option>
            </Select>

            <Input
              label="Lịch làm việc"
              placeholder="VD: Linh hoạt theo lịch học"
              value={schedule}
              onChange={(e) => setSchedule(e.target.value)}
            />

            <Input
              label="Số lượng tuyển"
              type="number"
              min="1"
              value={String(quantity)}
              onChange={(e) => setQuantity(Number(e.target.value) || 1)}
            />
          </div>

          <Input
            label="Mức lương / trợ cấp"
            value={salary}
            onChange={(e) => setSalary(e.target.value)}
          />

          {/* Salary Settings */}
          <div className="p-3 bg-secondary/30 rounded-lg border border-border space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">Mức lương</span>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="isSalaryNegotiable"
                  checked={isSalaryNegotiable}
                  onChange={(e) => setIsSalaryNegotiable(e.target.checked)}
                  className="rounded border-border text-primary focus:ring-primary h-3.5 w-3.5"
                />
                <label htmlFor="isSalaryNegotiable" className="text-xs text-muted-foreground cursor-pointer">
                  Lương thỏa thuận
                </label>
              </div>
            </div>

            {!isSalaryNegotiable && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Input
                  label="Lương tối thiểu (VND)"
                  type="number"
                  placeholder="VD: 5000000"
                  value={salaryMin}
                  onChange={(e) => setSalaryMin(e.target.value)}
                />
                <Input
                  label="Lương tối đa (VND)"
                  type="number"
                  placeholder="VD: 10000000"
                  value={salaryMax}
                  onChange={(e) => setSalaryMax(e.target.value)}
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input
              label="Hạn nộp hồ sơ (*)"
              type="date"
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              required
            />
            <Input
              label="Kỹ năng bắt buộc (ngăn cách bởi dấu phẩy)"
              placeholder="VD: JavaScript, React, TypeScript, Git"
              value={skills}
              onChange={(e) => setSkills(e.target.value)}
            />
          </div>

          <Input
            label="Kỹ năng ưu tiên (ngăn cách bởi dấu phẩy)"
            placeholder="VD: Docker, NestJS"
            value={preferredSkills}
            onChange={(e) => setPreferredSkills(e.target.value)}
          />

          <Textarea
            label="Mô tả công việc (*)"
            placeholder="Nêu rõ các trách nhiệm chính, nhiệm vụ thường ngày..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            required
          />

          <Textarea
            label="Quyền lợi & Đãi ngộ"
            placeholder="Chế độ phụ cấp, đào tạo thực tế, cơ hội lên chính thức..."
            value={benefits}
            onChange={(e) => setBenefits(e.target.value)}
            rows={3}
          />

          <div className="flex justify-end gap-2 pt-4 border-t border-border">
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsModalOpen(false)}
            >
              Hủy
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? 'Đang lưu...' : editingJob ? 'Lưu thay đổi' : 'Tạo tin tuyển dụng'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Draft / Job Preview Modal */}
      <Dialog
        isOpen={previewJob !== null}
        onClose={() => setPreviewJob(null)}
        title="Xem trước tin tuyển dụng"
        description={previewJob ? `Trạng thái hiện tại: ${JOB_STATUS_MAP[previewJob.status]?.label ?? previewJob.status}` : undefined}
        className="max-w-2xl max-h-[90vh] overflow-y-auto"
      >
        {previewJob && (
          <div className="space-y-4 py-2 text-sm">
            <div className="space-y-2 border-b border-border pb-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-bold text-foreground">{previewJob.title}</h3>
                <Badge variant={JOB_STATUS_MAP[previewJob.status]?.variant ?? 'secondary'}>
                  {JOB_STATUS_MAP[previewJob.status]?.label ?? previewJob.status}
                </Badge>
              </div>
              <div className="flex flex-wrap gap-3 text-xs text-muted-foreground">
                <span>Hình thức: {JOB_TYPE_MAP[previewJob.type] ?? previewJob.type}</span>
                <span>Ngành nghề: {previewJob.industry}</span>
                <span>Số lượng: {previewJob.quantity}</span>
                <span>
                  Hạn nộp: {jobDeadline(previewJob.deadline) ?? 'Chưa có hạn hợp lệ'}
                </span>
              </div>
              <p className="text-xs font-medium text-foreground">
                Mức lương:{' '}
                {jobSalary(previewJob)}
              </p>
              {(() => {
                const matchedBranch = branches.find((b) => b.id === previewJob.branchId);
                return matchedBranch ? (
                  <p className="text-xs text-muted-foreground">
                    Địa điểm: {matchedBranch.branchName} · {matchedBranch.city}
                  </p>
                ) : null;
              })()}
            </div>

            <div className="space-y-1.5">
              <h4 className="font-semibold text-foreground">Mô tả công việc</h4>
              <p className="whitespace-pre-line text-muted-foreground">{previewJob.description}</p>
            </div>

            {previewJob.schedule && <p>Lịch làm việc: {previewJob.schedule}</p>}
            {!!previewJob.preferredSkills?.length && <p>Kỹ năng ưu tiên: {previewJob.preferredSkills.join(', ')}</p>}
            {previewJob.rejectionReason && <p className="text-destructive">Lý do từ chối: {previewJob.rejectionReason}</p>}
            {previewJob.hiddenByModeration && <p className="text-destructive">Tin đang bị tạm ẩn bởi ban kiểm duyệt.</p>}

            {previewJob.benefits && (
              <div className="space-y-1.5">
                <h4 className="font-semibold text-foreground">Quyền lợi</h4>
                <p className="whitespace-pre-line text-muted-foreground">{previewJob.benefits}</p>
              </div>
            )}

            {previewJob.skills?.length > 0 && (
              <div className="space-y-1.5">
                <h4 className="font-semibold text-foreground">Kỹ năng yêu cầu</h4>
                <div className="flex flex-wrap gap-1.5">
                  {previewJob.skills.map((skill) => (
                    <Badge key={skill} variant="outline">
                      {skill}
                    </Badge>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-3">
              {(() => {
                const previewMeta = getEmployerJobStatusMeta(previewJob);
                if (previewMeta.canSubmit) {
                  return (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={actionInProgress !== null}
                      onClick={() => {
                        const targetId = previewJob.id;
                        setPreviewJob(null);
                        void handleAction(targetId, 'submit');
                      }}
                    >
                      <Send className="w-3.5 h-3.5 mr-1.5" />
                      {previewJob.rejectionReason ? 'Nộp duyệt lại' : 'Gửi kiểm duyệt'}
                    </Button>
                  );
                }
                if (previewMeta.isQueued) {
                  return (
                    <span className="inline-flex items-center rounded-md bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                      Đã gửi vào hàng đợi duyệt
                    </span>
                  );
                }
                return null;
              })()}
              <Button type="button" variant="outline" size="sm" onClick={() => setPreviewJob(null)}>
                Đóng
              </Button>
            </div>
          </div>
        )}
      </Dialog>
      <Dialog isOpen={confirmedAction !== null} onClose={() => { if (!actionInProgress) setConfirmedAction(null); }} title={confirmedAction?.action === 'close' ? 'Xác nhận đóng tin tuyển dụng' : 'Xác nhận gửi kiểm duyệt'}>
        {confirmedAction && <div className="space-y-4"><p className="font-semibold">{jobs.find(job => job.id === confirmedAction.jobId)?.title}</p><p>{confirmedAction.action === 'close' ? 'Tin sẽ ngừng nhận hồ sơ ứng tuyển mới. Các hồ sơ đã nộp được giữ theo quy trình hiện hành.' : 'Nội dung tin sẽ được chuyển đến hàng chờ kiểm duyệt theo quy trình hiện hành.'}</p>{error && <Alert variant="destructive">{error}</Alert>}<div className="flex justify-end gap-2"><Button autoFocus variant="outline" disabled={!!actionInProgress} onClick={() => setConfirmedAction(null)}>Hủy</Button><Button variant={confirmedAction.action === 'close' ? 'destructive' : 'primary'} isLoading={!!actionInProgress} onClick={() => void handleAction(confirmedAction.jobId, confirmedAction.action, true)}>Xác nhận</Button></div></div>}
      </Dialog>    </div>
  );
}
