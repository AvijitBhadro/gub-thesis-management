BEGIN IMMEDIATE;

CREATE TABLE "ThesisSemesterOutcome" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "thesisId" TEXT NOT NULL,
    "academicPeriodId" TEXT NOT NULL,
    "stage" TEXT NOT NULL CHECK ("stage" IN ('A', 'B', 'C')),
    "outcome" TEXT NOT NULL CHECK ("outcome" IN ('PASSED', 'NOT_PASSED')),
    "supervisorId" TEXT NOT NULL,
    "supervisorName" TEXT NOT NULL CHECK (length(trim("supervisorName")) > 0),
    "recordedAt" DATETIME NOT NULL,
    "remarks" TEXT,
    CONSTRAINT "ThesisSemesterOutcome_thesisId_fkey" FOREIGN KEY ("thesisId") REFERENCES "ContinuingThesis" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ThesisSemesterOutcome_academicPeriodId_fkey" FOREIGN KEY ("academicPeriodId") REFERENCES "AcademicPeriod" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ThesisSemesterOutcome_supervisorId_fkey" FOREIGN KEY ("supervisorId") REFERENCES "Faculty" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ThesisSemesterOutcome_thesisId_academicPeriodId_key" ON "ThesisSemesterOutcome"("thesisId", "academicPeriodId");
CREATE INDEX "ThesisSemesterOutcome_thesisId_recordedAt_idx" ON "ThesisSemesterOutcome"("thesisId", "recordedAt");

COMMIT;
