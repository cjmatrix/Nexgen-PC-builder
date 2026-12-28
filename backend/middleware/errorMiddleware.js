const errorMiddleware = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || "Internal Server Error";

  // Mongoose Bad ObjectId
  if (err.name === "CastError") {
    message = "The requested item was not found.";
    statusCode = 404;
  }

  // Mongoose Duplicate Key
  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || {})[0];
    const readableField = field
      ? field.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase()
      : "value";
    message = `This ${readableField} is already in use. Please try a different one.`;
    statusCode = 400;
  }

  // Mongoose Validation Error
  if (err.name === "ValidationError") {
    message = Object.values(err.errors)
      .map((val) => val.message)
      .join(". ");
    statusCode = 400;
  }

  if (process.env.NODE_ENV === "development") {
    res.status(statusCode).json({
      success: false,
      error: err,
      message,
      stack: err.stack,
    });
  } else {
    // Hide raw internal/DB error details on unexpected 500 errors in production
    const safeMessage =
      statusCode >= 500 && !err.isOperational
        ? "Something went wrong on the server. Please try again later."
        : message;
    res.status(statusCode).json({
      success: false,
      message: safeMessage,
    });
  }
};

export default errorMiddleware;
