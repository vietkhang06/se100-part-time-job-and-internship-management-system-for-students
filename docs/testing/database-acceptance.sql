BEGIN READ ONLY;

SELECT current_database() AS database, version() AS postgres_version;
SELECT count(*) AS application_tables FROM information_schema.tables
WHERE table_schema = 'public' AND table_type = 'BASE TABLE' AND table_name <> '_prisma_migrations';
SELECT migration_name, finished_at IS NOT NULL AS finished, rolled_back_at IS NULL AS not_rolled_back
FROM "_prisma_migrations" ORDER BY migration_name;

SELECT table_name, column_name, data_type, is_nullable, column_default
FROM information_schema.columns WHERE table_schema = 'public' AND table_name IN
('Application', 'Interview', 'InterviewChangeRequest', 'ApplicationStatusHistory', 'AuditLog', 'ViolationEvidence')
ORDER BY table_name, ordinal_position;

SELECT tablename, indexname, indexdef FROM pg_indexes WHERE schemaname = 'public' AND tablename IN
('Application', 'Cv', 'InterviewChangeRequest', 'JobPosting', 'CompanyBranch', 'AuditLog')
ORDER BY tablename, indexname;

SELECT conrelid::regclass AS table_name, conname, contype, pg_get_constraintdef(oid) AS definition
FROM pg_constraint WHERE connamespace = 'public'::regnamespace AND conrelid IN
('"Application"'::regclass, '"Interview"'::regclass, '"JobPosting"'::regclass,
 '"ViolationEvidence"'::regclass, '"Sanction"'::regclass, '"Review"'::regclass)
ORDER BY 1, 2;

SELECT status, count(*) FROM "Application" GROUP BY status ORDER BY status;
SELECT count(*) AS applications,
  count(*) FILTER (WHERE EXISTS (SELECT 1 FROM "Interview" i WHERE i."applicationId" = a.id
    AND i."createdAt" < TIMESTAMP '2026-12-01')) AS interviewed_applications,
  count(*) FILTER (WHERE EXISTS (SELECT 1 FROM "ApplicationStatusHistory" h WHERE h."applicationId" = a.id
    AND h."toStatus" = 'ACCEPTED' AND h."createdAt" < TIMESTAMP '2026-12-01')) AS hired_applications
FROM "Application" a WHERE a."createdAt" >= TIMESTAMP '2026-11-01' AND a."createdAt" < TIMESTAMP '2026-12-01';

SELECT count(*) AS orphaned_application_ids FROM "Application" a
LEFT JOIN "User" u ON u.id = a."studentId"
LEFT JOIN "JobPosting" j ON j.id = a."jobId"
LEFT JOIN "Cv" c ON c.id = a."cvId"
WHERE u.id IS NULL OR j.id IS NULL OR c.id IS NULL;

SELECT count(*) AS unpublished_m04_events FROM "M04EventOutbox" WHERE "publishedAt" IS NULL;
COMMIT;
