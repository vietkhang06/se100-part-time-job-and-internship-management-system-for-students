import Image from 'next/image';
import { BrandMark } from '@/components/ui/brand';
import type { CvDto } from '@campusjob/contracts';
import { isValidHttpUrl } from '@/lib/m02-validation';
import styles from './cv-paper.module.css';

type Props = {
  cv: CvDto;
  name?: string;
  email?: string;
  phone?: string | null;
  university?: string | null;
  major?: string | null;
  miniature?: boolean;
};

function month(value?: string | null) {
  return value?.replace(/^(\d{4})-(\d{2})$/, '$2/$1');
}

function period(item: { startDate?: string | null; endDate?: string | null; isCurrent?: boolean }) {
  return [month(item.startDate), item.isCurrent ? 'Hiện tại' : month(item.endDate)]
    .filter(Boolean).join(' – ');
}

function Entry({ title, dates, subtitle, description, url, miniature }: {
  title: string;
  dates?: string;
  subtitle?: string;
  description?: string | null;
  url?: string | null;
  miniature?: boolean;
}) {
  return (
    <div className={styles.entry}>
      <div className={styles.line}>
        <strong>{title}</strong>
        {dates && <span>{dates}</span>}
      </div>
      {subtitle && <p className={styles.subtitle}>{subtitle}</p>}
      {description && <p>{description}</p>}
      {url && isValidHttpUrl(url) && (miniature ? url :
        <a href={url} target="_blank" rel="noopener noreferrer">{url}</a>)}
    </div>
  );
}

export function CvPaper({ cv, name, email, phone, university, major, miniature }: Props) {
  const contacts = [email, phone].filter(Boolean);
  return (
    <div className={miniature ? styles.thumbnail : styles.document} aria-hidden={miniature}>
      <div className={styles.paper} id={miniature ? undefined : 'cv-printable-document'}>
        <div className={styles.identity}>
          <Image src="/cv-campus.png" width={632} height={130} alt="" unoptimized
            loading={miniature ? 'lazy' : 'eager'} className={styles.campus} />
          {name && <h1>{name}</h1>}
          <div className={styles.contact}>
            <h2>{cv.title}</h2>
            {contacts.length > 0 && <p>{contacts.join('  ·  ')}</p>}
            {university && <p>{university}</p>}
            {major && <p>{major}</p>}
          </div>
        </div>
        {cv.summary?.trim() && (
          <section><h3>Mục tiêu nghề nghiệp</h3><p>{cv.summary}</p></section>
        )}
        {cv.educations.length > 0 && (
          <section>
            <h3>Học vấn</h3>
            {cv.educations.map((item, index) => (
              <Entry key={item.id ?? index} title={item.school} dates={period(item)}
                subtitle={[item.major, item.degree, item.gpa && 'GPA ' + item.gpa].filter(Boolean).join(' · ')}
                description={item.description} />
            ))}
          </section>
        )}
        {cv.experiences.length > 0 && (
          <section>
            <h3>Kinh nghiệm</h3>
            {cv.experiences.map((item, index) => (
              <Entry key={item.id ?? index} title={item.position} dates={period(item)}
                subtitle={item.company} description={item.description} />
            ))}
          </section>
        )}
        {cv.projects.length > 0 && (
          <section>
            <h3>Dự án tiêu biểu</h3>
            {cv.projects.map((project, index) => (
              <Entry key={project.id ?? index} title={project.name} dates={period(project)}
                subtitle={project.role ? 'Vai trò: ' + project.role : undefined}
                description={project.description} url={project.url} miniature={miniature} />
            ))}
          </section>
        )}
        {cv.skills.length > 0 && (
          <section><h3>Kỹ năng chuyên môn</h3><p>{cv.skills.join('  ·  ')}</p></section>
        )}
        {!!cv.languages?.length && (
          <section>
            <h3>Ngoại ngữ</h3>
            {cv.languages.map((item, index) => (
              <p key={index}>{[item.language, item.proficiency].filter(Boolean).join(' · ')}</p>
            ))}
          </section>
        )}
        {cv.certifications.length > 0 && (
          <section>
            <h3>Chứng chỉ</h3>
            {cv.certifications.map((cert, index) => (
              <Entry key={cert.id ?? index} title={cert.name} dates={month(cert.issueDate)}
                subtitle={cert.issuer} url={cert.url} miniature={miniature} />
            ))}
          </section>
        )}
        <div className={styles.signature}>
          <span>Tạo bằng <BrandMark size={18} /><strong>Campus<span>Job</span></strong></span>
          <span>{[name, cv.title].filter(Boolean).join('  ·  ')}</span>
        </div>
      </div>
    </div>
  );
}
