BEGIN IMMEDIATE;

CREATE TABLE "ThesisConversation" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "thesisId" TEXT NOT NULL,
    "academicPeriodId" TEXT NOT NULL,
    CONSTRAINT "ThesisConversation_thesisId_fkey" FOREIGN KEY ("thesisId") REFERENCES "ContinuingThesis" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ThesisConversation_academicPeriodId_fkey" FOREIGN KEY ("academicPeriodId") REFERENCES "AcademicPeriod" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "ThesisMessage" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "conversationId" TEXT NOT NULL,
    "senderId" TEXT NOT NULL,
    "senderName" TEXT NOT NULL CHECK (length(trim("senderName")) > 0),
    "body" TEXT NOT NULL CHECK (length(trim("body")) BETWEEN 1 AND 2000),
    "sentAt" DATETIME NOT NULL,
    CONSTRAINT "ThesisMessage_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "ThesisConversation" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ThesisMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "ThesisMessageAudience" (
    "messageId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    PRIMARY KEY ("messageId", "userId"),
    CONSTRAINT "ThesisMessageAudience_messageId_fkey" FOREIGN KEY ("messageId") REFERENCES "ThesisMessage" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "ThesisMessageAudience_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "ThesisConversation_thesisId_academicPeriodId_key" ON "ThesisConversation"("thesisId", "academicPeriodId");
CREATE INDEX "ThesisMessage_conversationId_sentAt_id_idx" ON "ThesisMessage"("conversationId", "sentAt", "id");
CREATE INDEX "ThesisMessageAudience_userId_messageId_idx" ON "ThesisMessageAudience"("userId", "messageId");

COMMIT;
