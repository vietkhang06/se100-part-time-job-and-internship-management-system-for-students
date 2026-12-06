import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import { Response, Request } from 'express';
import { M04WorkflowError } from '../application/m04-ports';
import { InvalidApplicationTransitionError } from '../domain/application-state';
import { InvalidInterviewActionError } from '../../interviews/domain/interview-rules';

@Catch(M04WorkflowError, InvalidApplicationTransitionError, InvalidInterviewActionError)
export class M04ExceptionFilter implements ExceptionFilter {
  catch(exception: M04WorkflowError | InvalidApplicationTransitionError | InvalidInterviewActionError, host: ArgumentsHost) {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();
    const code = exception instanceof M04WorkflowError ? exception.code : 'INVALID_STATE';
    const messages: Record<string, string> = {
      JOB_NOT_ACCEPTING_APPLICATIONS: 'Tin tuyển dụng đã đóng, hết hạn hoặc không còn đủ điều kiện nhận ứng tuyển.',
      QUOTA_EXCEEDED: 'Bạn đã có 5 hồ sơ đang được xử lý. Hãy hoàn tất hoặc rút hồ sơ trước khi ứng tuyển thêm.',
      DUPLICATE_APPLICATION: 'Bạn đã ứng tuyển tin này. Mỗi sinh viên chỉ được ứng tuyển một lần cho mỗi tin.',
      INVALID_STATE: 'Thao tác không phù hợp với trạng thái hiện tại. Vui lòng tải lại dữ liệu.',
      INVALID_INPUT: 'Thông tin chưa hợp lệ. Vui lòng kiểm tra các trường bắt buộc.',
      CONCURRENT_CHANGE: 'Dữ liệu vừa được xử lý ở một yêu cầu khác. Vui lòng tải lại.',
    };
    const status = code === 'NOT_FOUND' ? HttpStatus.NOT_FOUND
      : code === 'FORBIDDEN' || code === 'APPLICATION_LOCKED' ? HttpStatus.FORBIDDEN
      : code === 'INVALID_INPUT' ? HttpStatus.BAD_REQUEST
      : HttpStatus.CONFLICT;
    response.status(status).json({
      statusCode: status,
      message: code === 'APPLICATION_LOCKED'
        ? `Quyền ứng tuyển của bạn đang bị khóa${exception instanceof M04WorkflowError && exception.lockedUntil
          ? ` đến ${exception.lockedUntil.toISOString()}` : ''}.`
        : exception instanceof InvalidInterviewActionError ? exception.message : messages[code] ?? exception.message,
      error: exception.name,
      code,
      ...(exception instanceof M04WorkflowError && exception.lockedUntil
        ? { lockedUntil: exception.lockedUntil.toISOString() }
        : {}),
      timestamp: new Date().toISOString(), path: request.url,
      correlationId: request.headers['x-correlation-id'] || request.headers['x-request-id'] || request.id,
    });
  }
}
