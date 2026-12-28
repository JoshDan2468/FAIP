/**
 * Workspace data store for the FAIP prototype.
 *
 * Assets created in the session are persisted to localStorage alongside the
 * demonstration dataset. Clearly non-production: no backend, no validation
 * beyond what the forms already do.
 */

import {
  DEMO_ASSESSMENTS,
  DEMO_ASSETS,
  riskLevelFromScore,
  type AssessmentRecord,
  type PipelineAsset,
} from "./demo-data";

const ASSETS_KEY = "faip.mock.assets";
const ASSESSMENTS_KEY = "faip.mock.assessments";

function readJson<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(key, JSON.stringify(value));
}

export function getAssets(): PipelineAsset[] {
  return readJson(ASSETS_KEY, DEMO_ASSETS);
}

export function getAsset(id: string): PipelineAsset | undefined {
  return getAssets().find((a) => a.id === id);
}

export function addAsset(
  input: Omit<PipelineAsset, "id" | "riskLevel" | "lastAssessmentDate" | "lastAssessmentScore">,
): PipelineAsset {
  const assets = getAssets();
  const numeric = assets.filter((a) => /^PA-\d+$/.test(a.id)).map((a) => Number(a.id.slice(3)));
  const nextId = `PA-${String(Math.max(100, ...numeric) + 1)}`;
  const asset: PipelineAsset = {
    ...input,
    id: nextId,
    riskLevel: "Low",
    lastAssessmentDate: "Not recorded",
    lastAssessmentScore: 0,
  };
  writeJson(ASSETS_KEY, [asset, ...assets]);
  return asset;
}

export function getAssessments(): AssessmentRecord[] {
  return readJson(ASSESSMENTS_KEY, DEMO_ASSESSMENTS).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
}

export function getAssessmentsForAsset(assetId: string): AssessmentRecord[] {
  return getAssessments().filter((a) => a.assetId === assetId);
}

/** Records a quick "what-if" assessment from the Overview screen (demonstration model). */
export function recordQuickAssessment(input: {
  assetId: string;
  assetName: string;
  scenario: string;
  seabedTempC: number;
  hydrateMarginC: number;
  engineer: string;
}): AssessmentRecord {
  // Demonstration score: colder seabed and tighter margins raise the score.
  const marginPenalty = Math.max(0, 12 - input.hydrateMarginC) * 6;
  const tempPenalty = Math.max(0, 12 - input.seabedTempC) * 3;
  const score = Math.min(98, Math.round(18 + marginPenalty + tempPenalty));
  const record: AssessmentRecord = {
    id: `AS-${1042 + getAssessments().length - DEMO_ASSESSMENTS.length}`,
    assetId: input.assetId,
    assetName: input.assetName,
    createdAt: new Date().toISOString(),
    scenario: input.scenario,
    score,
    classification: riskLevelFromScore(score),
    engineer: input.engineer,
    note: "Quick assessment: demonstration scoring model, not for design use.",
  };
  const assessments = [record, ...getAssessments()];
  writeJson(ASSESSMENTS_KEY, assessments);

  // Reflect the assessment on the asset card.
  const assets = getAssets().map((a) =>
    a.id === input.assetId
      ? {
          ...a,
          lastAssessmentDate: new Date().toISOString().slice(0, 10),
          lastAssessmentScore: score,
          riskLevel: riskLevelFromScore(score),
        }
      : a,
  );
  writeJson(ASSETS_KEY, assets);
  return record;
}
