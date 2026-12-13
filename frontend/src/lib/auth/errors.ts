/**
 * Friendly messages for Cognito errors.
 *
 * The same message is shown for a wrong password and for an unknown email, so
 * the form does not reveal which accounts exist.
 */

export class AuthFlowError extends Error {
  readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = "AuthFlowError";
    this.code = code;
  }
}

const ERROR_MESSAGES: Record<string, string> = {
  NotAuthorizedException: "Email or password is incorrect.",
  UserNotFoundException: "Email or password is incorrect.",
  UserNotConfirmedException:
    "Confirm your email address first. Use the code we sent at registration.",
  UsernameExistsException: "An account with this email already exists. Sign in instead.",
  AliasExistsException: "An account with this email already exists. Sign in instead.",
  CodeMismatchException: "That code is not correct. Check the email and try again.",
  ExpiredCodeException: "That code has expired. Send a new code.",
  InvalidPasswordException:
    "Use at least 10 characters, with an uppercase letter, a lowercase letter and a number.",
  InvalidParameterException: "Check the form values and try again.",
  LimitExceededException: "Too many attempts. Wait a moment and try again.",
  TooManyRequestsException: "Too many attempts. Wait a moment and try again.",
  PasswordResetRequiredException: "Reset your password before you sign in.",
  NewPasswordRequiredException: "This account must set a new password before it can sign in.",
  CodeDeliveryFailureException: "The code could not be sent. Check the email address.",
  NetworkError: "The network is not available. Check your connection and try again.",
  SessionExpiredException: "Your session has expired. Sign in again.",
  UserUnAuthenticatedException: "Your session has expired. Sign in again.",
  AuthNotConfigured: "Authentication is not configured for this build.",
};

function errorName(error: unknown): string {
  if (error && typeof error === "object" && "name" in error) {
    const name = (error as { name?: unknown }).name;
    if (typeof name === "string") return name;
  }
  return "";
}

export function authErrorMessage(error: unknown): string {
  if (error instanceof AuthFlowError) {
    return error.message;
  }
  const name = errorName(error);
  return ERROR_MESSAGES[name] ?? "Sign-in failed. Check your details and try again.";
}

const ERROR_CODES: Record<string, string> = {
  UserNotConfirmedException: "EMAIL_NOT_CONFIRMED",
  SessionExpiredException: "SESSION_EXPIRED",
  UserUnAuthenticatedException: "SESSION_EXPIRED",
};

export function isEmailNotConfirmed(error: unknown): boolean {
  if (error instanceof AuthFlowError) return error.code === "EMAIL_NOT_CONFIRMED";
  return errorName(error) === "UserNotConfirmedException";
}

export function toAuthFlowError(error: unknown): AuthFlowError {
  if (error instanceof AuthFlowError) return error;
  const name = errorName(error);
  const code = ERROR_CODES[name] ?? (name || "AUTH_ERROR");
  return new AuthFlowError(authErrorMessage(error), code);
}
