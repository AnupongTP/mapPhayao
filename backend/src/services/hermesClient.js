// One call to the Hermes API server. Never retried here: each call can cost money.
// "reached" tells the caller whether the AI may already have done the work.
const NOT_CONNECTED = new Set(["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN", "UND_ERR_CONNECT_TIMEOUT", "EHOSTUNREACH", "ENETUNREACH"]);

function hermesError(code, reached) {
  return Object.assign(new Error(`Hermes ${code}`), { code, reached });
}

function createHermesClient({ url, key, route, fetch = globalThis.fetch }) {
  const endpoint = `${String(url).replace(/\/+$/, "")}/v1/chat/completions`;

  async function complete({ messages, timeoutMs }) {
    const signal = AbortSignal.timeout(timeoutMs);
    let content;
    try {
      const response = await fetch(endpoint, { method: "POST", redirect: "error", signal,
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: route, stream: false, messages }) });
      if (response.status === 429) throw hermesError("busy", false);
      if (!response.ok) throw hermesError("unavailable", response.status >= 500 && response.status !== 503);
      content = (await response.json())?.choices?.[0]?.message?.content;
    } catch (error) {
      if (typeof error?.reached === "boolean") throw error;
      if (signal.aborted) throw hermesError("timeout", true);
      throw hermesError("unavailable", !NOT_CONNECTED.has(error?.cause?.code));
    }
    if (typeof content !== "string") throw hermesError("unavailable", true);
    return content;
  }

  return { complete };
}

module.exports = { createHermesClient };
