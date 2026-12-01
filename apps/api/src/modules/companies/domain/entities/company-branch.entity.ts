import { CompanyBranchDto, PublicCompanyBranchDto } from '@campusjob/contracts';

export interface CompanyBranchProps {
  maChiNhanh: string;
  maDoanhNghiep: string;
  tenChiNhanh: string;
  diaChi: string;
  phuongXa?: string | null;
  quanHuyen?: string | null;
  thanhPho: string;
  quocGia?: string;
  soDienThoai?: string | null;
  email?: string | null;
  viDo?: number | null;
  kinhDo?: number | null;
  laTruSoChinh?: boolean;
  thoiDiemTao?: Date;
  thoiDiemCapNhat?: Date;
}

export class CompanyBranchEntity {
  private readonly _maChiNhanh: string;
  private readonly _maDoanhNghiep: string;
  private _tenChiNhanh: string;
  private _diaChi: string;
  private _phuongXa: string | null;
  private _quanHuyen: string | null;
  private _thanhPho: string;
  private _quocGia: string;
  private _soDienThoai: string | null;
  private _email: string | null;
  private _viDo: number | null;
  private _kinhDo: number | null;
  private _laTruSoChinh: boolean;
  private readonly _thoiDiemTao: Date;
  private _thoiDiemCapNhat: Date;

  constructor(props: CompanyBranchProps) {
    this._maChiNhanh = props.maChiNhanh;
    this._maDoanhNghiep = props.maDoanhNghiep;
    this._tenChiNhanh = props.tenChiNhanh;
    this._diaChi = props.diaChi;
    this._phuongXa = props.phuongXa ?? null;
    this._quanHuyen = props.quanHuyen ?? null;
    this._thanhPho = props.thanhPho;
    this._quocGia = props.quocGia ?? 'Vietnam';
    this._soDienThoai = props.soDienThoai ?? null;
    this._email = props.email ?? null;
    this._viDo = props.viDo ?? null;
    this._kinhDo = props.kinhDo ?? null;
    this._laTruSoChinh = props.laTruSoChinh ?? false;
    this._thoiDiemTao = props.thoiDiemTao ?? new Date();
    this._thoiDiemCapNhat = props.thoiDiemCapNhat ?? new Date();
  }

  get maChiNhanh(): string {
    return this._maChiNhanh;
  }

  get maDoanhNghiep(): string {
    return this._maDoanhNghiep;
  }

  get tenChiNhanh(): string {
    return this._tenChiNhanh;
  }

  get diaChi(): string {
    return this._diaChi;
  }

  get phuongXa(): string | null {
    return this._phuongXa;
  }

  get quanHuyen(): string | null {
    return this._quanHuyen;
  }

  get thanhPho(): string {
    return this._thanhPho;
  }

  get quocGia(): string {
    return this._quocGia;
  }

  get soDienThoai(): string | null {
    return this._soDienThoai;
  }

  get email(): string | null {
    return this._email;
  }

  get viDo(): number | null {
    return this._viDo;
  }

  get kinhDo(): number | null {
    return this._kinhDo;
  }

  get laTruSoChinh(): boolean {
    return this._laTruSoChinh;
  }

  get thoiDiemTao(): Date {
    return this._thoiDiemTao;
  }

  get thoiDiemCapNhat(): Date {
    return this._thoiDiemCapNhat;
  }

  update(data: {
    tenChiNhanh?: string;
    diaChi?: string;
    phuongXa?: string | null;
    quanHuyen?: string | null;
    thanhPho?: string;
    quocGia?: string;
    soDienThoai?: string | null;
    email?: string | null;
    viDo?: number | null;
    kinhDo?: number | null;
    laTruSoChinh?: boolean;
  }): void {
    if (data.tenChiNhanh !== undefined) this._tenChiNhanh = data.tenChiNhanh;
    if (data.diaChi !== undefined) this._diaChi = data.diaChi;
    if (data.phuongXa !== undefined) this._phuongXa = data.phuongXa;
    if (data.quanHuyen !== undefined) this._quanHuyen = data.quanHuyen;
    if (data.thanhPho !== undefined) this._thanhPho = data.thanhPho;
    if (data.quocGia !== undefined) this._quocGia = data.quocGia;
    if (data.soDienThoai !== undefined) this._soDienThoai = data.soDienThoai;
    if (data.email !== undefined) this._email = data.email;
    if (data.viDo !== undefined) this._viDo = data.viDo;
    if (data.kinhDo !== undefined) this._kinhDo = data.kinhDo;
    if (data.laTruSoChinh !== undefined) this._laTruSoChinh = data.laTruSoChinh;

    this._thoiDiemCapNhat = new Date();
  }

  toDto(): CompanyBranchDto {
    return {
      maChiNhanh: this._maChiNhanh,
      maDoanhNghiep: this._maDoanhNghiep,
      tenChiNhanh: this._tenChiNhanh,
      diaChi: this._diaChi,
      phuongXa: this._phuongXa,
      quanHuyen: this._quanHuyen,
      thanhPho: this._thanhPho,
      quocGia: this._quocGia,
      soDienThoai: this._soDienThoai,
      email: this._email,
      viDo: this._viDo,
      kinhDo: this._kinhDo,
      laTruSoChinh: this._laTruSoChinh,
      thoiDiemTao: this._thoiDiemTao.toISOString(),
      thoiDiemCapNhat: this._thoiDiemCapNhat.toISOString(),
    };
  }
  toPublicDto(): PublicCompanyBranchDto {
    return {
      maChiNhanh: this._maChiNhanh,
      maDoanhNghiep: this._maDoanhNghiep,
      tenChiNhanh: this._tenChiNhanh,
      diaChi: this._diaChi,
      phuongXa: this._phuongXa,
      quanHuyen: this._quanHuyen,
      thanhPho: this._thanhPho,
      quocGia: this._quocGia,
      soDienThoai: this._soDienThoai,
      laTruSoChinh: this._laTruSoChinh,
    };
  }
}
