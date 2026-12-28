const STATUS_FALLBACKS = {
  400: "Please check your input and try again.",
  401: "Your session has expired. Please sign in again.",
  403: "You do not have permission to perform this action.",
  404: "The requested item could not be found.",
  409: "This record already exists.",
  413: "The uploaded file is too large.",
  429: "Too many requests. Please wait a moment and try again.",
};

const isRawAxiosMessage = (msg) =>
  typeof msg === "string" &&
  (/Request failed with status code \d+/i.test(msg) ||
    msg === "Network Error" ||
    /^timeout of \d+ms exceeded/i.test(msg));

/**
 * Extracts a clean, user-friendly error message from an Axios error,
 * rejected Redux thunk string, or generic Error object.
 */
export const getErrorMessage = (
  error,
  fallback = "Something went wrong. Please try again.",
) => {
  if (!error) return fallback;

  if (typeof error === "string") {
    const trimmed = error.trim();
    if (!trimmed || trimmed === "[object Object]" || isRawAxiosMessage(trimmed)) {
      return fallback;
    }
    return trimmed;
  }

  const serverMessage = error?.response?.data?.message;
  if (Array.isArray(serverMessage)) {
    const joined = serverMessage.filter(Boolean).join(". ");
    if (joined) return joined;
  } else if (typeof serverMessage === "string" && serverMessage.trim()) {
    return serverMessage.trim();
  }

  const status = error?.response?.status;
  if (status) {
    if (STATUS_FALLBACKS[status]) return STATUS_FALLBACKS[status];
    if (status >= 500) return "Server error. Please try again in a moment.";
  }

  if (
    error?.code === "ECONNABORTED" ||
    /^timeout of \d+ms exceeded/i.test(error?.message || "")
  ) {
    return "The request timed out. Please try again.";
  }

  if (
    error?.code === "ERR_NETWORK" ||
    error?.message === "Network Error" ||
    (error?.isAxiosError && !error?.response)
  ) {
    return "Unable to connect to the server. Please check your internet connection and try again.";
  }

  if (
    typeof error?.message === "string" &&
    error.message.trim() &&
    !isRawAxiosMessage(error.message)
  ) {
    return error.message.trim();
  }

  return fallback;
};

export default getErrorMessage;
