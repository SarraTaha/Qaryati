
import http from "k6/http";
import { check, sleep } from "k6";
import exec from "k6/execution";
import { Counter } from "k6/metrics";

import {
  apiBaseUrl,
  genuineErrorRate,
  login,
  rateLimitRate,
  requestParams,
} from "./common.js";

const vus = Number(__ENV.VUS || 3);
const duration = __ENV.DURATION || "60s";
const sleepSeconds = Number(__ENV.SLEEP_SECONDS || 0.5);
const runId = __ENV.RUN_ID;

if (!runId || runId.length > 40 || /[^A-Za-z0-9_-]/.test(runId)) {
  throw new Error(
    "RUN_ID is required and must contain 1-40 letters, digits, underscores or hyphens.",
  );
}

const writeMarker = `K6_PERF_WRITE:${runId}`;

const successfulCreates = new Counter("successful_creates");
const successfulUpdates = new Counter("successful_updates");

export const options = {
  scenarios: {
    authenticated_village_writes: {
      executor: "constant-vus",
      vus,
      duration,
      gracefulStop: "10s",
    },
  },

  thresholds: {
    checks: ["rate==1"],
    genuine_error_rate: ["rate==0"],
    rate_limit_rate: ["rate==0"],
    http_req_failed: ["rate==0"],

    http_req_duration: [
      "avg<750",
      "p(95)<1500",
    ],

    "http_req_duration{endpoint:villages-create}": [
      "avg<750",
      "p(95)<1500",
    ],

    "http_req_duration{endpoint:villages-update}": [
      "avg<750",
      "p(95)<1500",
    ],

    successful_creates: ["count>0"],
    successful_updates: ["count>0"],
  },
};

function parseResponse(response) {
  try {
    return response.json();
  } catch {
    return null;
  }
}

function recordWriteOutcome(response, successful) {
  const rateLimited = response.status === 429;

  rateLimitRate.add(rateLimited);
  genuineErrorRate.add(!rateLimited && !successful);
}

export function setup() {
  return {
    token: login(),
    governorateId: __ENV.GOVERNORATE_ID || "1",
  };
}

export default function (data) {
  const unique =
    `${runId}-${exec.vu.idInTest}-${exec.scenario.iterationInTest}`;

  const nameAr = `قرية اختبار الأداء ${unique}`;
  const nameEn = `Performance Village ${unique}`;

  const createPayload = JSON.stringify({
    nameAr,
    nameEn,
    governorateId: data.governorateId,
    locationDescription: writeMarker,
  });

  const createResponse = http.post(
    `${apiBaseUrl}/villages`,
    createPayload,
    requestParams(data.token, "villages-create"),
  );

  const created = parseResponse(createResponse);

  const createSucceeded =
    createResponse.status === 201 &&
    typeof created?.id === "string" &&
    /^[1-9][0-9]*$/.test(created.id) &&
    created.nameAr === nameAr &&
    created.nameEn === nameEn &&
    created.locationDescription === writeMarker;

  recordWriteOutcome(createResponse, createSucceeded);

  successfulCreates.add(createSucceeded ? 1 : 0);

  check(createResponse, {
    "create returned HTTP 201": (res) =>
      res.status === 201,

    "created village has valid ID and expected data": () =>
      createSucceeded,
  });

  if (!createSucceeded) {
    successfulUpdates.add(0);
    sleep(sleepSeconds);
    return;
  }

  const villageId = created.id;
  const nameOrigin = `Updated during k6 performance test ${unique}`;

  const updateResponse = http.patch(
    `${apiBaseUrl}/villages/${villageId}`,
    JSON.stringify({
      nameOrigin,
    }),
    requestParams(data.token, "villages-update"),
  );

  const updated = parseResponse(updateResponse);

  const updateSucceeded =
    updateResponse.status === 200 &&
    updated?.id === villageId &&
    updated.nameOrigin === nameOrigin &&
    updated.locationDescription === writeMarker;

  recordWriteOutcome(updateResponse, updateSucceeded);

  successfulUpdates.add(updateSucceeded ? 1 : 0);

  check(updateResponse, {
    "update returned HTTP 200": (res) =>
      res.status === 200,

    "updated village has expected ID and data": () =>
      updateSucceeded,
  });

  sleep(sleepSeconds);
}

export function handleSummary(data) {
  const safeSummary = {
    schema_version: 1,

    run: {
      run_id: runId,
      vus,
      duration,
      sleep_seconds: sleepSeconds,
      graceful_stop: "10s",
      governorate_id: __ENV.GOVERNORATE_ID || "1",
      workload: "authenticated-village-create-update",
    },

    metrics: data.metrics,
    root_group: data.root_group,
    state: data.state,
  };

  const outputPath = __ENV.SUMMARY_PATH ||
    `load-tests/results/write-load/${runId}.json`;

  const json = JSON.stringify(safeSummary, null, 2);

  return {
    stdout: json + "\n",
    [outputPath]: json + "\n",
  };
}

export { genuineErrorRate, rateLimitRate };
