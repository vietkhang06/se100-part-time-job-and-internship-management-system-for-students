ALTER TABLE "Review"
  ADD COLUMN "jobClarityRating" INTEGER,
  ADD COLUMN "communicationRating" INTEGER,
  ADD COLUMN "termsTransparencyRating" INTEGER,
  ADD COLUMN "interviewExperienceRating" INTEGER;

ALTER TABLE "Review"
  ADD CONSTRAINT "Review_jobClarityRating_check"
    CHECK ("jobClarityRating" IS NULL OR "jobClarityRating" BETWEEN 1 AND 5),
  ADD CONSTRAINT "Review_communicationRating_check"
    CHECK ("communicationRating" IS NULL OR "communicationRating" BETWEEN 1 AND 5),
  ADD CONSTRAINT "Review_termsTransparencyRating_check"
    CHECK ("termsTransparencyRating" IS NULL OR "termsTransparencyRating" BETWEEN 1 AND 5),
  ADD CONSTRAINT "Review_interviewExperienceRating_check"
    CHECK ("interviewExperienceRating" IS NULL OR "interviewExperienceRating" BETWEEN 1 AND 5);
