import { redirect } from 'next/navigation';

/** Redirect legacy /candidate/saved route to canonical /candidate/saved-jobs. */
export default function LegacySavedJobsRedirectPage() {
  redirect('/candidate/saved-jobs');
}
