import { m04Api } from './m04-api';
import { request } from './m05-request';

jest.mock('./m05-request', () => ({ request: jest.fn().mockResolvedValue({}) }));

describe('Hợp đồng ứng tuyển/phỏng vấn theo tên ERD', () => {
  beforeEach(() => jest.clearAllMocks());

  it('gửi đúng tên trường phỏng vấn mà DTO backend nhận', async () => {
    const input = {
      thoiGian: '2027-01-01T08:00:00Z', hinhThuc: 'ONLINE' as const,
      diaDiemHoacLienKet: 'https://example.com/meeting', loiNhan: 'Mang theo CV',
    };
    await m04Api.invite('phieu-1', input);
    expect(request).toHaveBeenCalledWith('/employer/applications/phieu-1/interviews', {
      method: 'POST', body: JSON.stringify(input),
    });
  });

  it('gửi mã CV, thư giới thiệu và kết quả bằng tên tiếng Việt', async () => {
    await m04Api.apply('tin-1', 'cv-1', 'Thư giới thiệu');
    expect(request).toHaveBeenLastCalledWith('/jobs/tin-1/apply', {
      method: 'POST', body: JSON.stringify({ maCV: 'cv-1', thuGioiThieu: 'Thư giới thiệu' }),
    });
    await m04Api.result('phongvan-1', 'REJECTED', 'Chưa phù hợp');
    expect(request).toHaveBeenLastCalledWith('/employer/interviews/phongvan-1/result', {
      method: 'PATCH', body: JSON.stringify({ ketQua: 'REJECTED', lyDo: 'Chưa phù hợp' }),
    });
  });
});
