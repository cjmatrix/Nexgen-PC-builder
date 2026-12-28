import { z } from "zod";
import AppError from "../utils/AppError.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";

const formatFieldLabel = (rawPath) => {
  const leaf = rawPath.split(".").pop() || rawPath;
  return leaf
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .replace(/^./, (c) => c.toUpperCase());
};

export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse({
    body: req.body,
    query: req.query,
    params: req.params,
  });

  if (!result.success) {
    const errorMessages = result.error.issues
      .map((issue) => {
        const path =
          issue.path.length > 1
            ? issue.path.slice(1).join(".")
            : issue.path.join(".");
        const label = formatFieldLabel(path);
        const msg = issue.message;
        return label ? `${label}: ${msg}` : msg;
      })
      .join(". ");
    return next(new AppError(errorMessages, HTTP_STATUS.BAD_REQUEST));
  }

  next();
};
