const calls = [];
const checkoutAttempts = new Map();
let checkoutAttemptSequence = 0;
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
    if (String(body.reference).endsWith("4444")) return json({ status: false, message: "mock provider rejection" }, 400);
    if (String(body.reference).endsWith("5555") || String(body.reference).endsWith("6666")) return json({ status: false, message: "mock provider server error" }, 502);
    return json({ status: true, data: { authorization_url: "https://checkout.paystack.test/mock-reference" } });
  }
  if (url.hostname === "api.paystack.co" && url.pathname.startsWith("/transaction/verify/")) {
    const reference = decodeURIComponent(url.pathname.split("/").pop() ?? "");
    return json({ status: true, data: {
      id: 987654321, amount: 50000, currency: "NGN", domain: "test",
      reference, status: "success", paid_at: new Date().toISOString(),
    } });
  }
  if (url.pathname === "/rest/v1/rpc/reevizit_calculate_consultation_pricing") {
    return json({
      currency: "NGN",
      starting_value_ngn: 5000,
      commitment_rate: 0.1,
      commitment_fee_ngn: 500,
      services: [{ id: body.p_service_ids[0], name: "Mock Service", currency: "NGN", amount_ngn: 5000 }],
      packages: [],
    });
  }
  if (url.pathname === "/rest/v1/rpc/reevizit_public_create_consultation_checkout_with_brief") {
    if (typeof body.p_brief !== "string" || body.p_brief.length < 20 || !body.p_expected_pricing_snapshot) {
      return json({ message: "A project brief and expected pricing snapshot are required." }, 422);
    }
    if (body.p_email.startsWith("retry@")) {
      const attempt = {
        id: "88888888-8888-4888-8888-999999999999",
        amount: "500.00", currency: "NGN", status: "expired",
        provider_initialization_state: "completed",
        provider_reference: "RV-CHECKOUT-MOCK-EXPIRED",
        expires_at: new Date(Date.now() - 60000).toISOString(),
        checkout_url: "https://checkout.paystack.test/expired",
      };
      const payload = {
        ngn_starting_value: 5000, ngn_fee: 500,
        price_breakdown: { currency: "NGN", starting_value_ngn: 5000, commitment_fee_ngn: 500 },
        consultation_id: "99999999-9999-4999-8999-999999999999",
        consultation_reference: "RV-CONSULT-MOCK-0001",
        email: body.p_email, attempt, reused: true,
      };
      checkoutAttempts.set(body.p_idempotency_key, { identity: "retry-test", payload, attempt });
      return json(payload);
    }
    const identity = JSON.stringify({
      name: body.p_name, email: body.p_email, phone: body.p_phone,
      brief: body.p_brief, services: body.p_service_ids, packages: body.p_package_ids,
      pricing: body.p_expected_pricing_snapshot,
    });
    const existing = checkoutAttempts.get(body.p_idempotency_key);
    if (existing && existing.identity !== identity) {
      return json({ message: "This checkout identity is already bound to different customer details or selections." }, 400);
    }
    if (existing) {
      return json({ ...existing.payload, attempt: existing.attempt, reused: true });
    }
    checkoutAttemptSequence += 1;
    const attempt = {
      id: "88888888-8888-4888-8888-" + String(checkoutAttemptSequence).padStart(12, "0"),
      amount: "500.00",
      currency: "NGN",
      status: "created",
      provider_initialization_state: "pending",
      provider_reference: body.p_email.startsWith("ambiguous@") ? "RV-CHECKOUT-MOCK-5555"
        : body.p_email.startsWith("definitive@") ? "RV-CHECKOUT-MOCK-4444"
        : body.p_email.startsWith("unknown-outcome@") ? "RV-CHECKOUT-MOCK-6666" : "RV-CHECKOUT-MOCK-0001",
    };
    const payload = {
      ngn_starting_value: 5000,
      ngn_fee: 500,
      price_breakdown: { currency: "NGN", starting_value_ngn: 5000, commitment_fee_ngn: 500 },
      consultation_id: "99999999-9999-4999-8999-999999999999",
      consultation_reference: "RV-CONSULT-MOCK-0001",
      email: body.p_email,
      attempt,
      reused: false,
    };
    checkoutAttempts.set(body.p_idempotency_key, { identity, payload, attempt });
    return json(payload);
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
  if (url.pathname === "/rest/v1/rpc/reevizit_admin_create_consultation_retry_attempt") {
    const attempt = {
      id: "88888888-8888-4888-8888-999999999998",
      amount: "500.00", currency: "NGN", status: "created",
      provider_initialization_state: "pending",
      provider_reference: "RV-CHECKOUT-MOCK-RETRY-0001",
      expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    };
    checkoutAttempts.set("retry-created", { identity: "retry-created", payload: {}, attempt });
    return json({ attempt, reused: false });
  }
  if (url.pathname === "/rest/v1/rpc/reevizit_admin_claim_paystack_attempt_initialization") {
    const entry = [...checkoutAttempts.values()].find((item) => item.attempt.id === body.p_attempt_id);
    if (entry?.attempt.provider_initialization_state === "in_progress") {
      return json({ claimed: false, completed: false, state: "in_progress" });
    }
    if (entry?.attempt.provider_initialization_state === "review_required") {
      return json({ claimed: false, completed: false, state: "review_required" });
    }
    if (entry) entry.attempt.provider_initialization_state = "in_progress";
    return json({ claimed: true, completed: false, state: "in_progress" });
  }
  if (url.pathname === "/rest/v1/rpc/reevizit_admin_finalize_paystack_attempt") {
    for (const entry of checkoutAttempts.values()) {
      if (entry.attempt.id === body.p_attempt_id) {
        entry.attempt = { ...entry.attempt, status: "pending", provider_initialization_state: "completed", checkout_url: body.p_checkout_url };
      }
    }
    return json({ id: body.p_attempt_id, status: "pending", checkout_url: body.p_checkout_url });
  }
  if (url.pathname === "/rest/v1/rpc/reevizit_admin_fail_paystack_attempt") {
    for (const entry of checkoutAttempts.values()) {
      if (entry.attempt.id === body.p_attempt_id) {
        entry.attempt.status = "failed";
        entry.attempt.provider_initialization_state = "failed";
      }
    }
    return json({ id: body.p_attempt_id, status: "failed" });
  }
  if (url.pathname === "/rest/v1/rpc/reevizit_process_paystack_event_guarded") {
    const entry = [...checkoutAttempts.values()].find((item) => item.attempt.provider_reference === body.p_reference);
    if (entry) {
      entry.attempt.status = "review_required";
      entry.attempt.provider_initialization_state = "review_required";
    }
    return json({ status: "duplicate_transaction_id_held", payment_created: false });
  }
  if (url.pathname === "/rest/v1/reevizit_payments") return json([]);
  if (url.pathname === "/rest/v1/reevizit_payment_attempts") {
    const reference = url.searchParams.get("provider_reference")?.replace(/^eq\./, "") ?? "";
    const entry = [...checkoutAttempts.values()].find((item) => item.attempt.provider_reference === reference);
    return json(entry ? [{ consultation_id: "99999999-9999-4999-8999-999999999999", status: entry.attempt.status }] : []);
  }

  if (url.pathname === "/rest/v1/reevizit_projects") {
    return json([{
      id: url.searchParams.get("id")?.replace(/^eq\\./, ""),
      environment: "test",
    }]);
  }
  if (url.pathname === "/rest/v1/rpc/reevizit_admin_update_milestone_audited") {
    return json({
      id: body.p_milestone_id,
      project_id: body.p_project_id,
      status: body.p_status,
      target_date: body.p_target_date,
      environment: body.p_environment,
    });
  }
  if (url.pathname === "/rest/v1/rpc/reevizit_admin_assign_professional_to_project") {
    return json({ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", status: "offered", agreed_fee: body.p_agreed_fee, currency: "NGN" });
  }
  if (url.pathname === "/rest/v1/rpc/reevizit_admin_accept_professional_assignment") {
    return json({ assignment: { id: body.p_assignment_id, status: "accepted" }, payables: [
      { milestone: "commencement", amount: "250.00" },
      { milestone: "completion", amount: "250.00" },
    ] });
  }
  if (url.pathname === "/rest/v1/rpc/reevizit_admin_initiate_professional_payout") {
    return json({ payout: { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", status: "initiated", amount: "250.00", funding_source: body.p_funding_source }, reused: false });
  }
  if (url.pathname === "/rest/v1/rpc/reevizit_admin_confirm_professional_payout") {
    return json({ payout: { id: body.p_payout_id, status: "confirmed", bank_reference: body.p_bank_reference } });
  }
  throw new Error("Unexpected outbound request in HTTP test: " + method + " " + url.toString());
};
