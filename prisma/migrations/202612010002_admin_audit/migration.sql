CREATE TABLE "AdminAudit" (
  "id" TEXT PRIMARY KEY,
  "orgId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "target" TEXT NOT NULL,
  "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX ON "AdminAudit" ("orgId", "at");
