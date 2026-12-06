const BREVO_API_URL = "https://api.brevo.com/v3/smtp/email";



const sendEmail = async (options) => {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL || process.env.EMAIL_USER;
  const senderName =
    process.env.BREVO_SENDER_NAME || process.env.FROM_NAME || "NexGen";

  if (!apiKey) {
    throw new Error("BREVO_API_KEY is not configured");
  }
  if (!senderEmail) {
    throw new Error("BREVO_SENDER_EMAIL (or EMAIL_USER) is not configured");
  }
  if (!options?.email) {
    throw new Error("Recipient email is required");
  }

  const payload = {
    sender: {
      name: senderName,
      email: senderEmail,
    },
    to: [{ email: options.email }],
    subject: options.subject,
    ...(options.html
      ? {
          htmlContent: options.html,
          ...(options.message ? { textContent: options.message } : {}),
        }
      : { textContent: options.message }),
  };

  const response = await fetch(BREVO_API_URL, {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      "api-key": apiKey,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Brevo API error (${response.status}): ${errorBody}`);
  }

  return response.json();
};

export default sendEmail;
