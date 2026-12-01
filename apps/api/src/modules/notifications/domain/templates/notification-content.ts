import { NotificationEventType } from '@campusjob/contracts';

export interface NotificationContent {
  tieuDe: string;
  noiDung: string;
  /** true → ngoài thông báo trong ứng dụng còn gửi email. */
  sendEmail: boolean;
}

type Payload = Record<string, unknown>;

function str(duLieu: Payload, key: string, fallback: string): string {
  const v = duLieu[key];
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : fallback;
}

function withReason(base: string, duLieu: Payload): string {
  const lyDo = duLieu['lyDo'];
  return typeof lyDo === 'string' && lyDo.trim() !== ''
    ? `${base} Lý do: ${lyDo.trim()}`
    : base;
}

/**
 * Nội dung hiển thị cho từng loại sự kiện (C-20 DRAFT).
 * Payload là dữ liệu tối thiểu do module phát sinh sự kiện cung cấp; thiếu trường thì dùng giá trị mặc định.
 */
export function buildNotificationContent(
  loaiSuKien: NotificationEventType,
  duLieu: Payload,
): NotificationContent {
  const job = str(duLieu, 'tieuDeTin', 'tin tuyển dụng');
  const company = str(duLieu, 'tenDoanhNghiep', 'doanh nghiệp');

  switch (loaiSuKien) {
    case NotificationEventType.JOB_SUBMITTED_FOR_REVIEW:
      return {
        tieuDe: 'Có tin tuyển dụng chờ kiểm duyệt',
        noiDung: `Tin "${job}" của ${company} đang chờ kiểm duyệt.`,
        sendEmail: false,
      };
    case NotificationEventType.JOB_APPROVED:
      return {
        tieuDe: 'Tin tuyển dụng đã được duyệt',
        noiDung: `Tin "${job}" đã được duyệt và hiển thị công khai.`,
        sendEmail: true,
      };
    case NotificationEventType.JOB_REJECTED:
      return {
        tieuDe: 'Tin tuyển dụng bị từ chối',
        noiDung: withReason(`Tin "${job}" không được duyệt.`, duLieu),
        sendEmail: true,
      };
    case NotificationEventType.JOB_HIDDEN:
      return {
        tieuDe: 'Tin tuyển dụng đã bị ẩn',
        noiDung: withReason(`Tin "${job}" đã bị ẩn khỏi danh sách công khai.`, duLieu),
        sendEmail: true,
      };
    case NotificationEventType.COMPANY_VERIFICATION_RESULT:
      return {
        tieuDe: 'Kết quả xác minh doanh nghiệp',
        noiDung: withReason(
          `Hồ sơ doanh nghiệp ${company} có kết quả: ${str(duLieu, 'result', 'đã được xử lý')}.`,
          duLieu,
        ),
        sendEmail: true,
      };
    case NotificationEventType.APPLICATION_SUBMITTED:
      return {
        tieuDe: 'Có hồ sơ ứng tuyển mới',
        noiDung: `${str(duLieu, 'studentName', 'Một sinh viên')} vừa ứng tuyển vào "${job}".`,
        sendEmail: false,
      };
    case NotificationEventType.APPLICATION_STATUS_CHANGED:
      return {
        tieuDe: 'Hồ sơ ứng tuyển có cập nhật',
        noiDung: `Hồ sơ ứng tuyển "${job}" chuyển sang trạng thái: ${str(duLieu, 'status', 'mới')}.`,
        sendEmail: true,
      };
    case NotificationEventType.INTERVIEW_INVITED:
      return {
        tieuDe: 'Bạn có lời mời phỏng vấn',
        noiDung: `${company} mời bạn phỏng vấn cho "${job}"${
          typeof duLieu['thoiGian'] === 'string' ? ` vào ${duLieu['thoiGian']}` : ''
        }.`,
        sendEmail: true,
      };
    case NotificationEventType.INTERVIEW_CONFIRMED:
      return {
        tieuDe: 'Ứng viên đã xác nhận lịch phỏng vấn',
        noiDung: `Ứng viên đã xác nhận lịch phỏng vấn cho "${job}".`,
        sendEmail: false,
      };
    case NotificationEventType.INTERVIEW_RESCHEDULE_REQUESTED:
      return {
        tieuDe: 'Ứng viên đề nghị đổi lịch phỏng vấn',
        noiDung: withReason(`Ứng viên đề nghị đổi lịch phỏng vấn cho "${job}".`, duLieu),
        sendEmail: true,
      };
    case NotificationEventType.INTERVIEW_RESCHEDULE_RESOLVED:
      return {
        tieuDe: 'Đề nghị đổi lịch phỏng vấn đã được phản hồi',
        noiDung: `Doanh nghiệp đã phản hồi đề nghị đổi lịch phỏng vấn cho "${job}": ${str(
          duLieu,
          'result',
          'đã xử lý',
        )}.`,
        sendEmail: true,
      };
    case NotificationEventType.INTERVIEW_RESULT_RECORDED:
      return {
        tieuDe: 'Kết quả tuyển dụng đã được cập nhật',
        noiDung: withReason(
          `Kết quả cho hồ sơ ứng tuyển "${job}": ${str(duLieu, 'result', 'đã xử lý')}.`,
          duLieu,
        ),
        sendEmail: true,
      };
    case NotificationEventType.REPORT_RECEIVED:
      return {
        tieuDe: 'Đã nhận báo cáo vi phạm',
        noiDung: 'Báo cáo của bạn đã được ghi nhận và đang chờ thẩm tra.',
        sendEmail: false,
      };
    case NotificationEventType.REPORT_RESOLVED:
      return {
        tieuDe: 'Báo cáo vi phạm đã được xử lý',
        noiDung: withReason('Báo cáo của bạn đã được xử lý xong.', duLieu),
        sendEmail: true,
      };
    case NotificationEventType.SANCTION_APPLIED:
      return {
        tieuDe: 'Tài khoản bị áp dụng chế tài',
        noiDung: withReason(
          `Biện pháp áp dụng: ${str(duLieu, 'sanctionType', 'chế tài')}.`,
          duLieu,
        ),
        sendEmail: true,
      };
    default: {
      const _exhaustive: never = loaiSuKien;
      return _exhaustive;
    }
  }
}
