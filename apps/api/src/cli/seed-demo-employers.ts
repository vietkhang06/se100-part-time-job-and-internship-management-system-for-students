import 'dotenv/config';
import {
  CompanyMemberRole,
  CompanyMemberStatus,
  CompanyVerificationStatus,
  JobStatus,
  JobType,
  PrismaClient,
  UserRole,
  UserStatus,
} from '@prisma/client';
import * as argon2 from 'argon2';

/**
 * Seeds repeatable local demo data. This command intentionally refuses to run
 * unless the developer opts in and DATABASE_URL points at localhost/campusjob.
 * It only upserts known demo records; it never truncates or deletes data.
 */

const prisma = new PrismaClient();
const DEMO_PASSWORD = 'CampusJobDemo!2026';
const EPOCH = new Date('2026-12-01T00:00:00.000Z');

type SeedCompany = {
  id: string;
  ownerId: string;
  branchIds: [string, string];
  email: string;
  name: string;
  legalName: string;
  taxId: string;
  website: string;
  industry: string;
  companySize: string;
  description: string;
  phone: string;
  representativeName: string;
  branches: [
    { name: string; address: string; ward: string; district: string; city: string; latitude: number; longitude: number },
    { name: string; address: string; ward: string; district: string; city: string; latitude: number; longitude: number },
  ];
};

const companies: SeedCompany[] = [
  {
    id: '7d000000-0000-4000-8000-000000000001',
    ownerId: '7d000000-0000-4000-8000-000000000011',
    branchIds: ['7d000000-0000-4000-8000-000000000101', '7d000000-0000-4000-8000-000000000102'],
    email: 'hr001@campusjob.example.test',
    name: 'ByteBridge Software',
    legalName: 'Công ty TNHH Công nghệ ByteBridge',
    taxId: 'CJ-DEMO-0001',
    website: 'https://bytebridge.example.test',
    industry: 'Công nghệ thông tin / Phát triển phần mềm',
    companySize: '51-200 nhân viên',
    description: 'Doanh nghiệp phần mềm phát triển sản phẩm số và nền tảng dữ liệu. Nhóm tuyển dụng tạo cơ hội thực tập có người hướng dẫn, đầu việc rõ ràng và phản hồi theo từng vòng.',
    phone: '0900001001',
    representativeName: 'Nguyễn Hoàng Minh',
    branches: [
      { name: 'Văn phòng TP. Hồ Chí Minh', address: 'Tầng 8, Tòa nhà Sông Đà, 14B Kỳ Đồng', ward: 'Phường 9', district: 'Quận 3', city: 'TP. Hồ Chí Minh', latitude: 10.7868, longitude: 106.6834 },
      { name: 'Văn phòng Hà Nội', address: 'Tầng 6, Tòa nhà Discovery, 302 Cầu Giấy', ward: 'Dịch Vọng', district: 'Cầu Giấy', city: 'Hà Nội', latitude: 21.0362, longitude: 105.7906 },
    ],
  },
  {
    id: '7d000000-0000-4000-8000-000000000002',
    ownerId: '7d000000-0000-4000-8000-000000000012',
    branchIds: ['7d000000-0000-4000-8000-000000000201', '7d000000-0000-4000-8000-000000000202'],
    email: 'talent@novapay.example.test',
    name: 'NovaPay',
    legalName: 'Công ty Cổ phần Công nghệ Tài chính NovaPay',
    taxId: 'CJ-DEMO-0002',
    website: 'https://novapay.example.test',
    industry: 'Công nghệ tài chính / Thanh toán số',
    companySize: '201-500 nhân viên',
    description: 'NovaPay xây dựng sản phẩm thanh toán số cho người dùng và doanh nghiệp. Các vị trí demo mô tả yêu cầu, lịch làm việc và mức hỗ trợ minh bạch.',
    phone: '0900002002',
    representativeName: 'Trần Ngọc Anh',
    branches: [
      { name: 'Trụ sở TP. Hồ Chí Minh', address: '123 Nguyễn Huệ', ward: 'Bến Nghé', district: 'Quận 1', city: 'TP. Hồ Chí Minh', latitude: 10.7731, longitude: 106.7030 },
      { name: 'Văn phòng Đà Nẵng', address: '36 Bạch Đằng', ward: 'Thạch Thang', district: 'Hải Châu', city: 'Đà Nẵng', latitude: 16.0755, longitude: 108.2238 },
    ],
  },
];

const jobSeeds = [
  { company: 0, branch: 0, title: 'Frontend Developer Intern', type: JobType.INTERNSHIP, status: JobStatus.OPEN, industry: 'Công nghệ thông tin', quantity: 2, salary: '4.000.000 - 6.000.000 VND/tháng', salaryMin: 4000000, salaryMax: 6000000, deadline: '2027-03-31', skills: ['React', 'TypeScript', 'HTML', 'CSS'], preferredSkills: ['Next.js', 'Figma'], schedule: 'Thứ 2 - Thứ 6, linh hoạt 3 ngày tại văn phòng', benefits: 'Mentor 1:1, phụ cấp ăn trưa, xác nhận thực tập', views: 128, saves: 23 },
  { company: 0, branch: 0, title: 'Backend Developer Intern', type: JobType.INTERNSHIP, status: JobStatus.OPEN, industry: 'Công nghệ thông tin', quantity: 2, salary: '4.500.000 - 7.000.000 VND/tháng', salaryMin: 4500000, salaryMax: 7000000, deadline: '2027-04-15', skills: ['Node.js', 'TypeScript', 'PostgreSQL'], preferredSkills: ['NestJS', 'Docker'], schedule: 'Toàn thời gian, tối thiểu 4 ngày/tuần', benefits: 'Code review, mentor kỹ thuật, thiết bị làm việc', views: 96, saves: 17 },
  { company: 0, branch: 1, title: 'Business Analyst Intern', type: JobType.INTERNSHIP, status: JobStatus.PAUSED, industry: 'Công nghệ thông tin', quantity: 1, salary: '3.500.000 - 5.000.000 VND/tháng', salaryMin: 3500000, salaryMax: 5000000, deadline: '2027-02-28', skills: ['Phân tích yêu cầu', 'SQL', 'Viết tài liệu'], preferredSkills: ['Jira', 'UML'], schedule: 'Thứ 2 - Thứ 6, 09:00 - 17:00', benefits: 'Đào tạo nghiệp vụ, tham gia dự án thật', views: 74, saves: 12 },
  { company: 0, branch: 0, title: 'QA Tester Intern', type: JobType.INTERNSHIP, status: JobStatus.PENDING_APPROVAL, industry: 'Công nghệ thông tin', quantity: 1, salary: '3.000.000 - 4.500.000 VND/tháng', salaryMin: 3000000, salaryMax: 4500000, deadline: '2027-05-01', skills: ['Test case', 'Kiểm thử phần mềm'], preferredSkills: ['Postman', 'Playwright'], schedule: 'Bán thời gian, tối thiểu 24 giờ/tuần', benefits: 'Được hướng dẫn kiểm thử API và tự động hóa', views: 0, saves: 0 },
  { company: 0, branch: 1, title: 'Junior QA Engineer', type: JobType.FULL_TIME, status: JobStatus.CLOSED, industry: 'Công nghệ thông tin', quantity: 1, salary: '10.000.000 - 14.000.000 VND/tháng', salaryMin: 10000000, salaryMax: 14000000, deadline: '2026-12-20', skills: ['Manual Testing', 'SQL', 'API Testing'], preferredSkills: ['Selenium'], schedule: 'Thứ 2 - Thứ 6', benefits: 'Bảo hiểm theo quy định, ngân sách học tập', views: 211, saves: 31 },
  { company: 1, branch: 0, title: 'Data Analyst Intern', type: JobType.INTERNSHIP, status: JobStatus.OPEN, industry: 'Công nghệ tài chính', quantity: 2, salary: '5.000.000 - 7.000.000 VND/tháng', salaryMin: 5000000, salaryMax: 7000000, deadline: '2027-04-30', skills: ['SQL', 'Excel', 'Phân tích dữ liệu'], preferredSkills: ['Python', 'Power BI'], schedule: 'Tối thiểu 4 ngày/tuần, giờ hành chính', benefits: 'Mentor dữ liệu, phụ cấp gửi xe, chứng nhận thực tập', views: 142, saves: 28 },
  { company: 1, branch: 0, title: 'Product Operations Part-time', type: JobType.PART_TIME, status: JobStatus.OPEN, industry: 'Công nghệ tài chính', quantity: 3, salary: '35.000 - 50.000 VND/giờ', salaryMin: 35000, salaryMax: 50000, deadline: '2027-03-15', skills: ['Excel', 'Giao tiếp', 'Vận hành'], preferredSkills: ['SQL', 'Zendesk'], schedule: '20 giờ/tuần, có ca tối và cuối tuần', benefits: 'Lịch làm linh hoạt, đào tạo quy trình sản phẩm', views: 88, saves: 16 },
  { company: 1, branch: 1, title: 'Mobile App Developer Intern', type: JobType.INTERNSHIP, status: JobStatus.PAUSED, industry: 'Công nghệ tài chính', quantity: 1, salary: '4.000.000 - 6.000.000 VND/tháng', salaryMin: 4000000, salaryMax: 6000000, deadline: '2027-03-10', skills: ['Flutter', 'Dart', 'REST API'], preferredSkills: ['Firebase', 'Git'], schedule: 'Thứ 2 - Thứ 6, linh hoạt lịch học', benefits: 'Thiết bị test, mentor mobile, review portfolio', views: 63, saves: 9 },
  { company: 1, branch: 0, title: 'Customer Support Part-time', type: JobType.PART_TIME, status: JobStatus.PENDING_APPROVAL, industry: 'Công nghệ tài chính', quantity: 4, salary: '30.000 - 45.000 VND/giờ', salaryMin: 30000, salaryMax: 45000, deadline: '2027-05-15', skills: ['Chăm sóc khách hàng', 'Giao tiếp'], preferredSkills: ['Tiếng Anh', 'Thanh toán điện tử'], schedule: 'Ca 4 giờ, đăng ký lịch theo tuần', benefits: 'Đào tạo nghiệp vụ, phụ cấp ca tối', views: 0, saves: 0 },
  { company: 1, branch: 1, title: 'Risk Operations Associate', type: JobType.FULL_TIME, status: JobStatus.CLOSED, industry: 'Công nghệ tài chính', quantity: 1, salary: '12.000.000 - 16.000.000 VND/tháng', salaryMin: 12000000, salaryMax: 16000000, deadline: '2026-12-18', skills: ['Phân tích rủi ro', 'Excel', 'SQL'], preferredSkills: ['Fraud Detection'], schedule: 'Thứ 2 - Thứ 6', benefits: 'Bảo hiểm sức khỏe, thưởng theo hiệu quả', views: 179, saves: 20 },
];

function assertSafeTarget(): void {
  const rawUrl = process.env.DATABASE_URL;
  if (!rawUrl) throw new Error('DATABASE_URL is missing. Load the local .env first.');
  if (process.env.NODE_ENV !== 'development') {
    throw new Error(`Refusing to seed: NODE_ENV must be development (got ${process.env.NODE_ENV ?? 'unset'}).`);
  }
  if (process.env.CAMPUSJOB_DEMO_SEED !== 'YES') {
    throw new Error('Set CAMPUSJOB_DEMO_SEED=YES to explicitly allow this local demo seed.');
  }

  const url = new URL(rawUrl);
  const databaseName = decodeURIComponent(url.pathname.replace(/^\//, '').split('/')[0] ?? '');
  const host = url.hostname.toLowerCase();
  if (!['localhost', '127.0.0.1', '::1'].includes(host) || databaseName !== 'campusjob') {
    throw new Error(`Refusing to seed ${host}/${databaseName}; only localhost database "campusjob" is allowed.`);
  }
}

async function main(): Promise<void> {
  assertSafeTarget();
  const passwordHash = await argon2.hash(DEMO_PASSWORD, { type: argon2.argon2id });
  const seededCompanyIds: string[] = [];

  for (const company of companies) {
    const user = await prisma.user.upsert({
      where: { email: company.email },
      update: {
        fullName: company.representativeName,
        phone: company.phone,
        passwordHash,
        role: UserRole.EMPLOYER,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: EPOCH,
      },
      create: {
        id: company.ownerId,
        email: company.email,
        fullName: company.representativeName,
        phone: company.phone,
        passwordHash,
        role: UserRole.EMPLOYER,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: EPOCH,
        createdAt: EPOCH,
      },
    });

    const savedCompany = await prisma.company.upsert({
      where: { taxId: company.taxId },
      update: {
        name: company.name,
        legalName: company.legalName,
        website: company.website,
        industry: company.industry,
        companySize: company.companySize,
        description: company.description,
        email: company.email,
        phone: company.phone,
        address: company.branches[0].address,
        representativeName: company.representativeName,
        verificationStatus: CompanyVerificationStatus.VERIFIED,
      },
      create: {
        id: company.id,
        name: company.name,
        legalName: company.legalName,
        taxId: company.taxId,
        website: company.website,
        industry: company.industry,
        companySize: company.companySize,
        description: company.description,
        email: company.email,
        phone: company.phone,
        address: company.branches[0].address,
        representativeName: company.representativeName,
        verificationStatus: CompanyVerificationStatus.VERIFIED,
        createdAt: EPOCH,
      },
    });
    seededCompanyIds.push(savedCompany.id);

    await prisma.companyMember.upsert({
      where: { companyId_userId: { companyId: savedCompany.id, userId: user.id } },
      update: { role: CompanyMemberRole.OWNER, status: CompanyMemberStatus.ACTIVE },
      create: { companyId: savedCompany.id, userId: user.id, role: CompanyMemberRole.OWNER, status: CompanyMemberStatus.ACTIVE, joinedAt: EPOCH, createdAt: EPOCH },
    });

    for (const [index, branch] of company.branches.entries()) {
      await prisma.companyBranch.upsert({
        where: { id: company.branchIds[index] },
        update: {
          companyId: savedCompany.id,
          branchName: branch.name,
          addressLine: branch.address,
          ward: branch.ward,
          district: branch.district,
          city: branch.city,
          country: 'Vietnam',
          phone: company.phone,
          email: company.email,
          latitude: branch.latitude,
          longitude: branch.longitude,
          isHeadquarter: index === 0,
        },
        create: {
          id: company.branchIds[index],
          companyId: savedCompany.id,
          branchName: branch.name,
          addressLine: branch.address,
          ward: branch.ward,
          district: branch.district,
          city: branch.city,
          country: 'Vietnam',
          phone: company.phone,
          email: company.email,
          latitude: branch.latitude,
          longitude: branch.longitude,
          isHeadquarter: index === 0,
          createdAt: EPOCH,
        },
      });
    }
  }

  for (const [index, job] of jobSeeds.entries()) {
    const company = companies[job.company];
    const companyId = seededCompanyIds[job.company];
    const id = `7d000000-0000-4000-8000-${String(300 + index).padStart(12, '0')}`;
    const jobData = {
      companyId,
      branchId: company.branchIds[job.branch],
      title: job.title,
      description: `${job.title} tại ${companies[job.company].name}. Bạn sẽ làm việc cùng nhóm chuyên môn, nhận mục tiêu và phản hồi rõ ràng.\n\nCông việc chính:\n- Tham gia đầu việc thực tế theo kế hoạch của nhóm.\n- Cập nhật tiến độ và phối hợp với người hướng dẫn.\n- Tuân thủ quy trình bảo mật và chất lượng của doanh nghiệp.\n\nYêu cầu:\n- Đang học hoặc đã tốt nghiệp chuyên ngành phù hợp.\n- Có các kỹ năng nền tảng được liệt kê; sẵn sàng học hỏi và trao đổi chủ động.\n- Có thể sắp xếp thời gian theo lịch làm việc của vị trí.`,
      industry: job.industry,
      type: job.type,
      skills: job.skills,
      preferredSkills: job.preferredSkills,
      quantity: job.quantity,
      salary: job.salary,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      schedule: job.schedule,
      benefits: job.benefits,
      deadline: new Date(`${job.deadline}T16:59:59.000Z`),
      status: job.status,
      viewCount: job.views,
      hiddenByModeration: false,
      updatedAt: EPOCH,
    };
    await prisma.jobPosting.upsert({
      where: { id },
      update: jobData,
      create: { id, ...jobData, createdAt: EPOCH },
    });

    // Stable synthetic engagement rows make saved/view counters useful in demos.
    // studentId is intentionally an opaque identifier in the current schema.
    await prisma.savedJob.createMany({
      skipDuplicates: true,
      data: Array.from({ length: job.saves }, (_, savedIndex) => {
        const day = (savedIndex % 20) + 1;
        return {
          studentId: `demo-student-${String(savedIndex + 1).padStart(3, '0')}`,
          jobId: id,
          createdAt: new Date(`2026-12-${String(day).padStart(2, '0')}T10:00:00.000Z`),
        };
      }),
    });
    await prisma.jobViewLog.createMany({
      skipDuplicates: true,
      data: Array.from({ length: job.views }, (_, viewIndex) => {
        const viewDate = `2026-12-${String((viewIndex % 28) + 1).padStart(2, '0')}`;
        return {
          jobId: id,
          viewerKey: `demo-viewer-${String(viewIndex + 1).padStart(4, '0')}`,
          viewDate,
          createdAt: new Date(`${viewDate}T10:00:00.000Z`),
        };
      }),
    });
  }

  console.log('Demo seed complete: 2 employer accounts, 2 companies, 4 branches, 10 jobs, and stable engagement samples.');
  console.log(`Demo login password: ${DEMO_PASSWORD}`);
  for (const company of companies) console.log(`- ${company.email} (${company.name})`);
  console.log('Statuses: OPEN, PAUSED, PENDING_APPROVAL, and CLOSED. Running this command again updates these records without deleting other data.');
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => prisma.$disconnect());
