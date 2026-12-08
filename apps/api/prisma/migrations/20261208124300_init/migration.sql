-- CreateEnum
CREATE TYPE "Role" AS ENUM ('ADMIN', 'EDITOR', 'VIEWER');

-- CreateEnum
CREATE TYPE "AttestationKind" AS ENUM ('EXAM', 'DIFF_CREDIT', 'COMPLEX_DIFF_CREDIT', 'COMPLEX_EXAM', 'MODULE_EXAM', 'CREDIT', 'CREDIT_GRADED', 'DEFENSE', 'OTHER');

-- CreateTable
CREATE TABLE "User" (
    "id" SERIAL NOT NULL,
    "login" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "role" "Role" NOT NULL DEFAULT 'EDITOR',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ElementType" (
    "id" SERIAL NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ElementType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ElementSubtype" (
    "id" SERIAL NOT NULL,
    "typeId" INTEGER NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "ElementSubtype_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StudyPlan" (
    "id" SERIAL NOT NULL,
    "specialty" TEXT NOT NULL,
    "academicYear" TEXT NOT NULL,
    "isArchived" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "StudyPlan_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlanElement" (
    "id" SERIAL NOT NULL,
    "planId" INTEGER NOT NULL,
    "parentId" INTEGER,
    "typeId" INTEGER,
    "subtypeId" INTEGER,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "totalHours" INTEGER NOT NULL DEFAULT 0,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PlanElement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SemesterHour" (
    "id" SERIAL NOT NULL,
    "elementId" INTEGER NOT NULL,
    "semester" INTEGER NOT NULL,
    "hours" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "SemesterHour_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AttestationForm" (
    "id" SERIAL NOT NULL,
    "elementId" INTEGER NOT NULL,
    "semester" INTEGER NOT NULL,
    "kind" "AttestationKind" NOT NULL,
    "raw" TEXT,

    CONSTRAINT "AttestationForm_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChangeLog" (
    "id" SERIAL NOT NULL,
    "userId" INTEGER,
    "planId" INTEGER,
    "entity" TEXT NOT NULL,
    "entityId" INTEGER,
    "action" TEXT NOT NULL,
    "details" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChangeLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UploadedFile" (
    "id" SERIAL NOT NULL,
    "planId" INTEGER NOT NULL,
    "fileName" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UploadedFile_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_login_key" ON "User"("login");

-- CreateIndex
CREATE INDEX "PlanElement_planId_parentId_idx" ON "PlanElement"("planId", "parentId");

-- CreateIndex
CREATE UNIQUE INDEX "PlanElement_planId_code_key" ON "PlanElement"("planId", "code");

-- CreateIndex
CREATE UNIQUE INDEX "SemesterHour_elementId_semester_key" ON "SemesterHour"("elementId", "semester");

-- CreateIndex
CREATE UNIQUE INDEX "AttestationForm_elementId_semester_key" ON "AttestationForm"("elementId", "semester");

-- CreateIndex
CREATE INDEX "ChangeLog_planId_createdAt_idx" ON "ChangeLog"("planId", "createdAt");

-- AddForeignKey
ALTER TABLE "ElementSubtype" ADD CONSTRAINT "ElementSubtype_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "ElementType"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanElement" ADD CONSTRAINT "PlanElement_planId_fkey" FOREIGN KEY ("planId") REFERENCES "StudyPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanElement" ADD CONSTRAINT "PlanElement_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "PlanElement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanElement" ADD CONSTRAINT "PlanElement_typeId_fkey" FOREIGN KEY ("typeId") REFERENCES "ElementType"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PlanElement" ADD CONSTRAINT "PlanElement_subtypeId_fkey" FOREIGN KEY ("subtypeId") REFERENCES "ElementSubtype"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SemesterHour" ADD CONSTRAINT "SemesterHour_elementId_fkey" FOREIGN KEY ("elementId") REFERENCES "PlanElement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AttestationForm" ADD CONSTRAINT "AttestationForm_elementId_fkey" FOREIGN KEY ("elementId") REFERENCES "PlanElement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChangeLog" ADD CONSTRAINT "ChangeLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChangeLog" ADD CONSTRAINT "ChangeLog_planId_fkey" FOREIGN KEY ("planId") REFERENCES "StudyPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UploadedFile" ADD CONSTRAINT "UploadedFile_planId_fkey" FOREIGN KEY ("planId") REFERENCES "StudyPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;
