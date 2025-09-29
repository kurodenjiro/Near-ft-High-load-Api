import { Counter, Registry, Histogram, Gauge } from "prom-client";

export const registry = new Registry();
export const httpRequests = new Counter({ name: "http_requests_total", help: "Total HTTP requests", labelNames: ["route","method","code"] });
export const transfersAccepted = new Counter({ name: "transfers_accepted_total", help: "Accepted transfers" });
export const batchesSent = new Counter({ name: "batches_sent_total", help: "Batches sent" });
export const batchSizeHist = new Histogram({ name: "batch_size", help: "Batch size distribution", buckets: [1,5,10,20,50] });
export const queueDepthGauge = new Gauge({ name: "queue_depth", help: "Queue depth", labelNames: ["token"] });
registry.registerMetric(httpRequests);
registry.registerMetric(transfersAccepted);
registry.registerMetric(batchesSent);
registry.registerMetric(batchSizeHist);
registry.registerMetric(queueDepthGauge);
