export function createFinancialOperationsPublicRoutes(deps) {
  const { config, databaseGet, sendJson, sendPdf, supabaseHeaders, createHash, classifyPaystackTransactionStatus } = deps;
  return async function handleFinancialOperationsPublicRequest(request, response, url) {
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
    const processed = await fetch(`${config.supabaseUrl}/rest/v1/rpc/reevizit_process_paystack_event`, {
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
    if (!processed.ok) {
      sendJson(response, 503, { error: { code: "PAYMENT_CONFIRMATION_PENDING", message: "Payment was checked, but confirmation is still processing. Please refresh shortly." } });
      return true;
    }
    const recorded = await databaseGet("reevizit_payments?provider=eq.paystack&provider_reference=eq." + encodeURIComponent(reference) + "&environment=eq."+config.paystackMode+"&select=id,status,amount_received,amount_applied,currency,confirmed_at,invoice_id,consultation_id&limit=1");
    const payment = recorded.data[0];
    const paymentStatus = payment?.status;
    let receipt = null;
    if (paymentStatus === "confirmed" && payment.consultation_id) {
      try {
        const [consultationResult, receiptResult] = await Promise.all([
          databaseGet("reevizit_consultations?id=eq." + encodeURIComponent(payment.consultation_id) + "&environment=eq."+config.paystackMode+"&select=reference,selected_services,selected_packages,commitment_fee_usd,starting_value_usd,credit_status&limit=1"),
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
            startingValueAmount: Number(consultation.commitment_fee_usd) > 0
              ? Number(payment.amount_applied) * Number(consultation.starting_value_usd) / Number(consultation.commitment_fee_usd)
              : null,
            paidAt: officialReceipt.issued_at ?? payment.confirmed_at ?? data.paid_at ?? data.transaction_date ?? null,
            services: (consultation.selected_services ?? []).map((item) => item.name).filter(Boolean),
            packages: (consultation.selected_packages ?? []).map((item) => item.name).filter(Boolean),
            commitmentFeeUsd: Number(consultation.commitment_fee_usd),
            startingValueUsd: Number(consultation.starting_value_usd),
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
      status: paymentStatus === "confirmed" ? "confirmed" : paymentStatus === "exception_review" ? "review_required" : success ? "processing" : "failed",
      reference,
      receipt,
    });
    return true;
  }

  if (request.method === "GET" && url.pathname === "/api/v1/payments/receipt") {
    const reference = url.searchParams.get("reference") ?? "";
    if (!/^[A-Za-z0-9._=-]{1,200}$/.test(reference)) {
      sendJson(response, 422, { error: { code: "INVALID_PAYMENT_REFERENCE", message: "A valid payment reference is required." } });
      return true;
    }
    const paymentResult = await databaseGet("reevizit_payments?provider=eq.paystack&provider_reference=eq." + encodeURIComponent(reference) + "&environment=eq."+config.paystackMode+"&status=eq.confirmed&select=id,invoice_id,consultation_id,provider,provider_reference,amount_applied,currency,confirmed_at&limit=1");
    const payment = paymentResult.data[0];
    if (!payment) {
      sendJson(response, 404, { error: { code: "PAYMENT_RECEIPT_NOT_FOUND", message: "A confirmed receipt could not be found for this payment." } });
      return true;
    }
    const receiptResult = await databaseGet("reevizit_receipts?payment_id=eq." + encodeURIComponent(payment.id) + "&environment=eq."+config.paystackMode+"&select=receipt_number,currency,amount,issued_at&limit=1");
    const receipt = receiptResult.data[0];
    if (!receipt) {
      sendJson(response, 404, { error: { code: "PAYMENT_RECEIPT_NOT_FOUND", message: "The official receipt is not available yet." } });
      return true;
    }
    let lines;
    if (payment.consultation_id) {
      const consultationResult = await databaseGet("reevizit_consultations?id=eq." + encodeURIComponent(payment.consultation_id) + "&environment=eq."+config.paystackMode+"&select=reference,selected_services,selected_packages,commitment_fee_usd,starting_value_usd,credit_status&limit=1");
      const consultation = consultationResult.data[0];
      if (!consultation) {
        sendJson(response, 404, { error: { code: "PAYMENT_RECEIPT_NOT_FOUND", message: "The consultation receipt details are not available." } });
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
        "Commitment amount: USD " + Number(consultation.commitment_fee_usd).toFixed(2),
        "Indicative selection starting value: USD " + Number(consultation.starting_value_usd).toFixed(2),
        "Project credit status: " + consultation.credit_status,
        "", "SELECTED SERVICES AND PACKAGES",
        ...(packages.length ? packages.map((name) => "Package: " + name) : []),
        ...(services.length ? services.map((name) => "Service: " + name) : []),
        "", "If Reevizit and the client agree to proceed with a project, its USD commitment value is credited toward the agreed project budget.",
        "Thank you for choosing Reevizit.",
      ];
    } else if (payment.invoice_id) {
      const invoiceResult = await databaseGet("reevizit_invoices?id=eq." + encodeURIComponent(payment.invoice_id) + "&environment=eq."+config.paystackMode+"&select=invoice_number,project_id&limit=1");
      const invoice = invoiceResult.data[0];
      if (!invoice) {
        sendJson(response, 404, { error: { code: "PAYMENT_RECEIPT_NOT_FOUND", message: "The invoice receipt details are not available." } });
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
      sendJson(response, 404, { error: { code: "PAYMENT_RECEIPT_NOT_FOUND", message: "The official receipt is not available." } });
      return true;
    }
    sendPdf(response, receipt.receipt_number + ".pdf", lines);
    return true;
  }


    return false;
  };
}
