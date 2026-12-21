import { randomUUID } from "node:crypto";
export function createFinancialOperationsPublicRoutes(deps) {
  const { config, databaseGet, sendJson, sendPdf, readJson, UUID_PATTERN, supabaseHeaders, createHash, classifyPaystackTransactionStatus, hasAcceptedConsultationCommitmentTerms, writeAudit } = deps;
  return async function handleFinancialOperationsPublicRequest(request, response, url) {
  if (request.method === "POST" && url.pathname === "/api/v1/consultations/pricing") {
    const input = await readJson(request);
    const serviceIds = input.serviceIds;
    const packageIds = input.packageIds;
    if (!Array.isArray(serviceIds) || serviceIds.length > 20 || !serviceIds.every((id) => typeof id === "string" && UUID_PATTERN.test(id)) ||
      !Array.isArray(packageIds) || packageIds.length > 10 || !packageIds.every((id) => typeof id === "string" && UUID_PATTERN.test(id)) ||
      serviceIds.length + packageIds.length === 0) {
      sendJson(response, 422, { error: { code: "INVALID_CONSULTATION_SELECTION", message: "Choose valid services or packages before reviewing the consultation commitment." } });
      return true;
    }
    const pricingResponse = await fetch(`${config.supabaseUrl}/rest/v1/rpc/reevizit_calculate_consultation_pricing`, {
      method: "POST",
      headers: supabaseHeaders(),
      body: JSON.stringify({ p_service_ids: serviceIds, p_package_ids: packageIds }),
      cache: "no-store",
    });
    const pricing = await pricingResponse.json().catch(() => ({}));
    if (!pricingResponse.ok) {
      const validation = pricingResponse.status === 400 || pricingResponse.status === 404;
      sendJson(response, validation ? 422 : 503, {
        error: {
          code: validation ? "CONSULTATION_PRICING_INVALID" : "CONSULTATION_PRICING_UNAVAILABLE",
          message: validation ? (pricing.message ?? "This selection is not currently ready for checkout.") : "We could not confirm the consultation amount. Please try again.",
        },
      });
      return true;
    }
    sendJson(response, 200, { pricing });
    return true;
  }

  if (request.method === "POST" && url.pathname === "/api/v1/consultations/checkout") {
    if (!config.paystackSecretKey) {
      sendJson(response, 503, { error: { code: "PAYSTACK_NOT_CONFIGURED", message: "Secure payment is not available yet. Please contact Reevizit." } });
      return true;
    }
    const input = await readJson(request);
    if (!hasAcceptedConsultationCommitmentTerms(input)) {
      sendJson(response, 422, { error: { code: "CONSULTATION_TERMS_REQUIRED", message: "Please review and accept the consultation commitment terms before continuing." } });
      return true;
    }
    const serviceIds = input.serviceIds;
    const packageIds = input.packageIds;
    const idempotencyKey = request.headers["idempotency-key"] ?? input.idempotencyKey;
    const name = typeof input.name === "string" ? input.name.trim() : "";
    const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
    const phone = typeof input.phone === "string" ? input.phone.trim() : "";
    const brief = typeof input.brief === "string" ? input.brief.trim() : "";
    if (name.length < 2 || name.length > 120 || phone.length < 7 || phone.length > 32) {
      sendJson(response, 422, { error: { code: "INVALID_CHECKOUT_CONTACT", message: "Enter your full name and a valid phone number." } });
      return true;
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      sendJson(response, 422, { error: { code: "INVALID_CHECKOUT_EMAIL", message: "Enter a valid email address for your payment receipt." } });
      return true;
    }
    if (brief.length < 20 || brief.length > 5000) {
      sendJson(response, 422, { error: { code: "INVALID_CONSULTATION_BRIEF", message: "Describe the project in at least 20 characters and no more than 5000 characters." } });
      return true;
    }
    if (!Array.isArray(serviceIds) || serviceIds.length > 20 || !serviceIds.every((id) => typeof id === "string" && UUID_PATTERN.test(id)) ||
      !Array.isArray(packageIds) || packageIds.length > 10 || !packageIds.every((id) => typeof id === "string" && UUID_PATTERN.test(id)) ||
      serviceIds.length + packageIds.length === 0 ||
      typeof idempotencyKey !== "string" || !/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey)) {
      sendJson(response, 422, { error: { code: "INVALID_CONSULTATION_CHECKOUT", message: "Your selected services could not be validated. Return to the catalogue, refresh your selection, and try again." } });
      return true;
    }
    // Keep the idempotency identity stable across retries. The database binds
    // this key to the original customer, brief, selection and confirmed price,
    // and rejects attempts to reuse it with changed commercial details.
    const scopedIdempotencyKey=createHash("sha256")
      .update(`${config.paystackMode}:${idempotencyKey}`)
      .digest("hex");
    const checkout = await fetch(`${config.supabaseUrl}/rest/v1/rpc/reevizit_public_create_consultation_checkout_with_brief`, {
      method: "POST", headers: supabaseHeaders(),
      body: JSON.stringify({
        p_name: name, p_email: email, p_phone: phone || null, p_brief: brief,
        p_service_ids: serviceIds, p_package_ids: packageIds,
        p_expected_pricing_snapshot: input.expectedPricingSnapshot,
        p_idempotency_key: scopedIdempotencyKey,
        p_commitment_terms_accepted: input.commitmentTermsAccepted,
        p_commitment_terms_version: input.commitmentTermsVersion,
        p_environment: config.paystackMode,
      }), cache: "no-store",
    });
    const checkoutData = await checkout.json().catch(() => ({}));
    if (!checkout.ok) {
      const schemaOutdated = checkoutData.code === "PGRST202" || /could not find the function .*schema cache/i.test(String(checkoutData.message ?? ""));
      const priceChanged = /Catalogue pricing changed/i.test(String(checkoutData.message ?? ""));
      const validation = !schemaOutdated && (checkout.status === 400 || checkout.status === 404);
      sendJson(response, schemaOutdated ? 503 : validation ? 422 : 503, {
        error: {
          code: schemaOutdated ? "CONSULTATION_CHECKOUT_SCHEMA_OUTDATED" : priceChanged ? "CONSULTATION_PRICE_CHANGED" : validation ? "CONSULTATION_CHECKOUT_INVALID" : "CONSULTATION_CHECKOUT_UNAVAILABLE",
          message: schemaOutdated
            ? "Secure checkout is temporarily unavailable while the payment setup is updated. Please try again shortly or contact us."
            : priceChanged ? "The catalogue price changed while you were reviewing checkout. Refresh the price and acknowledge the updated amount before paying."
            : validation ? (checkoutData.message ?? "Your selection is no longer available. Refresh the catalogue.") : "We could not prepare your checkout. Please try again.",
        },
      });
      return true;
    }
    let attempt = checkoutData.attempt;
    if (!attempt?.id || !attempt.provider_reference || attempt.currency !== "NGN" || !Number.isFinite(Number(attempt.amount)) || Number(attempt.amount) <= 0) {
      sendJson(response, 503, { error: { code: "CONSULTATION_CHECKOUT_INVALID", message: "We could not prepare your payment. Please try again." } });
      return true;
    }
    if (!checkoutData.reused && (
      !Number.isFinite(Number(checkoutData.ngn_fee)) ||
      !Number.isFinite(Number(checkoutData.ngn_starting_value)) ||
      Math.round(Number(checkoutData.ngn_fee) * 100) !== Math.round(Number(attempt.amount) * 100)
    )) {
      sendJson(response, 503, { error: { code: "CONSULTATION_PRICE_MISMATCH", message: "We could not verify that the payment amount matches the confirmed NGN commitment. Please try again." } });
      return true;
    }
    if (attempt.checkout_url && checkoutData.reused && attempt.status === "pending" &&
      (!attempt.expires_at || Date.parse(attempt.expires_at) > Date.now())) {
      sendJson(response, 200, { checkoutUrl: attempt.checkout_url, reference: attempt.provider_reference, amount: Number(attempt.amount), currency: attempt.currency, pricing: { startingValueNgn: checkoutData.ngn_starting_value ?? null, commitmentFeeNgn: checkoutData.ngn_fee ?? Number(attempt.amount) }, reused: true });
      return true;
    }
    if (attempt.status === "succeeded") {
      sendJson(response, 409, { error: { code: "PAYMENT_ALREADY_CONFIRMED", message: "This consultation payment has already been confirmed. Check your payment confirmation before starting another checkout." }, reference: attempt.provider_reference });
      return true;
    }
    if (attempt.status === "review_required") {
      sendJson(response, 409, { error: { code: "PAYMENT_INITIALIZATION_REVIEW_REQUIRED", message: "This payment session needs a reconciliation check before it can be restarted. Please contact Reevizit." }, reference: attempt.provider_reference });
      return true;
    }
    if (checkoutData.reused && (attempt.status === "failed" ||
      (attempt.status === "expired" && attempt.expires_at && Date.parse(attempt.expires_at) <= Date.now()))) {
      const retry = await fetch(`${config.supabaseUrl}/rest/v1/rpc/reevizit_admin_create_consultation_retry_attempt`, {
        method: "POST", headers: supabaseHeaders(),
        body: JSON.stringify({
          p_previous_attempt_id: attempt.id,
          p_environment: config.paystackMode,
          p_idempotency_key: "consultation-retry:" + randomUUID(),
        }), cache: "no-store",
      });
      const retryPayload = await retry.json().catch(() => ({}));
      if (!retry.ok || !retryPayload.attempt?.id) {
        sendJson(response, 409, { error: { code: "CONSULTATION_RETRY_REQUIRES_RECONCILIATION", message: "We could not safely restart this payment. Its previous outcome must be reconciled first." }, reference: attempt.provider_reference });
        return true;
      }
      attempt = retryPayload.attempt;
    }
    if (attempt.status !== "created") {
      sendJson(response, 409, { error: { code: "PAYMENT_ATTEMPT_NOT_REUSABLE", message: "This payment attempt has already been processed. Review the payment status before starting another checkout." } });
      return true;
    }
    // Validate the callback destination before acquiring an initialization
    // lease; a configuration error must not strand the attempt in progress.
    const origin = request.headers.origin;
    const callbackUrl = config.paystackCallbackUrl || (origin && config.allowedOrigins.includes(origin) ? origin + "/checkout/confirmation" : "");
    if (!callbackUrl) {
      sendJson(response, 503, { error: { code: "PAYSTACK_CALLBACK_NOT_CONFIGURED", message: "Checkout callback URL is not configured for this preview." } });
      return true;
    }
    const claimResponse = await fetch(`${config.supabaseUrl}/rest/v1/rpc/reevizit_admin_claim_paystack_attempt_initialization`, {
      method: "POST", headers: supabaseHeaders(),
      body: JSON.stringify({ p_attempt_id: attempt.id }), cache: "no-store",
    });
    const claim = await claimResponse.json().catch(() => ({}));
    if (!claimResponse.ok) {
      sendJson(response, 503, { error: { code: "PAYMENT_INITIALIZATION_CLAIM_FAILED", message: "We could not safely reserve your payment session. Please try again." } });
      return true;
    }
    if (claim.completed && typeof claim.checkout_url === "string") {
      sendJson(response, 200, { checkoutUrl: claim.checkout_url, reference: attempt.provider_reference, amount: Number(attempt.amount), currency: attempt.currency, reused: true });
      return true;
    }
    if (claim.claimed !== true) {
      const reviewRequired = claim.state === "review_required" || claim.status === "review_required";
      sendJson(response, 409, {
        error: {
          code: reviewRequired ? "PAYMENT_INITIALIZATION_REVIEW_REQUIRED" : "PAYMENT_INITIALIZATION_IN_PROGRESS",
          message: reviewRequired
            ? "Your payment session needs a reconciliation check before it can be restarted. Please contact Reevizit."
            : "Your payment session is already being prepared. Wait a moment and retry; a second session will not be created.",
        },
        reference: attempt.provider_reference,
      });
      return true;
    }

    try {
      const initialized = await fetch("https://api.paystack.co/transaction/initialize", {
        method: "POST",
        headers: { authorization: "Bearer " + config.paystackSecretKey, "content-type": "application/json" },
        body: JSON.stringify({
          email: checkoutData.email,
          amount: String(Math.round(Number(attempt.amount) * 100)),
          currency: "NGN",
          reference: attempt.provider_reference,
          callback_url: callbackUrl,
          channels: ["card", "bank", "bank_transfer", "ussd"],
          metadata: {
            consultation_id: checkoutData.consultation_id,
            consultation_reference: checkoutData.consultation_reference,
            attempt_id: attempt.id,
            environment: config.paystackMode,
            custom_fields: [
              { display_name: "Reevizit consultation", variable_name: "consultation_reference", value: checkoutData.consultation_reference },
              { display_name: "Commitment payment", variable_name: "commitment_fee", value: String(Number(attempt.amount)) + " NGN" },
            ],
          },
        }), cache: "no-store",
      });
      const providerPayload = await initialized.json().catch(() => ({}));
      if (!initialized.ok || providerPayload.status !== true || typeof providerPayload.data?.authorization_url !== "string") {
        const definitiveRejection = initialized.status >= 400 && initialized.status < 500 && providerPayload.status === false;
        if (definitiveRejection) {
          await fetch(`${config.supabaseUrl}/rest/v1/rpc/reevizit_admin_fail_paystack_attempt`, {
            method: "POST", headers: supabaseHeaders(),
            body: JSON.stringify({ p_attempt_id: attempt.id, p_reason: "Paystack definitively rejected initialization" }), cache: "no-store",
          }).catch(() => {});
          sendJson(response, 502, { error: { code: "PAYSTACK_INITIALIZATION_FAILED", message: providerPayload.message ?? "Paystack could not initialize this payment. Please try again.", retryable: true }, reference: attempt.provider_reference });
        } else {
          // A timeout, malformed response, or provider 5xx may mean Paystack
          // created the transaction but its response was lost. Keep the lease
          // in progress so it expires into manual review rather than retrying
          // initialization and risking a second provider session.
          sendJson(response, 503, { error: { code: "PAYMENT_INITIALIZATION_OUTCOME_UNKNOWN", message: "We could not confirm whether Paystack created this payment session. Please do not start another payment. Contact Reevizit with the payment reference.", retryable: false }, reference: attempt.provider_reference });
        }
        return true;
      }
      const finalized = await fetch(`${config.supabaseUrl}/rest/v1/rpc/reevizit_admin_finalize_paystack_attempt`, {
        method: "POST", headers: supabaseHeaders(),
        body: JSON.stringify({ p_attempt_id: attempt.id, p_checkout_url: providerPayload.data.authorization_url }), cache: "no-store",
      });
      if (!finalized.ok) throw new Error("Payment attempt could not be finalized.");
      await finalized.json().catch(() => ({}));
      sendJson(response, 201, { checkoutUrl: providerPayload.data.authorization_url, reference: attempt.provider_reference, amount: Number(attempt.amount), currency: "NGN", pricing: { startingValueNgn: checkoutData.ngn_starting_value ?? null, commitmentFeeNgn: checkoutData.ngn_fee ?? Number(attempt.amount), breakdown: checkoutData.price_breakdown ?? null }, reused: false });
    } catch (error) {
      console.error("Consultation payment initialization outcome is unknown.", error);
      sendJson(response, 503, { error: { code: "PAYMENT_INITIALIZATION_OUTCOME_UNKNOWN", message: "We could not confirm whether Paystack created this payment session. Please do not start another payment. Contact Reevizit with the payment reference.", retryable: false }, reference: attempt.provider_reference });
    }
    return true;
  }

  if (request.method === "GET" && url.pathname === "/api/v1/payments/verify") {
    const reference = url.searchParams.get("reference") ?? "";
    if (!config.paystackSecretKey || !/^[A-Za-z0-9._=-]{1,200}$/.test(reference)) {
      sendJson(response, 422, { error: { code: "INVALID_PAYMENT_REFERENCE", message: "A valid payment reference is required." } });
      return true;
    }
    const verified = await fetch("https://api.paystack.co/transaction/verify/" + encodeURIComponent(reference), {
      headers: { authorization: "Bearer " + config.paystackSecretKey }, cache: "no-store",
    });
    const payload = await verified.json().catch(() => ({}));
    if (!verified.ok || payload.status !== true || !payload.data) {
      sendJson(response, 502, { error: { code: "PAYMENT_VERIFICATION_UNAVAILABLE", message: "We could not verify this payment yet. Please refresh in a moment." } });
      return true;
    }
    const data = payload.data;
    const transactionId = String(data.id ?? "");
    const amountKobo = Number(data.amount);
    if (!transactionId || !Number.isSafeInteger(amountKobo) || amountKobo <= 0 || data.currency !== "NGN" || data.domain !== config.paystackMode || data.reference !== reference) {
      sendJson(response, 422, { error: { code: "PAYMENT_VERIFICATION_INVALID", message: "The payment details did not match this checkout." } });
      return true;
    }
    const transactionStatus = classifyPaystackTransactionStatus(data.status);
    if (transactionStatus === "pending") {
      sendJson(response, 202, { status: "processing", message: "Paystack has not returned a final payment status yet. Please refresh shortly." });
      return true;
    }
    if (transactionStatus === "reversed") {
      sendJson(response, 200, { status: "review_required", message: "Paystack reports this transaction as reversed. Reevizit must review it before changing the payment record." });
      return true;
    }
    if (transactionStatus === "unknown") {
      sendJson(response, 422, { error: { code: "PAYMENT_STATUS_UNSUPPORTED", message: "Paystack returned an unsupported transaction status. No payment record was changed." } });
      return true;
    }
    const success = transactionStatus === "success";
    const processed = await fetch(`${config.supabaseUrl}/rest/v1/rpc/reevizit_process_paystack_event_guarded`, {
      method: "POST", headers: supabaseHeaders(),
      body: JSON.stringify({
        p_event_id: (success ? "charge.success:" : "charge.failed:") + transactionId,
        p_event_type: success ? "charge.success" : "charge.failed",
        p_payload_hash: createHash("sha256").update(JSON.stringify(payload)).digest("hex"),
        p_reference: reference, p_transaction_id: transactionId,
        p_amount: amountKobo / 100, p_currency: data.currency,
        p_received_at: data.paid_at ?? data.transaction_date ?? new Date().toISOString(),
        p_success: success, p_environment: config.paystackMode,
      }), cache: "no-store",
    });
    const processedPayload = await processed.json().catch(() => ({}));
    const processingRequiresReview = ["duplicate_transaction_id_held", "event_id_collision_held", "exception_review", "review_required"].includes(processedPayload.status);
    if (!processed.ok) {
      sendJson(response, 503, { error: { code: "PAYMENT_CONFIRMATION_PENDING", message: "Payment was checked, but confirmation is still processing. Please refresh shortly." } });
      return true;
    }
    const recorded = await databaseGet("reevizit_payments?provider=eq.paystack&provider_reference=eq." + encodeURIComponent(reference) + "&environment=eq."+config.paystackMode+"&select=id,status,amount_received,amount_applied,currency,confirmed_at,invoice_id,consultation_id&limit=1");
    const payment = recorded.data[0];
    const paymentStatus = payment?.status;
    let receipt = null;
    let retryCheckoutUrl = null;
    let attemptStatus = null;
    if (paymentStatus !== "confirmed") {
      try {
        const attemptResult = await databaseGet("reevizit_payment_attempts?provider=eq.paystack&provider_reference=eq." + encodeURIComponent(reference) +
          "&environment=eq." + config.paystackMode + "&select=consultation_id,status&limit=1");
        const paymentAttempt = attemptResult.data?.[0];
        attemptStatus = paymentAttempt?.status ?? null;
        const consultationId = paymentAttempt?.consultation_id;
        if (consultationId && attemptStatus !== "review_required" && !processingRequiresReview) {
          const consultationResult = await databaseGet("reevizit_consultations?id=eq." + encodeURIComponent(consultationId) +
            "&environment=eq." + config.paystackMode + "&select=service_ids,package_ids,pricing_snapshot&limit=1");
          const consultation = consultationResult.data?.[0];
          if (consultation) {
            const params = new URLSearchParams();
            if (Array.isArray(consultation.service_ids) && consultation.service_ids.length) params.set("services", consultation.service_ids.join(","));
            if (Array.isArray(consultation.package_ids) && consultation.package_ids.length) params.set("packages", consultation.package_ids.join(","));
            const snapshot = consultation.pricing_snapshot && typeof consultation.pricing_snapshot === "object" ? consultation.pricing_snapshot : {};
            const snapshotLines = [
              ...(Array.isArray(snapshot.services) ? snapshot.services : []),
              ...(Array.isArray(snapshot.packages) ? snapshot.packages : []),
            ].filter((item) => item && typeof item.id === "string" && Number.isFinite(Number(item.amount_ngn)))
              .map((item) => ({ id: item.id, min: Number(item.amount_ngn), max: Number(item.amount_max_ngn ?? item.amount_ngn), currency: "NGN" }));
            if (snapshotLines.length) params.set("priceSnapshot", JSON.stringify(snapshotLines));
            params.set("retryReference", reference);
            params.set("retry", "1");
            params.set("currency", "NGN");
            if (params.has("services") || params.has("packages")) retryCheckoutUrl = "/checkout?" + params.toString();
          }
        }
      } catch (error) {
        console.error("Failed-payment checkout recovery lookup failed.", error);
      }
    }
    if (paymentStatus === "confirmed" && payment.consultation_id) {
      try {
        const [consultationResult, receiptResult] = await Promise.all([
          databaseGet("reevizit_consultations?id=eq." + encodeURIComponent(payment.consultation_id) + "&environment=eq."+config.paystackMode+"&select=reference,selected_services,selected_packages,commitment_fee_ngn,starting_value_ngn,commitment_fee_usd,starting_value_usd,credit_status&limit=1"),
          databaseGet("reevizit_receipts?payment_id=eq." + encodeURIComponent(payment.id) + "&environment=eq."+config.paystackMode+"&select=id,receipt_number,currency,amount,issued_at&limit=1"),
        ]);
        const consultation = consultationResult.data[0];
        const officialReceipt = receiptResult.data[0];
        if (consultation && officialReceipt) {
          receipt = {
            receiptId: officialReceipt.id, receiptNumber: officialReceipt.receipt_number,
            invoiceNumber: null, projectNumber: null, consultationReference: consultation.reference,
            amount: Number(payment.amount_applied), currency: officialReceipt.currency,
            isConsultationPayment: true,
            startingValueAmount: consultation.starting_value_ngn != null ? Number(consultation.starting_value_ngn)
              : consultation.starting_value_usd != null ? Number(consultation.starting_value_usd) : null,
            startingValueCurrency: consultation.starting_value_ngn != null ? "NGN"
              : consultation.starting_value_usd != null ? "USD" : null,
            paidAt: officialReceipt.issued_at ?? payment.confirmed_at ?? data.paid_at ?? data.transaction_date ?? null,
            services: (consultation.selected_services ?? []).map((item) => item.name).filter(Boolean),
            packages: (consultation.selected_packages ?? []).map((item) => item.name).filter(Boolean),
            creditStatus: consultation.credit_status,
          };
        }
      } catch (error) {
        console.error("Verified consultation receipt lookup failed.", error);
      }
    } else if (paymentStatus === "confirmed" && payment.invoice_id) {
      try {
        const [invoiceResult, receiptResult] = await Promise.all([
          databaseGet("reevizit_invoices?id=eq." + encodeURIComponent(payment.invoice_id) + "&environment=eq."+config.paystackMode+"&select=id,invoice_number,project_id&limit=1"),
          databaseGet("reevizit_receipts?payment_id=eq." + encodeURIComponent(payment.id) + "&environment=eq."+config.paystackMode+"&select=id,receipt_number,currency,amount,issued_at&limit=1"),
        ]);
        const invoice = invoiceResult.data[0];
        const officialReceipt = receiptResult.data[0];
        if (invoice && officialReceipt) {
          const projectResult = await databaseGet("reevizit_projects?id=eq." + encodeURIComponent(invoice.project_id) + "&environment=eq."+config.paystackMode+"&select=project_number,inquiry_id,title&limit=1");
          const project = projectResult.data[0];
          const inquiryId = project?.inquiry_id;
          let services = [];
          let packages = [];
          if (inquiryId) {
            const [serviceResult, packageResult] = await Promise.all([
              databaseGet("reevizit_inquiry_services?inquiry_id=eq." + encodeURIComponent(inquiryId) + "&select=service_name_snapshot"),
              databaseGet("reevizit_inquiry_packages?inquiry_id=eq." + encodeURIComponent(inquiryId) + "&select=package_name_snapshot"),
            ]);
            services = serviceResult.data.map((item) => item.service_name_snapshot).filter(Boolean);
            packages = packageResult.data.map((item) => item.package_name_snapshot).filter(Boolean);
          }
          const inquiryResult = inquiryId ? await databaseGet("reevizit_inquiries?id=eq." + encodeURIComponent(inquiryId) + "&select=reference&limit=1") : { data: [] };
          receipt = {
            receiptId: officialReceipt.id, receiptNumber: officialReceipt.receipt_number,
            invoiceNumber: invoice.invoice_number, projectNumber: project?.project_number ?? null,
            consultationReference: inquiryResult.data[0]?.reference ?? null,
            amount: Number(project?.title?.startsWith("Consultation -") ? payment.amount_applied : officialReceipt.amount),
            currency: officialReceipt.currency,
            isConsultationPayment: Boolean(project?.title?.startsWith("Consultation -")),
            startingValueAmount: project?.title?.startsWith("Consultation -") ? Number(payment.amount_applied) * 10 : null,
            paidAt: officialReceipt.issued_at ?? payment.confirmed_at ?? null, services, packages,
          };
        }
      } catch (error) {
        console.error("Historical payment receipt lookup failed.", error);
      }
    }
    sendJson(response, 200, {
      status: paymentStatus === "confirmed" ? "confirmed" : (paymentStatus === "review_required" || paymentStatus === "exception_review" || attemptStatus === "review_required" || processingRequiresReview) ? "review_required" : success ? "processing" : "failed",
      reference,
      receipt,
      retryCheckoutUrl,
    });
    return true;
  }

  if (request.method === "GET" && url.pathname === "/api/v1/payments/handoff-status") {
    const reference = url.searchParams.get("reference") ?? "";
    if (!/^[A-Za-z0-9._=-]{1,200}$/.test(reference)) {
      sendJson(response, 422, { error: { code: "INVALID_PAYMENT_REFERENCE", message: "A valid payment reference is required." } });
      return true;
    }
    const paymentResult = await databaseGet("reevizit_payments?provider=eq.paystack&provider_reference=eq." + encodeURIComponent(reference) + "&environment=eq." + config.paystackMode + "&status=eq.confirmed&select=id&limit=1");
    const payment = paymentResult.data[0];
    if (!payment) {
      sendJson(response, 404, { error: { code: "CONFIRMED_PAYMENT_NOT_FOUND", message: "A confirmed payment could not be found for this reference." } });
      return true;
    }
    const eventsResult = await databaseGet("reevizit_audit_log?entity_type=eq.payment_handoff&entity_id=eq." + encodeURIComponent(payment.id) + "&select=action,created_at&order=created_at.asc&limit=100");
    const actions = new Set((eventsResult.data ?? []).map((event) => event.action));
    sendJson(response, 200, {
      receiptDownloadRequested: actions.has("receipt_download_requested"),
      whatsappHandoffStarted: actions.has("whatsapp_handoff_started"),
    });
    return true;
  }

  if (request.method === "GET" && url.pathname === "/api/v1/payments/whatsapp-handoff") {
    const reference = url.searchParams.get("reference") ?? "";
    const message = url.searchParams.get("message") ?? "";
    if (!/^[A-Za-z0-9._=-]{1,200}$/.test(reference) || message.length > 4000) {
      sendJson(response, 422, { error: { code: "INVALID_PAYMENT_HANDOFF", message: "The WhatsApp handoff details are invalid." } });
      return true;
    }
    const paymentResult = await databaseGet("reevizit_payments?provider=eq.paystack&provider_reference=eq." + encodeURIComponent(reference) + "&environment=eq." + config.paystackMode + "&status=eq.confirmed&select=id&limit=1");
    const payment = paymentResult.data[0];
    if (!payment) {
      sendJson(response, 404, { error: { code: "CONFIRMED_PAYMENT_NOT_FOUND", message: "A confirmed payment could not be found for this reference." } });
      return true;
    }
    await writeAudit(null, "whatsapp_handoff_started", "payment_handoff", payment.id, {
      environment: config.paystackMode,
      reference,
    });
    const destination = new URL("https://wa.me/2349133072627");
    if (message) destination.searchParams.set("text", message);
    response.writeHead(302, { location: destination.toString(), "cache-control": "no-store" });
    response.end();
    return true;
  }

  if (request.method === "GET" && url.pathname === "/api/v1/payments/receipt") {
    try {
    const reference = url.searchParams.get("reference") ?? "";
    if (!/^[A-Za-z0-9._=-]{1,200}$/.test(reference)) {
      sendJson(response, 500, { error: { code: "RECEIPT_DOWNLOAD_FAILED", message: "Failed to download receipt." } });
      return true;
    }
    const paymentResult = await databaseGet("reevizit_payments?provider=eq.paystack&provider_reference=eq." + encodeURIComponent(reference) + "&environment=eq."+config.paystackMode+"&status=eq.confirmed&select=id,invoice_id,consultation_id,provider,provider_reference,amount_applied,currency,confirmed_at&limit=1");
    const payment = paymentResult.data[0];
    if (!payment) {
      sendJson(response, 500, { error: { code: "RECEIPT_DOWNLOAD_FAILED", message: "Failed to download receipt." } });
      return true;
    }
    const receiptResult = await databaseGet("reevizit_receipts?payment_id=eq." + encodeURIComponent(payment.id) + "&environment=eq."+config.paystackMode+"&select=receipt_number,currency,amount,issued_at&limit=1");
    const receipt = receiptResult.data[0];
    if (!receipt) {
      sendJson(response, 500, { error: { code: "RECEIPT_DOWNLOAD_FAILED", message: "Failed to download receipt." } });
      return true;
    }
    let lines;
    if (payment.consultation_id) {
      const consultationResult = await databaseGet("reevizit_consultations?id=eq." + encodeURIComponent(payment.consultation_id) + "&environment=eq."+config.paystackMode+"&select=reference,selected_services,selected_packages,commitment_fee_ngn,starting_value_ngn,commitment_fee_usd,starting_value_usd,credit_status&limit=1");
      const consultation = consultationResult.data[0];
      if (!consultation) {
        sendJson(response, 500, { error: { code: "RECEIPT_DOWNLOAD_FAILED", message: "Failed to download receipt." } });
        return true;
      }
      const services = (consultation.selected_services ?? []).map((item) => item.name).filter(Boolean);
      const packages = (consultation.selected_packages ?? []).map((item) => item.name).filter(Boolean);
      lines = [
        "REEVIZIT", "OFFICIAL PAYMENT RECEIPT", "",
        "Receipt number: " + receipt.receipt_number,
        "Consultation reference: " + consultation.reference,
        "Description: Consultation commitment payment",
        "", "PAYMENT DETAILS", "Payment status: PAID",
        "Payment method: " + String(payment.provider ?? "paystack").toUpperCase(),
        "Payment reference: " + payment.provider_reference,
        "Date paid: " + (receipt.issued_at ?? payment.confirmed_at ?? "—"),
        "Amount received: " + Number(payment.amount_applied).toFixed(2) + " " + receipt.currency,
        "Consultation commitment amount: NGN " + Number(consultation.commitment_fee_ngn ?? payment.amount_applied).toFixed(2),
        "Amount applied to this receipt: NGN " + Number(payment.amount_applied).toFixed(2),
        ...(consultation.starting_value_ngn != null
          ? ["Selected work starting value: NGN " + Number(consultation.starting_value_ngn).toFixed(2)]
          : consultation.starting_value_usd != null
            ? ["Legacy indicative selection starting value: USD " + Number(consultation.starting_value_usd).toFixed(2)]
            : []),
        "Project credit status: " + consultation.credit_status,
        "", "SELECTED SERVICES AND PACKAGES",
        ...(packages.length ? packages.map((name) => "Package: " + name) : []),
        ...(services.length ? services.map((name) => "Service: " + name) : []),
        "", "The confirmed consultation commitment is recorded as a project credit in Reevizit’s financial records.",
        "Thank you for choosing Reevizit.",
      ];
    } else if (payment.invoice_id) {
      const invoiceResult = await databaseGet("reevizit_invoices?id=eq." + encodeURIComponent(payment.invoice_id) + "&environment=eq."+config.paystackMode+"&select=invoice_number,project_id&limit=1");
      const invoice = invoiceResult.data[0];
      if (!invoice) {
        sendJson(response, 500, { error: { code: "RECEIPT_DOWNLOAD_FAILED", message: "Failed to download receipt." } });
        return true;
      }
      const projectResult = await databaseGet("reevizit_projects?id=eq." + encodeURIComponent(invoice.project_id) + "&environment=eq."+config.paystackMode+"&select=project_number,title&limit=1");
      const project = projectResult.data[0] ?? {};
      lines = [
        "REEVIZIT", "OFFICIAL PAYMENT RECEIPT", "",
        "Receipt number: " + receipt.receipt_number,
        "Invoice number: " + invoice.invoice_number,
        "Project reference: " + (project.project_number ?? "—"),
        "Description: " + (project.title ?? "Project payment"), "",
        "PAYMENT DETAILS", "Payment status: PAID",
        "Payment method: " + String(payment.provider ?? "paystack").toUpperCase(),
        "Payment reference: " + payment.provider_reference,
        "Date paid: " + (receipt.issued_at ?? payment.confirmed_at ?? "—"),
        "Amount received: " + Number(project.title?.startsWith("Consultation -") ? payment.amount_applied : receipt.amount).toFixed(2) + " " + receipt.currency,
        "", "This receipt confirms payment received by Reevizit.", "Thank you for choosing Reevizit.",
      ];
    } else {
      sendJson(response, 500, { error: { code: "RECEIPT_DOWNLOAD_FAILED", message: "Failed to download receipt." } });
      return true;
    }
    await writeAudit(null, "receipt_download_requested", "payment_handoff", payment.id, {
      environment: config.paystackMode,
      reference,
      receipt_number: receipt.receipt_number,
    }).catch((error) => console.error("Receipt download audit failed.", error));
    sendPdf(response, receipt.receipt_number + ".pdf", lines);
    return true;
    } catch (error) {
      console.error("Receipt download failed.", error);
      if (!response.headersSent) sendJson(response, 500, { error: { code: "RECEIPT_DOWNLOAD_FAILED", message: "Failed to download receipt." } });
      return true;
    }
  }


    return false;
  };
}
