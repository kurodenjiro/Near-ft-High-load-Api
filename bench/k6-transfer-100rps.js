import http from "k6/http";
import { check } from "k6";

export const options = {
  scenarios: {
    constant_rps: {
      executor: "constant-arrival-rate",
      rate: 100,
      timeUnit: "1s",
      duration: "10m",
      preAllocatedVUs: 200,
      maxVUs: 500
    }
  }
};

const URL = __ENV.API_URL || "http://localhost:8000/transfer";
const TOKEN = __ENV.TOKEN || "ft.token.test.near";
const RECEIVER_PREFIX = __ENV.RECV_PREFIX || "user";
let counter = 0;

export default function () {
  const i = counter++;
  const receiver = `${RECEIVER_PREFIX}${i}.testnet`;
  const payload = JSON.stringify({ token_contract: TOKEN, receiver_id: receiver, amount: "1000000000000000000000000" });
  const res = http.post(URL, payload, { headers: { "Content-Type": "application/json" } });
  check(res, { "accepted 202": (r) => r.status === 202 });
}
