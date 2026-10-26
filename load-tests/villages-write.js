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
  const payload = JSON.stringify({
    nameAr: `قرية اختبار أداء ${unique}`,
    nameEn: `Performance Village ${unique}`,
    governorateId: data.governorateId,
    locationDescription: `K6_PERF_WRITE:${runId}`,
  });

  const response = http.post(
    `${apiBaseUrl}/villages`,
    payload,
    requestParams(data.token, "villages-create"),
  );

  recordOutcome(response, [201]);
  check(response, {
    "create succeeded or was rate limited": (res) =>
      res.status === 201 || res.status === 429,
    "created village has an ID": (res) =>
      res.status === 429 || Boolean(res.json("id")),
  });

  sleep(Number(__ENV.SLEEP_SECONDS || 0.5));
}

export { genuineErrorRate, rateLimitRate };
