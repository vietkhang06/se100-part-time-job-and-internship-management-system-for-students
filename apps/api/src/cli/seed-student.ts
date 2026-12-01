import 'dotenv/config';
import { PrismaClient, UserRole, UserStatus } from '@prisma/client';
import * as argon2 from 'argon2';

const prisma = new PrismaClient();

async function main() {
  const email = 'student@example.com';
  const password = 'Student@123';
  const matKhauBam = await argon2.hash(password, {
    type: argon2.argon2id,
  });

  // 1. Create or update the student user.
  let user = await prisma.user.findUnique({ where: { email } });

  if (!user) {
    user = await prisma.user.create({
      data: {
        email,
        hoTen: 'Nguyễn Văn Sinh Viên',
        soDienThoai: '0901234567',
        matKhauBam,
        vaiTro: UserRole.STUDENT,
        trangThai: UserStatus.ACTIVE,
        thoiDiemXacMinhEmail: new Date(),
      },
    });

    console.log(`Created user ${email} (ID: ${user.maTaiKhoan})`);
  } else {
    user = await prisma.user.update({
      where: { maTaiKhoan: user.maTaiKhoan },
      data: {
        matKhauBam,
        trangThai: UserStatus.ACTIVE,
        thoiDiemXacMinhEmail: new Date(),
      },
    });

    console.log(`Updated user ${email} credentials`);
  }

  // 2. Create or reuse the student profile.
  let profile = await prisma.studentProfile.findUnique({
    where: { maTaiKhoan: user.maTaiKhoan },
  });

  if (!profile) {
    profile = await prisma.studentProfile.create({
      data: {
        maTaiKhoan: user.maTaiKhoan,
        truong: 'Đại học Bách Khoa',
        chuyenNganh: 'Khoa học máy tính',
        namTotNghiep: 2026,
        gioiThieu: 'Sinh viên năm cuối ngành KHMT đam mê công nghệ',
      },
    });

    console.log(`Created student profile (ID: ${profile.maHoSo}) for ${email}`);
  } else {
    console.log(`Student profile already exists (ID: ${profile.maHoSo})`);
  }

  // 3. Seed normalized skills and link them to the student profile.
  // Skills are stored in Skill and StudentSkill, not directly on StudentProfile.
  const skillNames = ['TypeScript', 'NestJS', 'React', 'PostgreSQL'];

  for (const skillName of skillNames) {
    const name = skillName.trim();
    const tenChuanHoa = name.toLowerCase();

    const skill = await prisma.skill.upsert({
      where: { tenChuanHoa },
      update: {},
      create: {
        tenKyNang: name,
        tenChuanHoa,
      },
    });

    await prisma.studentSkill.upsert({
      where: {
        maHoSo_maKyNang: {
          maHoSo: profile.maHoSo,
          maKyNang: skill.maKyNang,
        },
      },
      update: {},
      create: {
        maHoSo: profile.maHoSo,
        maKyNang: skill.maKyNang,
      },
    });

    console.log(`Ensured skill "${name}" for profile ${profile.maHoSo}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
