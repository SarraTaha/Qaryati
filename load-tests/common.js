import http from "k6/http";
import { check, fail } from "k6";
import { Rate } from "k6/metrics";

export const apiBaseUrl = (
  __ENV.BASE_URL || "http://localhost:3000/api/v1"
).replace(/\/$/, "");
export const genuineErrorRate = new Rate("genuine_error_rate");
export const rateLimitRate = new Rate("rate_limit_rate");

// Keep k6's built-in http_req_failed useful: throttling is expected pressure,
// while authentication, validation, conflicts and 5xx responses remain errors.
http.setResponseCallback(http.expectedStatuses({ min: 200, max: 399 }, 429));

export function login() {
  const email = __ENV.K6_EMAIL;
  const password = __ENV.K6_PASSWORD;

  if (!email || !password) {
    fail(
      "K6_EMAIL and K6_PASSWORD are required. Use the isolated performance-test account.",
    );
  }

  const response = http.post(
    `${apiBaseUrl}/auth/login`,
    JSON.stringify({ email, password }),
    {
      headers: { "Content-Type": "application/json" },
      tags: { endpoint: "auth-login" },
    },
  );

  const validLogin = check(response, {
    "performance user login succeeded": (res) => res.status === 200,
    "login returned an access token": (res) => Boolean(res.json("accessToken")),
  });

  if (!validLogin) {
    fail(
      `Login failed with HTTP ${response.status}. Check the isolated test account and API URL.`,
    );
  }

  return response.json("accessToken");
}

export function requestParams(token, endpoint) {
  return {
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    tags: { endpoint },
  };
}

export function recordOutcome(response, expectedStatuses) {
  const rateLimited = response.status === 429;
  rateLimitRate.add(rateLimited);
  genuineErrorRate.add(
    !rateLimited && !expectedStatuses.includes(response.status),
  );
}
