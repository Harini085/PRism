import { ApiError } from "./githubService.js";
import { setTimeout as delay } from "node:timers/promises";

const transient = new Set([502, 503, 504]);

async function waitForAnalyzer(endpoint, deadline) {
  let backoff = 1000;

  while (Date.now() < deadline) {
    let health;

    try {
      health = await fetch(`${endpoint}/health`, {
        signal: AbortSignal.timeout(
          Math.max(1, Math.min(25000, deadline - Date.now()))
        )
      });
    } catch {
      // Allow time for the Render service to wake up.
    }

    if (health) {
      if (health.ok) {
        const payload = await health.json().catch(() => null);

        if (payload?.status === "ok") {
          return;
        }
      } else {
        await health.body?.cancel().catch(() => {});

        if (!transient.has(health.status)) {
          throw new ApiError(
            502,
            `Analyzer health check returned HTTP ${health.status}. Check ANALYZER_URL and Render logs.`
          );
        }
      }
    }

    const remaining = deadline - Date.now();

    if (remaining <= 0) {
      break;
    }

    await delay(Math.min(backoff, remaining));

    backoff = Math.min(backoff * 2, 5000);
  }

  throw new ApiError(
    503,
    "The analyzer is still starting or temporarily unavailable. Wait a moment and try again."
  );
}

export async function analyzeFiles(pr) {
  const endpoint = (
    process.env.ANALYZER_URL || "http://localhost:8000"
  ).replace(/\/$/, "");

  // Total request budget: 120 seconds.
  const deadline = Date.now() + 120000;

  // Wait for FastAPI before submitting the analysis.
  await waitForAnalyzer(endpoint, deadline - 35000);

  let response;

  try {
    response = await fetch(`${endpoint}/analyze`, {
      method: "POST",

      headers: {
        "Content-Type": "application/json",
        "X-Analyzer-Key": process.env.ANALYZER_API_KEY || ""
      },

      body: JSON.stringify({
        analysisMode: pr.analysisMode || "pr",
        files: pr.files,
        branchFileCount: pr.branchFileCount,
        branchEligibleFiles: pr.branchEligibleFiles,
        branchExcludedFiles: pr.branchExcludedFiles,
        additions: pr.additions,
        deletions: pr.deletions,
        changedFiles: pr.changedFiles,
        testFilesChanged: pr.testFilesChanged,
        metadataComplete: pr.metadataComplete
      }),

      signal: AbortSignal.timeout(
        Math.max(1, deadline - Date.now())
      )
    });
  } catch {
    throw new ApiError(
      503,
      "Analysis service did not respond in time. Please try again."
    );
  }

  // Authentication errors.
  if (response.status === 401 || response.status === 403) {
    throw new ApiError(
      502,
      "Analyzer authentication failed. Verify ANALYZER_API_KEY on both services."
    );
  }

  // Request validation errors.
  if (response.status === 422) {
    throw new ApiError(
      502,
      "Analyzer rejected the request format. Check the analyzer logs."
    );
  }

  // Temporary service errors.
  if (transient.has(response.status)) {
    throw new ApiError(
      503,
      "The analyzer is temporarily unavailable. Please try again shortly."
    );
  }

  if (!response.ok) {
    throw new ApiError(
      502,
      `Analyzer returned HTTP ${response.status}. Check the Python service logs.`
    );
  }

  const data = await response.json().catch(() => null);

  // Validate the analyzer response.
  if (
    !data ||
    !Number.isInteger(data.riskScore) ||
    data.riskScore < 0 ||
    data.riskScore > 100 ||
    !Array.isArray(data.findings)
  ) {
    throw new ApiError(
      502,
      "Invalid analysis response."
    );
  }

  // Never persist changed source code or raw patches.
  const {
    files,
    metadataComplete,
    ...metadata
  } = pr;

  return {
    ...metadata,
    ...data,
    status: "completed"
  };
}