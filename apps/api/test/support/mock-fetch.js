const calls = [];
globalThis.__reevizitMockCalls = calls;

globalThis.fetch = async (input, init = {}) => {
  const url = new URL(typeof input === "string" ? input : input.url);
  const method = init.method ?? "GET";
  const body = init.body ? JSON.parse(init.body) : null;
  calls.push({ url: url.toString(), method, body });

  const json = (payload, status = 200, headers = {}) => new Response(JSON.stringify(payload), {
    status, headers: { "content-type": "application/json", ...headers },
  });

  if (url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "password") {
    return json({ access_token: "mock-admin-access", refresh_token: "mock-admin-refresh", expires_in: 3600 });
  }
  if (url.pathname === "/auth/v1/user") {
    return json({ id: "11111111-1111-4111-8111-111111111111", email: "admin@reevizit.test", app_metadata: { role: "admin" } });
  }
  if (url.pathname === "/auth/v1/logout") return json({});
  if (url.hostname === "api.paystack.co" && url.pathname === "/transaction/initialize") {
    if (body?.currency !== "NGN" || body?.amount !== "50000") {
      throw new Error("Fixed NGN instalment was not converted to the exact 50,000 kobo request.");
    }
    if (String(body.reference).endsWith("5555")) return json({ status: false, message: "mock provider failure" }, 400);
    return json({ status: true, data: { authorization_url: "https://checkout.paystack.test/mock-reference" } });
  }
  if (url.pathname === "/rest/v1/reevizit_project_payment_instalments") {
    return json(url.searchParams.get("invoice_id")?.includes("4444") ? [{ id: "fixed-schedule" }] : []);
  }
  if (url.pathname === "/rest/v1/rpc/reevizit_admin_create_project_instalment_attempt") {
    const instalmentId = body.p_instalment_id;
    const mode = instalmentId.endsWith("2222") ? "pending"
      : instalmentId.endsWith("3333") ? "expired"
      : "created";
    const attempt = {
      id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
      amount: "500.00",
      currency: "NGN",
      status: mode === "created" ? "created" : "pending",
      provider_reference: "RV-MOCK-" + instalmentId.slice(-4),
      invoice_id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
      checkout_url: mode === "pending" ? "https://checkout.paystack.test/existing" : null,
      expires_at: mode === "pending" ? new Date(Date.now() + 15 * 60 * 1000).toISOString()
        : mode === "expired" ? new Date(Date.now() - 60 * 1000).toISOString() : null,
    };
    return json({ reused: mode !== "created", email: "client@reevizit.test", attempt });
  }
  if (url.pathname === "/rest/v1/rpc/reevizit_admin_initiate_professional_payout") {
    if (!/^[a-f0-9]{64}$/.test(body.p_idempotency_key)) throw new Error("Payout idempotency key was not hashed and scoped.");
    return json({ reused: false, payout: { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", status: "initiated" } });
  }
  if (url.pathname === "/rest/v1/rpc/reevizit_admin_confirm_professional_payout") {
    return json({ payout: { id: body.p_payout_id, status: "confirmed", bank_reference: body.p_bank_reference } });
  }
  if (url.pathname === "/rest/v1/rpc/reevizit_admin_finalize_paystack_attempt") {
    return json({ id: body.p_attempt_id, status: "pending", checkout_url: body.p_checkout_url });
  }
  if (url.pathname === "/rest/v1/rpc/reevizit_admin_fail_paystack_attempt") {
    return json({ id: body.p_attempt_id, status: "failed" });
  }
  throw new Error("Unexpected outbound request in HTTP test: " + method + " " + url.toString());
};
