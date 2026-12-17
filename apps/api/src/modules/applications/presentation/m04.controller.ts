import { EmployerWorkspaceReadService } from '../infrastructure/employer-workspace-read.service';
import { EmployerCalendarQueryDto, EmployerApplicationsQueryDto } from './m04.dto';
import { BadRequestException, Body, Controller, Get, Param, Patch, Post, Query, UseFilters, UseGuards } from '@nestjs/common';
import { UserRole } from '@campusjob/contracts';
import { CurrentUser } from '../../../shared/decorators/current-user.decorator';
import { Roles } from '../../../shared/decorators/roles.decorator';
import { JwtAuthGuard } from '../../../shared/guards/jwt-auth.guard';
import { RolesGuard } from '../../../shared/guards/roles.guard';
import { M04Workflow } from '../application/m04-workflow';
import {
  CandidateListQueryDto, DecideRescheduleDto, InviteInterviewDto, RecordInterviewResultDto,
  RejectApplicationDto, RequestRescheduleDto, SubmitApplicationDto,
} from './m04.dto';
import { M04ExceptionFilter } from './m04-exception.filter';
import { ApplicationMatchingProcessor } from '../infrastructure/application-matching.processor';

/** Production route surface backed by M02/M03 adapters registered in AppModule. */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
@UseFilters(M04ExceptionFilter)
export class M04Controller {
  constructor(private readonly workflow: M04Workflow, private readonly matching: ApplicationMatchingProcessor, private readonly workspace: EmployerWorkspaceReadService) {}

  @Post('applications/me/:id/matching-retry')
  @Roles(UserRole.STUDENT)
  async retryMine(@CurrentUser('id') studentId: string, @Param('id') id: string) {
    await this.workflow.getMine(studentId, id);
    return this.matching.retry(id);
  }

  @Post('employer/applications/:id/matching-retry')
  @Roles(UserRole.EMPLOYER)
  async retryCandidate(@CurrentUser('id') employerId: string, @Param('id') id: string) {
    await this.workflow.getCandidate(employerId, id);
    return this.matching.retry(id);
  }

  @Post('jobs/:jobId/matching-preview')
  @Roles(UserRole.STUDENT)
  preview(@CurrentUser('id') studentId: string, @Param('jobId') jobId: string, @Body() dto: SubmitApplicationDto) {
    return this.workflow.previewMatching(studentId, jobId, dto.cvId);
  }

  @Post('jobs/:jobId/apply')
  @Roles(UserRole.STUDENT)
  submit(@CurrentUser('id') studentId: string, @Param('jobId') jobId: string, @Body() dto: SubmitApplicationDto) {
    return this.workflow.submit(studentId, jobId, dto.cvId, dto.coverLetter);
  }

  @Get('applications/me')
  @Roles(UserRole.STUDENT)
  mine(@CurrentUser('id') studentId: string) { return this.workflow.listMine(studentId); }

  @Get('applications/me/:id')
  @Roles(UserRole.STUDENT)
  detail(@CurrentUser('id') studentId: string, @Param('id') id: string) {
    return this.workflow.getMineDetail(studentId, id);
  }

  @Post('interviews/:id/decline')
  @Roles(UserRole.STUDENT)
  decline(@CurrentUser('id') student: string, @Param('id') id: string) {
    return this.workflow.declineInvitation(student, id);
  }

  @Patch('applications/me/:id/cv')
  @Roles(UserRole.STUDENT)
  replaceCv(@CurrentUser('id') student: string, @Param('id') id: string, @Body() dto: SubmitApplicationDto) {
    return this.workflow.replaceCv(student, id, dto.cvId);
  }

  @Patch('applications/me/:id/withdraw')
  @Roles(UserRole.STUDENT)
  withdraw(@CurrentUser('id') studentId: string, @Param('id') id: string) { return this.workflow.withdraw(studentId, id); }

  @Get('employer/interviews')
  @Roles(UserRole.EMPLOYER)
  async calendar(@CurrentUser('id') employerId: string, @Query() query: EmployerCalendarQueryDto) {
    const start = new Date(query.start).getTime(), end = new Date(query.end).getTime();
    if (end <= start || end - start > 32 * 86400000) throw new BadRequestException('Khoảng thời gian lịch không hợp lệ.');
    if (query.from && query.to && query.from > query.to) throw new BadRequestException('Khoảng ngày không hợp lệ.');
    const now = Date.now();
    const jobIds = await this.workspace.calendarJobs(employerId, query.jobId, query.scope);
    const lists = await Promise.all(jobIds.map(id => this.workflow.listEmployerInterviews(employerId, id)));
    return lists.flat().filter(item => {
      const time = new Date(item.interview.scheduledAt).getTime();
      if (time < start || time >= end) return false;
      const day = new Date(time + 7 * 3600000).toISOString().slice(0, 10);
      if ((query.from && day < query.from) || (query.to && day > query.to)) return false;
      if (query.period && (time > now) !== (query.period === 'upcoming')) return false;
      if (query.status === 'ACCEPTED' || query.status === 'REJECTED') return item.interview.result === query.status;
      let state = 'pending';
      if (item.application.status === 'WITHDRAWN') state = 'withdrawn';
      else if (item.interview.result) state = 'completed';
      else if (item.changeRequest?.decision === 'PENDING') state = 'change';
      else if (item.interview.confirmedAt) state = 'confirmed';
      return query.status === 'all' || query.status === state;    }).sort((a, b) => new Date(a.interview.scheduledAt).getTime() - new Date(b.interview.scheduledAt).getTime() || a.interview.id.localeCompare(b.interview.id));
  }

  @Get('employer/applications')
  @Roles(UserRole.EMPLOYER)
  workspaceApplications(@CurrentUser('id') employerId: string, @Query() query: EmployerApplicationsQueryDto) { return this.workspace.applications(employerId, query); }

  @Get('employer/jobs/:jobId/applications')
  @Roles(UserRole.EMPLOYER)
  candidates(
    @CurrentUser('id') employerId: string,
    @Param('jobId') jobId: string,
    @Query() query: CandidateListQueryDto,
  ) {
    return this.workflow.listCandidates(employerId, jobId, query);
  }

  @Get('employer/applications/:id')
  @Roles(UserRole.EMPLOYER)
  candidate(@CurrentUser('id') employerId: string, @Param('id') id: string) {
    return this.workflow.getCandidateDetail(employerId, id);
  }

  @Patch('employer/applications/:id/viewed')
  @Roles(UserRole.EMPLOYER)
  markViewed(@CurrentUser('id') employerId: string, @Param('id') id: string) {
    return this.workflow.markViewed(employerId, id);
  }

  @Patch('employer/applications/:id/reject')
  @Roles(UserRole.EMPLOYER)
  reject(@CurrentUser('id') employerId: string, @Param('id') id: string, @Body() dto: RejectApplicationDto) {
    return this.workflow.reject(employerId, id, dto.reason);
  }

  @Post('employer/applications/:id/interviews')
  @Roles(UserRole.EMPLOYER)
  invite(@CurrentUser('id') employerId: string, @Param('id') id: string, @Body() dto: InviteInterviewDto) {
    return this.workflow.invite(employerId, id, { ...dto, scheduledAt: new Date(dto.scheduledAt) });
  }

  @Get('interviews/me')
  @Roles(UserRole.STUDENT)
  myInterviews(@CurrentUser('id') studentId: string) { return this.workflow.listMyInterviews(studentId); }

  @Get('employer/jobs/:jobId/interviews')
  @Roles(UserRole.EMPLOYER)
  employerInterviews(
    @CurrentUser('id') employerId: string,
    @Param('jobId') jobId: string,
  ) {
    return this.workflow.listEmployerInterviews(employerId, jobId);
  }

  @Post('interviews/:id/confirm')
  @Roles(UserRole.STUDENT)
  confirm(@CurrentUser('id') studentId: string, @Param('id') id: string) {
    return this.workflow.confirmInterview(studentId, id);
  }

  @Post('interviews/:id/change-request')
  @Roles(UserRole.STUDENT)
  requestChange(@CurrentUser('id') studentId: string, @Param('id') id: string, @Body() dto: RequestRescheduleDto) {
    return this.workflow.requestReschedule(studentId, id, new Date(dto.proposedAt), dto.message);
  }

  @Patch('employer/interviews/:id/change-request')
  @Roles(UserRole.EMPLOYER)
  decideChange(@CurrentUser('id') employerId: string, @Param('id') id: string, @Body() dto: DecideRescheduleDto) {
    return this.workflow.decideReschedule(employerId, id, dto.decision);
  }

  @Patch('employer/interviews/:id/result')
  @Roles(UserRole.EMPLOYER)
  result(@CurrentUser('id') employerId: string, @Param('id') id: string, @Body() dto: RecordInterviewResultDto) {
    return this.workflow.recordResult(employerId, id, dto.result, dto.reason);
  }
}
