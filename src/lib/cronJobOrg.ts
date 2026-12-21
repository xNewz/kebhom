const CRON_JOB_API_BASE = "https://api.cron-job.org";

export interface CronJobSchedule {
  timezone: string;
  expiresAt: number;
  hours: number[];
  mdays: number[];
  minutes: number[];
  months: number[];
  wdays: number[];
}

export interface CronJobItem {
  jobId: number;
  enabled: boolean;
  title: string;
  saveResponses: boolean;
  url: string;
  lastStatus?: number;
  lastDuration?: number;
  lastExecution?: number;
  nextExecution?: number;
  requestMethod?: number;
  schedule?: CronJobSchedule;
}

export interface UpsertCronJobInput {
  apiKey: string;
  existingJobId?: number | null;
  title: string;
  url: string;
  enabled: boolean;
  hour: number;
  minute: number;
  apiSecretKey: string;
}

async function cronFetch<T>(
  path: string,
  apiKey: string,
  init: RequestInit = {}
): Promise<T> {
  const res = await fetch(`${CRON_JOB_API_BASE}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(`cron-job.org API error (${res.status}): ${body || res.statusText}`);
  }

  const text = await res.text();
  if (!text) return {} as T;
  return JSON.parse(text) as T;
}

export async function listCronJobs(apiKey: string): Promise<CronJobItem[]> {
  const data = await cronFetch<{ jobs?: CronJobItem[] }>("/jobs", apiKey, {
    method: "GET",
  });
  return Array.isArray(data.jobs) ? data.jobs : [];
}

export async function getCronJob(apiKey: string, jobId: number): Promise<CronJobItem | null> {
  try {
    const data = await cronFetch<{ jobDetails?: CronJobItem }>(`/jobs/${jobId}`, apiKey, {
      method: "GET",
    });
    return data.jobDetails ?? null;
  } catch {
    return null;
  }
}

export async function upsertLineAlertCronJob(input: UpsertCronJobInput): Promise<{ jobId: number }> {
  const payload = {
    job: {
      url: input.url,
      enabled: input.enabled,
      title: input.title,
      saveResponses: true,
      requestMethod: 1, // 1 = POST in cron-job.org REST API
      schedule: {
        timezone: "Asia/Bangkok",
        expiresAt: 0,
        hours: [input.hour],
        mdays: [-1],
        minutes: [input.minute],
        months: [-1],
        wdays: [-1],
      },
      extendedData: {
        headers: {
          "x-api-key": input.apiSecretKey,
        },
      },
    },
  };

  if (input.existingJobId) {
    const existing = await getCronJob(input.apiKey, input.existingJobId);
    if (existing) {
      await cronFetch(`/jobs/${input.existingJobId}`, input.apiKey, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      return { jobId: input.existingJobId };
    }
  }

  const created = await cronFetch<{ jobId: number }>("/jobs", input.apiKey, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

  if (!created?.jobId) {
    throw new Error("cron-job.org did not return a jobId");
  }

  return { jobId: created.jobId };
}

export interface CronJobHistoryItem {
  jobLogId?: number;
  date: number; // unix timestamp (seconds)
  datePlanned?: number;
  duration?: number; // ms
  status: number; // 1 = OK
  statusText?: string;
  httpStatus?: number;
}

export async function getCronJobHistory(
  apiKey: string,
  jobId: number
): Promise<{ history: CronJobHistoryItem[]; predictions: number[] }> {
  try {
    const data = await cronFetch<{
      history?: CronJobHistoryItem[];
      predictions?: number[];
    }>(`/jobs/${jobId}/history`, apiKey, { method: "GET" });

    const history = Array.isArray(data.history)
      ? [...data.history].sort((a, b) => (b.date || 0) - (a.date || 0)).slice(0, 5)
      : [];
    const predictions = Array.isArray(data.predictions) ? data.predictions : [];
    return { history, predictions };
  } catch {
    return { history: [], predictions: [] };
  }
}

export async function deleteCronJob(apiKey: string, jobId: number): Promise<void> {
  await cronFetch(`/jobs/${jobId}`, apiKey, {
    method: "DELETE",
  });
}
