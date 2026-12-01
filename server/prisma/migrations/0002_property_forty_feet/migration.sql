-- Plots facing a 40-ft road (imported from the old plots.is_forty_feet column).
ALTER TABLE "properties" ADD COLUMN "isFortyFeet" BOOLEAN NOT NULL DEFAULT false;
