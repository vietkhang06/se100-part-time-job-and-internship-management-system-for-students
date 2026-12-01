import { Body, Controller, Get, Param, Patch, Post, Query, UseFilters, UseGuards } from '@nestjs/common';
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

/** Production route surface backed by M02/M03 adapters registered in AppModule. */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
@UseFilters(M04ExceptionFilter)
export class M04Controller {
  constructor(private readonly workflow: M04Workflow) {}

  @Post('jobs/:maTin/apply')
  @Roles(UserRole.STUDENT)
  submit(@CurrentUser('maTaiKhoan') maTaiKhoanSinhVien: string, @Param('maTin') maTin: string, @Body() dto: SubmitApplicationDto) {
    return this.workflow.submit(maTaiKhoanSinhVien, maTin, dto.maCV, dto.thuGioiThieu);
  }

  @Get('applications/me')
  @Roles(UserRole.STUDENT)
  mine(@CurrentUser('maTaiKhoan') maTaiKhoanSinhVien: string) { return this.workflow.listMine(maTaiKhoanSinhVien); }

  @Get('applications/me/:id')
  @Roles(UserRole.STUDENT)
  detail(@CurrentUser('maTaiKhoan') maTaiKhoanSinhVien: string, @Param('id') id: string) {
    return this.workflow.getMineDetail(maTaiKhoanSinhVien, id);
  }

  @Patch('applications/me/:id/withdraw')
  @Roles(UserRole.STUDENT)
  withdraw(@CurrentUser('maTaiKhoan') maTaiKhoanSinhVien: string, @Param('id') id: string) { return this.workflow.withdraw(maTaiKhoanSinhVien, id); }

  @Get('employer/jobs/:maTin/applications')
  @Roles(UserRole.EMPLOYER)
  candidates(
    @CurrentUser('maTaiKhoan') maNhaTuyenDung: string,
    @Param('maTin') maTin: string,
    @Query() query: CandidateListQueryDto,
  ) {
    return this.workflow.listCandidates(maNhaTuyenDung, maTin, query);
  }

  @Get('employer/applications/:id')
  @Roles(UserRole.EMPLOYER)
  candidate(@CurrentUser('maTaiKhoan') maNhaTuyenDung: string, @Param('id') id: string) {
    return this.workflow.getCandidateDetail(maNhaTuyenDung, id);
  }

  @Patch('employer/applications/:id/viewed')
  @Roles(UserRole.EMPLOYER)
  markViewed(@CurrentUser('maTaiKhoan') maNhaTuyenDung: string, @Param('id') id: string) {
    return this.workflow.markViewed(maNhaTuyenDung, id);
  }

  @Patch('employer/applications/:id/reject')
  @Roles(UserRole.EMPLOYER)
  reject(@CurrentUser('maTaiKhoan') maNhaTuyenDung: string, @Param('id') id: string, @Body() dto: RejectApplicationDto) {
    return this.workflow.reject(maNhaTuyenDung, id, dto.lyDo);
  }

  @Post('employer/applications/:id/interviews')
  @Roles(UserRole.EMPLOYER)
  invite(@CurrentUser('maTaiKhoan') maNhaTuyenDung: string, @Param('id') id: string, @Body() dto: InviteInterviewDto) {
    return this.workflow.invite(maNhaTuyenDung, id, { ...dto, thoiGian: new Date(dto.thoiGian) });
  }

  @Get('interviews/me')
  @Roles(UserRole.STUDENT)
  myInterviews(@CurrentUser('maTaiKhoan') maTaiKhoanSinhVien: string) { return this.workflow.listMyInterviews(maTaiKhoanSinhVien); }

  @Get('employer/jobs/:maTin/interviews')
  @Roles(UserRole.EMPLOYER)
  employerInterviews(
    @CurrentUser('maTaiKhoan') maNhaTuyenDung: string,
    @Param('maTin') maTin: string,
  ) {
    return this.workflow.listEmployerInterviews(maNhaTuyenDung, maTin);
  }

  @Post('interviews/:id/confirm')
  @Roles(UserRole.STUDENT)
  confirm(@CurrentUser('maTaiKhoan') maTaiKhoanSinhVien: string, @Param('id') id: string) {
    return this.workflow.confirmInterview(maTaiKhoanSinhVien, id);
  }

  @Post('interviews/:id/change-request')
  @Roles(UserRole.STUDENT)
  requestChange(@CurrentUser('maTaiKhoan') maTaiKhoanSinhVien: string, @Param('id') id: string, @Body() dto: RequestRescheduleDto) {
    return this.workflow.requestReschedule(maTaiKhoanSinhVien, id, new Date(dto.thoiDiemDeXuatDoiLich), dto.loiNhan);
  }

  @Patch('employer/interviews/:id/change-request')
  @Roles(UserRole.EMPLOYER)
  decideChange(@CurrentUser('maTaiKhoan') maNhaTuyenDung: string, @Param('id') id: string, @Body() dto: DecideRescheduleDto) {
    return this.workflow.decideReschedule(maNhaTuyenDung, id, dto.ketQua);
  }

  @Patch('employer/interviews/:id/result')
  @Roles(UserRole.EMPLOYER)
  result(@CurrentUser('maTaiKhoan') maNhaTuyenDung: string, @Param('id') id: string, @Body() dto: RecordInterviewResultDto) {
    return this.workflow.recordResult(maNhaTuyenDung, id, dto.ketQua, dto.lyDo);
  }
}
