import 'reflect-metadata';
import { PATH_METADATA, ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { RouteParamtypes } from '@nestjs/common/enums/route-paramtypes.enum';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { M04Controller } from './m04.controller';
import { InviteInterviewDto } from './m04.dto';

describe('Hợp đồng HTTP M04 sau khi đổi tên trường ERD', () => {
  it('tham số route khớp đường dẫn và CurrentUser dùng mã tài khoản', () => {
    for (const name of Object.getOwnPropertyNames(M04Controller.prototype)) {
      if (name === 'constructor') continue;
      const handler = M04Controller.prototype[name as keyof M04Controller];
      const route = Reflect.getMetadata(PATH_METADATA, handler) as string | undefined;
      if (!route) continue;
      const args = Reflect.getMetadata(ROUTE_ARGS_METADATA, M04Controller, name) as
        Record<string, { data?: string; factory?: unknown }>;
      for (const [key, arg] of Object.entries(args ?? {})) {
        if (key.startsWith(`${RouteParamtypes.PARAM}:`) && arg.data) {
          expect(route.split('/')).toContain(`:${arg.data}`);
        }
        if (arg.factory && arg.data) expect(arg.data).toBe('maTaiKhoan');
      }
    }
  });

  it('nhận thuộc tính tiếng Việt và từ chối tên tiếng Anh cũ', async () => {
    const input = {
      thoiGian: '2027-01-01T08:00:00Z', hinhThuc: 'ONLINE',
      diaDiemHoacLienKet: 'https://example.com/meeting', loiNhan: 'Mang theo CV',
    };
    const options = { whitelist: true, forbidNonWhitelisted: true };
    expect(await validate(plainToInstance(InviteInterviewDto, input), options)).toHaveLength(0);
    const errors = await validate(plainToInstance(InviteInterviewDto, { ...input, mode: 'ONLINE' }), options);
    expect(errors.some((error) => error.property === 'mode')).toBe(true);
  });
});
