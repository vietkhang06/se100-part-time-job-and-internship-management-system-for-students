import { NotificationDto } from '@campusjob/contracts';
import { NotificationEntity } from '../../domain/entities/notification.entity';

export function toNotificationDto(entity: NotificationEntity): NotificationDto {
  return {
    maThongBao: entity.maThongBao,
    loaiSuKien: entity.loaiSuKien,
    tieuDe: entity.tieuDe,
    noiDung: entity.noiDung,
    duLieu: entity.duLieu,
    daDoc: entity.daDoc(),
    thoiDiemDoc: entity.thoiDiemDoc ? entity.thoiDiemDoc.toISOString() : null,
    thoiDiemTao: entity.thoiDiemTao.toISOString(),
  };
}
