import http from "k6/http";
import { check, sleep } from "k6";
import exec from "k6/execution";
import {
  apiBaseUrl,
  genuineErrorRate,
  login,
  rateLimitRate,
  recordOutcome,
  requestParams,
} from "./common.js";

const vus = Number(__ENV.VUS || 3);
const duration = __ENV.DURATION || "30s";
const runId = (__ENV.RUN_ID || new Date().toISOString())
  .replace(/[^0-9A-Za-z]/g, "")
  .slice(-18);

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
    checks: ["rate>0.99"],
    genuine_error_rate: ["rate<0.01"],
    http_req_duration: ["avg<750", "p(95)<1500"],
  },
};

export function setup() {
  return {
    token: login(),
    governorateId: __ENV.GOVERNORATE_ID || "1",
  };
}

export default function (data) {
  const unique = `${runId}-${exec.vu.idInTest}-${exec.scenario.iterationInTest}`;

  const createPayload = JSON.stringify({
    nameAr: `قرية اختبار أداء ${unique}`,
    nameEn: `Performance Village ${unique}`,
    governorateId: data.governorateId,
    locationDescription: `K6_PERF_WRITE:${runId}`,
  });

  const createResponse = http.post(
    `${apiBaseUrl}/villages`,
    createPayload,
    requestParams(data.token, "villages-create"),
  );

  recordOutcome(createResponse, [201]);

  check(createResponse, {
    "create succeeded or was rate limited": (res) =>
      res.status === 201 || res.status === 429,
    "created village has an ID": (res) =>
      res.status === 429 || Boolean(res.json("id")),
  });

  if (createResponse.status !== 201) {
    sleep(Number(__ENV.SLEEP_SECONDS || 0.5));
    return;
  }

  const villageId = createResponse.json("id");

  if (!villageId) {
    sleep(Number(__ENV.SLEEP_SECONDS || 0.5));
    return;
  }

  const updateResponse = http.patch(
    `${apiBaseUrl}/villages/${villageId}`,
    JSON.stringify({
      nameOrigin: `Updated during k6 performance test ${unique}`,
    }),
    requestParams(data.token, "villages-update"),
  );

  recordOutcome(updateResponse, [200]);

  check(updateResponse, {
    "update succeeded or was rate limited": (res) =>
      res.status === 200 || res.status === 429,
    "updated village ID matches created village": (res) =>
      res.status === 429 || res.json("id") === villageId,
  });

  sleep(Number(__ENV.SLEEP_SECONDS || 0.5));
}

export { genuineErrorRate, rateLimitRate };
