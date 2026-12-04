// Exports the 10 approved base units from the Expo app's already-validated content pipeline
// (`src/content/index.ts`) into a plain JSON file the native Swift app bundles and seeds into
// SwiftData at launch (`CatalogSeeder.swift`). Run via `npm run export:native-catalog` whenever
// `src/content/**` changes — see native/ListeningRequired/README.md.
//
// Deliberately imports the already-zod-validated `units` array rather than re-parsing the raw
// JSON/TS content by hand, so the native seed can't drift from Expo's own validated invariants
// (exactly 10 lessons per unit, resolved track references, lane consistency, etc).
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { units, isPublishable } from '../src/content/index.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = path.join(
  root,
  'native/ListeningRequired/ListeningRequired/Resources/catalog.v1.json'
);

function exportTrack(track) {
  return {
    id: track.id,
    title: track.title,
    artist: track.artist,
    type: track.type,
    minLane: track.minLane,
    youngerListener: track.youngerListener,
    cleanVersionStatus: track.cleanVersionStatus,
    contentFlags: track.contentFlags,
    caregiverNote: track.caregiverNote ?? null,
    requiresCaregiverPreview: track.requiresCaregiverPreview,
  };
}

function exportLesson(lesson) {
  return {
    id: lesson.id,
    number: lesson.number,
    title: lesson.title,
    body: lesson.body,
    listenTrackIds: lesson.listen,
    notice: lesson.notice.text,
    talk: lesson.talk.text,
    activity: lesson.activity?.text ?? null,
    minLane: lesson.minLane,
    requiresCaregiverContext: lesson.requiresCaregiverContext,
    caregiverNote: lesson.caregiverNote ?? null,
    contentFlags: lesson.contentFlags,
  };
}

function exportUnit(unit) {
  return {
    id: unit.id,
    number: unit.number,
    displayName: unit.displayName,
    monogram: unit.monogram,
    whyItMatters: unit.whyItMatters,
    passedDownTrackId: unit.passedDown.trackId,
    passedDownBlurb: unit.passedDown.blurb,
    youngerListenerTrackIds: unit.youngerListener.trackIds,
    youngerListenerNote: unit.youngerListener.note,
    overviewSummary: unit.overview.summary,
    overviewClosing: unit.overview.closing,
    learnOutcomes: unit.learnOutcomes,
    estimatedMinutesPerLesson: unit.estimatedMinutesPerLesson,
    contentFlags: unit.contentFlags,
    finalProjectPrompt: unit.finalProject.prompt,
    finalProjectEarlyOptionIds: unit.finalProject.earlyOptions,
    finalProjectLaterOptionIds: unit.finalProject.laterOptions,
    finalProjectInfluencedCount: unit.finalProject.influencedCount,
    tracks: unit.tracks.map(exportTrack),
    lessons: unit.lessons.map(exportLesson),
  };
}

const approvedUnits = units.filter((unit) => isPublishable(unit.review, false));

if (approvedUnits.length !== 10) {
  throw new Error(
    `Expected exactly 10 approved base units, found ${approvedUnits.length}. ` +
      'Check src/content/index.ts review statuses before exporting.'
  );
}

const exported = approvedUnits.map(exportUnit);

await mkdir(path.dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(exported, null, 2)}\n`, 'utf8');

console.log(`Wrote ${exported.length} units to ${path.relative(root, outputPath)}`);
