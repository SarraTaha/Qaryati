import http from "k6/http";
import { check, sleep } from "k6";
import {
  apiBaseUrl,
  genuineErrorRate,
  login,
  rateLimitRate,
  recordOutcome,
  requestParams,
} from "./common.js";

const vus = Number(__ENV.VUS || 10);
const duration = __ENV.DURATION || "1m";
const searchTerm = "\u0642\u0631\u064A\u0629 \u0623\u062F\u0627\u0621";

export const options = {
  scenarios: {
    village_reads: {
      executor: "constant-vus",
      vus,
      duration,
      gracefulStop: "10s",
    },
  },
  thresholds: {
    checks: ["rate>0.99"],
    genuine_error_rate: ["rate<0.01"],
    rate_limit_rate: ["rate<0.01"],

    http_req_duration: ["avg<500", "p(95)<1000"],

    // Village listing
    "http_req_duration{endpoint:villages-list}": ["avg<500", "p(95)<1000"],

    // Village search
    "http_req_duration{endpoint:villages-search}": ["avg<500", "p(95)<1000"],

    // Selective village search
    "http_req_duration{endpoint:villages-search-selective}": [
      "avg<500",
      "p(95)<1000",
    ],

    // Medium village search
    "http_req_duration{endpoint:villages-search-medium}": [
      "avg<500",
      "p(95)<1000",
    ],

    // Village details
    "http_req_duration{endpoint:village-detail}": ["avg<500", "p(95)<1000"],
  },
};

export function setup() {
  const token = login();
  const seedResponse = http.get(
    `${apiBaseUrl}/villages?page=1&limit=100&sortBy=createdAt&sortOrder=ASC`,
    requestParams(token, "villages-seed-ids"),
  );

  if (seedResponse.status !== 200) {
    throw new Error(
      `Could not discover seeded village IDs: HTTP ${seedResponse.status}`,
    );
  }

  const villageIds = seedResponse.json("items").map((item) => item.id);
  if (villageIds.length === 0) {
    throw new Error(
      "No villages found. Run the performance dataset seed before k6.",
    );
  }

  return { token, villageIds };
}

export default function (data) {
  const params = requestParams(data.token, "villages-list");
  const page = (__ITER % 50) + 1;
  const listResponse = http.get(
    `${apiBaseUrl}/villages?page=${page}&limit=20&sortBy=nameAr&sortOrder=ASC`,
    params,
  );
  recordOutcome(listResponse, [200]);
  check(listResponse, {
    "list returned data or an expected 429": (res) =>
      res.status === 200 || res.status === 429,
    "list has paginated shape": (res) =>
      res.status === 429 || Array.isArray(res.json("items")),
  });

  const searchResponse = http.get(
    `${apiBaseUrl}/villages?search=${encodeURIComponent(searchTerm)}&page=1&limit=20`,
    requestParams(data.token, "villages-search"),
  );
  recordOutcome(searchResponse, [200]);
  check(searchResponse, {
    "search succeeded or was rate limited": (res) =>
      res.status === 200 || res.status === 429,
  });

  const selectiveSearchResponse = http.get(
    `${apiBaseUrl}/villages?search=${encodeURIComponent(`${searchTerm} 4999`)}&page=1&limit=20`,
    requestParams(data.token, "villages-search-selective"),
  );

  recordOutcome(selectiveSearchResponse, [200]);

  check(selectiveSearchResponse, {
    "selective search succeeded or was rate limited": (res) =>
      res.status === 200 || res.status === 429,
    "selective search returned paginated results": (res) =>
      res.status === 429 ||
      (res.status === 200 &&
        Array.isArray(res.json("items")) &&
        res.json("total") > 0),
  });

  const mediumSearchResponse = http.get(
    `${apiBaseUrl}/villages?search=${encodeURIComponent(`${searchTerm} 49`)}&page=1&limit=20`,
    requestParams(data.token, "villages-search-medium"),
  );

  recordOutcome(mediumSearchResponse, [200]);

  check(mediumSearchResponse, {
    "medium search succeeded or was rate limited": (res) =>
      res.status === 200 || res.status === 429,
    "medium search returned paginated results": (res) =>
      res.status === 429 ||
      (res.status === 200 &&
        Array.isArray(res.json("items")) &&
        res.json("total") > 0),
  });

  const villageId = data.villageIds[(__VU + __ITER) % data.villageIds.length];
  const detailResponse = http.get(
    `${apiBaseUrl}/villages/${villageId}`,
    requestParams(data.token, "village-detail"),
  );
  recordOutcome(detailResponse, [200]);
  check(detailResponse, {
    "detail succeeded or was rate limited": (res) =>
      res.status === 200 || res.status === 429,
    "detail ID matches request": (res) =>
      res.status === 429 || res.json("id") === villageId,
  });

  sleep(Number(__ENV.SLEEP_SECONDS || 0.2));
}

export { genuineErrorRate, rateLimitRate };

export function handleSummary(data) {
  const safeSummary = {
    schema_version: 1,
    metrics: data.metrics,
    root_group: data.root_group,
    state: data.state,
  };

  const outputPath =
    __ENV.SUMMARY_PATH || "load-tests/results/read-summary.json";

  const json = JSON.stringify(safeSummary, null, 2);

  return {
    stdout: json + "\n",
    [outputPath]: json + "\n",
  };
}