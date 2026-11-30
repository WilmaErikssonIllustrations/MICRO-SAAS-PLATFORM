-- AlterTable
ALTER TABLE "Page" ADD COLUMN     "oldSlugs" TEXT[] DEFAULT ARRAY[]::TEXT[];
