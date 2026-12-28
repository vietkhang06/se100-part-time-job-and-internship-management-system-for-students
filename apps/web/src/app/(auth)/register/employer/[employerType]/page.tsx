import { notFound } from 'next/navigation';
import { EmployerType } from '@campusjob/contracts';
import { RegistrationForm } from '@/components/auth/registration-form';

const types: Record<string, EmployerType> = {
  individual: EmployerType.INDIVIDUAL,
  household: EmployerType.HOUSEHOLD_BUSINESS,
  'small-business': EmployerType.SMALL_BUSINESS,
  company: EmployerType.COMPANY,
};

export default async function EmployerRegistrationPage({ params }: { params: Promise<{ employerType: string }> }) {
  const { employerType } = await params;
  const selectedType = types[employerType];
  if (!selectedType) notFound();
  return <RegistrationForm portal="employer" employerType={selectedType} />;
}
